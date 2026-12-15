#!/usr/bin/env bash
set -euo pipefail

ARTIFACT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ARTIFACT_DIR/../../artifacts/hlebny-omsk/package.json" ]; then
  WORKSPACE_ROOT="$(cd "$ARTIFACT_DIR/../.." && pwd)"
else
  WORKSPACE_ROOT="$ARTIFACT_DIR"
fi
SECRETS_FILE="$WORKSPACE_ROOT/.cache/hlebny-local/dev-secrets"
API_BASE="${HLEBNY_TEST_API_BASE:-http://127.0.0.1:8000/api}"

case "$API_BASE" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "Тесты разрешены только против локального API." >&2; exit 2 ;;
esac
if [ ! -s "$SECRETS_FILE" ]; then
  echo "Сначала запустите scripts/dev-php.sh, чтобы создать локальную тестовую базу." >&2
  exit 2
fi

# shellcheck disable=SC1090
source "$SECRETS_FILE"
export ADMIN_PASSWORD
TMP_DIR="$(mktemp -d)"
PRODUCT_ID=""
ORDER_ID=""
RESERVATION_ID=""
UPLOAD_FILE=""
CLIENT_COOKIE="$TMP_DIR/client.cookies"
ADMIN_COOKIE="$TMP_DIR/admin.cookies"

request() {
  local method="$1" path="$2" output="$3" cookie="${4:-}" body="${5:-}" form="${6:-}"
  local args=(-sS -o "$output" -w '%{http_code}' -X "$method")
  if [ -n "$cookie" ]; then args+=(-b "$cookie" -c "$cookie"); fi
  if [ -n "$body" ]; then args+=(-H 'Content-Type: application/json' --data "$body"); fi
  if [ -n "$form" ]; then args+=(-F "$form"); fi
  curl "${args[@]}" "$API_BASE$path"
}

expect_status() {
  local expected="$1" actual="$2" label="$3"
  if [ "$expected" != "$actual" ]; then
    echo "ОШИБКА: $label: ожидался HTTP $expected, получен $actual" >&2
    cat "$TMP_DIR/response.json" >&2 || true
    exit 1
  fi
  echo "OK: $label"
}

assert_json() {
  local file="$1" code="$2" label="$3"
  php -r '$d=json_decode(file_get_contents($argv[1]), true); if (!$d || !eval("return (bool)(".$argv[2].");")) { fwrite(STDERR, "ОШИБКА: ".$argv[3].PHP_EOL); exit(1); }' "$file" "$code" "$label"
  echo "OK: $label"
}

