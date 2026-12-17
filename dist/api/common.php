<?php
declare(strict_types=1);

const HLEBNY_CATEGORIES = ['bread', 'bakery', 'cakes', 'desserts', 'drinks'];
const HLEBNY_TAGS = ['sugar-free', 'vegan', 'bestseller', 'fresh-from-oven'];
const HLEBNY_ORDER_STATUSES = ['accepted', 'baking', 'ready', 'completed', 'cancelled'];
const HLEBNY_RESERVATION_STATUSES = ['pending', 'confirmed', 'cancelled', 'completed'];

ini_set('display_errors', '0');
ini_set('log_errors', '1');

function hlebny_config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }

    $file = __DIR__ . '/config.php';
    $config = is_file($file) ? (require $file) : [];
    if (!is_array($config)) {
        throw new RuntimeException('api/config.php должен возвращать массив настроек.');
    }

    $keys = [
        'DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS', 'ADMIN_PASSWORD',
        'TG_BOT_TOKEN', 'TG_CHAT_ID', 'DEMO_ACCOUNTS_ENABLED', 'CORS_ORIGIN',
    ];
    foreach ($keys as $key) {
        $value = getenv($key);
        if ($value !== false) {
            $config[$key] = $value;
        }
    }

    // Backward-compatible aliases for older Replit secrets.
    if (empty($config['TG_BOT_TOKEN']) && getenv('TELEGRAM_BOT_TOKEN') !== false) {
        $config['TG_BOT_TOKEN'] = (string) getenv('TELEGRAM_BOT_TOKEN');
    }
    if (empty($config['TG_CHAT_ID']) && getenv('TELEGRAM_CHAT_ID') !== false) {
        $config['TG_CHAT_ID'] = (string) getenv('TELEGRAM_CHAT_ID');
    }

    $config += [
        'DB_HOST' => 'localhost',
        'DB_NAME' => '',
        'DB_USER' => '',
        'DB_PASS' => '',
        'ADMIN_PASSWORD' => '',
        'TG_BOT_TOKEN' => '',
        'TG_CHAT_ID' => '',
        'DEMO_ACCOUNTS_ENABLED' => 'false',
        'CORS_ORIGIN' => '',
    ];

    return $config;
}

function hlebny_pdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $config = hlebny_config();
    foreach (['DB_NAME', 'DB_USER'] as $key) {
        if ($config[$key] === '') {
            throw new RuntimeException("Не задана обязательная настройка {$key}.");
        }
    }

    $host = (string) $config['DB_HOST'];
    $dsn = str_starts_with($host, 'unix:')
        ? 'mysql:unix_socket=' . substr($host, 5) . ';dbname=' . $config['DB_NAME'] . ';charset=utf8mb4'
        : 'mysql:host=' . $host . ';dbname=' . $config['DB_NAME'] . ';charset=utf8mb4';

    $pdo = new PDO($dsn, (string) $config['DB_USER'], (string) $config['DB_PASS'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
    ]);
    $timezone = $pdo->prepare("SET time_zone = '+00:00'");
    $timezone->execute();
    return $pdo;
}

function hlebny_scalar(string $sql): mixed
{
    $statement = hlebny_pdo()->prepare($sql);
    $statement->execute();
    return $statement->fetchColumn();
}

function hlebny_json(int $status, mixed $data = null): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    if ($status !== 204) {
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    }
    exit;
}

function hlebny_error(int $status, string $message): never
{
    hlebny_json($status, ['error' => $message]);
}

function hlebny_request_body(): array
{
    $contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($contentType !== 'application/json') {
        hlebny_error(415, 'Ожидается запрос в формате JSON.');
    }

    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > 1_048_576) {
        hlebny_error(413, 'Размер запроса превышает 1 МБ.');
    }

    $raw = file_get_contents('php://input');
    $body = json_decode($raw ?: '', true);
    if (!is_array($body)) {
        hlebny_error(400, 'Не удалось прочитать данные запроса.');
    }
    return $body;
}

function hlebny_optional_string(mixed $value, int $maxLength = 1000): ?string
{
    if ($value === null) {
        return null;
    }
    if (!is_string($value)) {
        hlebny_error(400, 'Одно из текстовых полей заполнено неверно.');
    }
    $value = trim($value);
    if (mb_strlen($value) > $maxLength) {
        hlebny_error(400, 'Одно из текстовых полей слишком длинное.');
    }
    return $value === '' ? null : $value;
}