cleanup() {
  if command -v mariadb >/dev/null 2>&1 && [ -S "$WORKSPACE_ROOT/.cache/hlebny-local/mysql.sock" ]; then
    mariadb --no-defaults --user=root --socket="$WORKSPACE_ROOT/.cache/hlebny-local/mysql.sock" hlebny_omsk \
      --execute="DELETE FROM bakery_orders WHERE id = ${ORDER_ID:-0}; DELETE FROM bakery_reservations WHERE id = ${RESERVATION_ID:-0}; DELETE FROM bakery_products WHERE id = ${PRODUCT_ID:-0};" \
      >/dev/null 2>&1 || true
    for jar in "$CLIENT_COOKIE" "$ADMIN_COOKIE"; do
      token="$(awk '$6 == "hlebny_session" { print $7 }' "$jar" 2>/dev/null | tail -n 1)"
      if [ -n "$token" ]; then
        token_hash="$(printf '%s' "$token" | sha256sum | awk '{print $1}')"
        mariadb --no-defaults --user=root --socket="$WORKSPACE_ROOT/.cache/hlebny-local/mysql.sock" hlebny_omsk \
          --execute="DELETE FROM bakery_sessions WHERE token_hash = '$token_hash';" >/dev/null 2>&1 || true
      fi
    done
  fi
  if [ -n "$UPLOAD_FILE" ]; then rm -f "$ARTIFACT_DIR/uploads/$UPLOAD_FILE"; fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

status="$(request GET '/hlebny/health' "$TMP_DIR/response.json")"
expect_status 200 "$status" 'PHP API подключается к MySQL'
assert_json "$TMP_DIR/response.json" '$d["status"] === "ok"' 'health endpoint возвращает JSON'

status="$(request GET '/hlebny/products' "$TMP_DIR/response.json")"
expect_status 200 "$status" 'каталог загружается'
assert_json "$TMP_DIR/response.json" 'count($d) === 12 && $d[0]["isAvailable"] === true' 'в каталоге есть 12 товаров'

status="$(request GET '/hlebny/products?category=bread&sort=price_asc' "$TMP_DIR/response.json")"
expect_status 200 "$status" 'фильтр каталога работает'
assert_json "$TMP_DIR/response.json" 'count($d) === 4 && $d[0]["price"] <= $d[1]["price"]' 'фильтр и сортировка возвращают ожидаемые товары'

status="$(request GET '/hlebny/admin/products' "$TMP_DIR/response.json")"
expect_status 401 "$status" 'админ-маршрут закрыт без входа'

status="$(curl -sS -o "$TMP_DIR/response.json" -w '%{http_code}' \
  -H 'Origin: https://attacker.example' -H 'Sec-Fetch-Site: cross-site' \
  -H 'Content-Type: application/json' --data '{}' "$API_BASE/hlebny/auth/demo")"
expect_status 403 "$status" 'чужой origin не может отправлять изменения'

client_body='{"role":"customer"}'
status="$(request POST '/hlebny/auth/demo' "$TMP_DIR/response.json" "$CLIENT_COOKIE" "$client_body")"
expect_status 200 "$status" 'демо-вход клиента'
assert_json "$TMP_DIR/response.json" '$d["user"]["role"] === "customer"' 'создана сессия клиента'

pickup_at="$(php -r 'echo (new DateTimeImmutable("+1 day 12:00", new DateTimeZone("Asia/Omsk")))->format(DateTimeInterface::ATOM);')"
order_body="$(php -r 'echo json_encode(["items"=>[["productId"=>1,"quantity"=>2]],"fulfillmentType"=>"pickup","storeId"=>"center","pickupAt"=>$argv[1],"customerName"=>"Проверка Тест","customerPhone"=>"+7 900 000-00-00","customerEmail"=>null,"comment"=>"Автотест"], JSON_UNESCAPED_UNICODE);' "$pickup_at")"
status="$(request POST '/hlebny/orders' "$TMP_DIR/response.json" "$CLIENT_COOKIE" "$order_body")"
expect_status 201 "$status" 'заказ сохраняется с серверным пересчётом'
assert_json "$TMP_DIR/response.json" '$d["order"]["total"] === 840 && $d["order"]["items"][0]["price"] === 420' 'цена взята из базы, а не из браузера'
ORDER_ID="$(php -r '$d=json_decode(file_get_contents($argv[1]),true); echo $d["order"]["id"] ?? "";' "$TMP_DIR/response.json")"
assert_json "$TMP_DIR/response.json" '$d["telegramDelivery"] === "not_configured" && str_contains($d["telegramManualUrl"], "t.me/share")' 'Telegram fallback доступен без токенов'

order_id_path="/hlebny/orders/$ORDER_ID"
status="$(request GET "$order_id_path" "$TMP_DIR/response.json" "$CLIENT_COOKIE")"
expect_status 200 "$status" 'клиент открывает собственный заказ'
status="$(request POST "$order_id_path/repeat" "$TMP_DIR/response.json" "$CLIENT_COOKIE")"
expect_status 200 "$status" 'повтор заказа возвращает актуальные товары'
assert_json "$TMP_DIR/response.json" '$d["items"][0]["isAvailable"] === true' 'повтор показывает наличие'

future_date="$(php -r 'echo (new DateTimeImmutable("+2 days", new DateTimeZone("Asia/Omsk")))->format("Y-m-d");')"
reservation_body="$(php -r 'echo json_encode(["kind"=>"cake","storeId"=>"center","date"=>$argv[1],"time"=>"15:30","guests"=>4,"comment"=>"Автотест","contactName"=>"Проверка Тест","contactPhone"=>"+7 900 000-00-00"], JSON_UNESCAPED_UNICODE);' "$future_date")"
status="$(request POST '/hlebny/reservations' "$TMP_DIR/response.json" "$CLIENT_COOKIE" "$reservation_body")"
expect_status 201 "$status" 'создаётся бронь торта'
RESERVATION_ID="$(php -r '$d=json_decode(file_get_contents($argv[1]),true); echo $d["id"] ?? "";' "$TMP_DIR/response.json")"

admin_body="$(php -r 'echo json_encode(["role"=>"admin","password"=>getenv("ADMIN_PASSWORD")], JSON_UNESCAPED_UNICODE);')"
status="$(request POST '/hlebny/auth/demo' "$TMP_DIR/response.json" "$ADMIN_COOKIE" "$admin_body")"
expect_status 200 "$status" 'демо-вход администратора проверяет пароль'
assert_json "$TMP_DIR/response.json" '$d["user"]["role"] === "admin"' 'сессия администратора выдана'

status="$(request GET '/hlebny/admin/summary' "$TMP_DIR/response.json" "$ADMIN_COOKIE")"
expect_status 200 "$status" 'администратор видит сводку'
status="$(request GET '/hlebny/admin/orders' "$TMP_DIR/response.json" "$ADMIN_COOKIE")"
expect_status 200 "$status" 'администратор видит список заказов'

status="$(request PATCH "/hlebny/admin/orders/$ORDER_ID/status" "$TMP_DIR/response.json" "$ADMIN_COOKIE" '{"status":"baking"}')"
expect_status 200 "$status" 'администратор меняет статус заказа'
assert_json "$TMP_DIR/response.json" '$d["status"] === "baking"' 'новый статус возвращён клиенту'

product_body='{"name":"Тестовая булочка","slug":"api-test-bun","category":"bakery","price":150,"weightGrams":80,"caloriesPer100":260,"ingredients":"Мука, масло","tags":["bestseller"],"imageUrl":"https://images.unsplash.com/photo-1530610476181-d83430b64dcd","popularity":1,"isAvailable":true}'
status="$(request POST '/hlebny/admin/products' "$TMP_DIR/response.json" "$ADMIN_COOKIE" "$product_body")"
expect_status 201 "$status" 'администратор добавляет товар'
PRODUCT_ID="$(php -r '$d=json_decode(file_get_contents($argv[1]),true); echo $d["id"] ?? "";' "$TMP_DIR/response.json")"
status="$(request PATCH "/hlebny/admin/products/$PRODUCT_ID" "$TMP_DIR/response.json" "$ADMIN_COOKIE" '{"price":175}')"
expect_status 200 "$status" 'администратор редактирует товар'
assert_json "$TMP_DIR/response.json" '$d["price"] === 175' 'новая цена сохранена'
status="$(request DELETE "/hlebny/admin/products/$PRODUCT_ID" "$TMP_DIR/response.json" "$ADMIN_COOKIE")"
expect_status 204 "$status" 'администратор удаляет товар'
PRODUCT_ID=""

status="$(request PATCH "/hlebny/admin/reservations/$RESERVATION_ID/status" "$TMP_DIR/response.json" "$ADMIN_COOKIE" '{"status":"confirmed"}')"
expect_status 200 "$status" 'администратор подтверждает бронь'
assert_json "$TMP_DIR/response.json" '$d["status"] === "confirmed"' 'статус брони обновлён'

printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC' | base64 -d > "$TMP_DIR/ok.png"
status="$(request POST '/hlebny/admin/uploads' "$TMP_DIR/response.json" "$ADMIN_COOKIE" '' "image=@$TMP_DIR/ok.png;type=image/png")"
expect_status 201 "$status" 'администратор загружает проверенный PNG'
uploaded_url="$(php -r '$d=json_decode(file_get_contents($argv[1]),true); echo $d["url"] ?? "";' "$TMP_DIR/response.json")"
UPLOAD_FILE="${uploaded_url##*/}"
status="$(request GET "/uploads/$UPLOAD_FILE" "$TMP_DIR/upload.png")"
expect_status 200 "$status" 'загруженное изображение отдаётся через PHP'
printf 'это не изображение' > "$TMP_DIR/not-image.txt"
status="$(request POST '/hlebny/admin/uploads' "$TMP_DIR/response.json" "$ADMIN_COOKIE" '' "image=@$TMP_DIR/not-image.txt;type=text/plain")"
expect_status 415 "$status" 'сервер отклоняет файл с неверным MIME'

echo "Все PHP/MySQL API smoke-тесты пройдены."