function hlebny_required_string(array $body, string $key, int $minLength, int $maxLength): string
{
    $value = $body[$key] ?? null;
    if (!is_string($value)) {
        hlebny_error(400, "Заполните поле «{$key}».");
    }
    $value = trim($value);
    if (mb_strlen($value) < $minLength || mb_strlen($value) > $maxLength) {
        hlebny_error(400, "Поле «{$key}» имеет неверную длину.");
    }
    return $value;
}

function hlebny_positive_int(mixed $value, string $label, int $max = 2_000_000_000): int
{
    $result = filter_var($value, FILTER_VALIDATE_INT);
    if ($result === false || $result < 1 || $result > $max) {
        hlebny_error(400, "Поле «{$label}» должно быть положительным целым числом.");
    }
    return $result;
}

function hlebny_decode_json(mixed $value, array $fallback = []): array
{
    if (is_array($value)) {
        return $value;
    }
    if (!is_string($value) || $value === '') {
        return $fallback;
    }
    $decoded = json_decode($value, true);
    return is_array($decoded) ? $decoded : $fallback;
}

function hlebny_iso_date(mixed $value): ?string
{
    if (!$value) {
        return null;
    }
    try {
        return (new DateTimeImmutable((string) $value, new DateTimeZone('UTC')))
            ->setTimezone(new DateTimeZone('UTC'))
            ->format('Y-m-d\TH:i:s\Z');
    } catch (Throwable) {
        return null;
    }
}

function hlebny_local_image_url(string $source): string
{
    if (parse_url($source, PHP_URL_HOST) !== 'images.unsplash.com') {
        return $source;
    }

    $imageName = basename((string) parse_url($source, PHP_URL_PATH));
    if (!preg_match('/\Aphoto-[A-Za-z0-9-]+\z/', $imageName)) {
        return $source;
    }

    $fileName = $imageName . '.webp';
    $projectPublicPath = dirname(__DIR__) . '/public/assets/' . $fileName;
    $deployedPublicPath = dirname(__DIR__) . '/assets/' . $fileName;
    if (is_file($projectPublicPath) || is_file($deployedPublicPath)) {
        return './assets/' . $fileName;
    }

    return $source;
}

function hlebny_product(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'name' => (string) $row['name'],
        'slug' => (string) $row['slug'],
        'category' => (string) $row['category'],
        'price' => (int) $row['price'],
        'weightGrams' => (int) $row['weight_grams'],
        'caloriesPer100' => (int) $row['calories_per_100'],
        'ingredients' => (string) $row['ingredients'],
        'tags' => hlebny_decode_json($row['tags']),
        'imageUrl' => hlebny_local_image_url((string) $row['image_url']),
        'popularity' => (int) $row['popularity'],
        'isAvailable' => (bool) $row['is_available'],
        'createdAt' => hlebny_iso_date($row['created_at']) ?? gmdate('Y-m-d\TH:i:s\Z'),
    ];
}

function hlebny_user(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'email' => (string) $row['email'],
        'login' => (string) $row['login'],
        'displayName' => (string) $row['display_name'],
        'role' => (string) $row['role'],
        'phone' => $row['phone'] === null ? null : (string) $row['phone'],
        'savedAddress' => $row['saved_address'] === null ? null : (string) $row['saved_address'],
        'favoriteStoreId' => $row['favorite_store_id'] === null ? null : (string) $row['favorite_store_id'],
    ];
}

function hlebny_order(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'orderNumber' => (string) $row['order_number'],
        'status' => (string) $row['status'],
        'fulfillmentType' => (string) $row['fulfillment_type'],
        'storeId' => $row['store_id'] === null ? null : (string) $row['store_id'],
        'storeName' => $row['store_name'] === null ? null : (string) $row['store_name'],
        'pickupAt' => hlebny_iso_date($row['pickup_at']),
        'deliveryAddress' => $row['delivery_address'] === null ? null : (string) $row['delivery_address'],
        'customerName' => (string) $row['customer_name'],
        'customerPhone' => (string) $row['customer_phone'],
        'customerEmail' => $row['customer_email'] === null ? null : (string) $row['customer_email'],
        'comment' => $row['comment'] === null ? null : (string) $row['comment'],
        'items' => hlebny_decode_json($row['items']),
        'total' => (int) $row['total'],
        'createdAt' => hlebny_iso_date($row['created_at']) ?? gmdate('Y-m-d\TH:i:s\Z'),
    ];
}

function hlebny_reservation(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'reservationNumber' => (string) $row['reservation_number'],
        'kind' => (string) $row['kind'],
        'storeId' => (string) $row['store_id'],
        'storeName' => (string) $row['store_name'],
        'date' => (string) ($row['reservation_date'] ?? $row['date'] ?? ''),
        'time' => substr((string) ($row['reservation_time'] ?? $row['time'] ?? ''), 0, 5),
        'guests' => (int) $row['guests'],
        'comment' => $row['comment'] === null ? null : (string) $row['comment'],
        'contactName' => (string) $row['contact_name'],
        'contactPhone' => (string) $row['contact_phone'],
        'status' => (string) $row['status'],
        'createdAt' => hlebny_iso_date($row['created_at']) ?? gmdate('Y-m-d\TH:i:s\Z'),
    ];
}

function hlebny_cors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $allowed = trim((string) hlebny_config()['CORS_ORIGIN']);
    $allowedOrigins = array_filter(array_map('trim', explode(',', $allowed)));
    $sameOrigin = ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'same-origin';
    $forwardedHost = explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? ''), 2)[0];
    $requestHost = $forwardedHost !== ''
        ? $forwardedHost
        : (string) ($_SERVER['HTTP_HOST'] ?? '');
    if (!$sameOrigin && $origin !== '' && $requestHost !== '') {
        $originHost = parse_url($origin, PHP_URL_HOST);
        $requestHost = strtolower((string) preg_replace('/:\d+$/', '', $requestHost));
        $sameOrigin = is_string($originHost) && strtolower($originHost) === $requestHost;
    }

    if ($origin !== '' && ($sameOrigin || in_array($origin, $allowedOrigins, true))) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
        header('Access-Control-Allow-Credentials: true');
        header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');
        header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
    } elseif ($origin !== '') {
        hlebny_error(403, 'Запрос с этого сайта не разрешён.');
    }
}

function hlebny_require_same_site_mutation(): void
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (!in_array($method, ['POST', 'PATCH', 'PUT', 'DELETE'], true)) {
        return;
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return;
    }
    if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'same-origin') {
        return;
    }
    $forwardedHost = explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? ''), 2)[0];
    $host = strtolower((string) preg_replace('/:\d+$/', '', $forwardedHost ?: ($_SERVER['HTTP_HOST'] ?? '')));
    $originHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
    if ($host !== '' && $host === $originHost) {
        return;
    }
    $allowed = array_filter(array_map('trim', explode(',', (string) hlebny_config()['CORS_ORIGIN'])));
    if (!in_array($origin, $allowed, true)) {
        hlebny_error(403, 'Источник запроса не разрешён.');
    }
}

function hlebny_store_rows(): array
{
    $statement = hlebny_pdo()->prepare('SELECT id, name, district, address, phone, hours FROM bakery_stores ORDER BY sort_order, id');
    $statement->execute();
    return array_map(static fn(array $row): array => [
        'id' => (string) $row['id'],
        'name' => (string) $row['name'],
        'district' => (string) $row['district'],
        'address' => (string) $row['address'],
        'phone' => (string) $row['phone'],
        'hours' => (string) $row['hours'],
    ], $statement->fetchAll());
}

function hlebny_find_store(string $id): ?array
{
    $statement = hlebny_pdo()->prepare('SELECT id, name, district, address, phone, hours FROM bakery_stores WHERE id = :id LIMIT 1');
    $statement->execute(['id' => $id]);
    $row = $statement->fetch();
    if (!$row) {
        return null;
    }
    return [
        'id' => (string) $row['id'],
        'name' => (string) $row['name'],
        'district' => (string) $row['district'],
        'address' => (string) $row['address'],
        'phone' => (string) $row['phone'],
        'hours' => (string) $row['hours'],
    ];
}
