<?php
declare(strict_types=1);

function hlebny_product_input(array $body, bool $partial = false): array
{
    $allowed = [
        'name', 'slug', 'category', 'price', 'weightGrams', 'caloriesPer100',
        'ingredients', 'tags', 'imageUrl', 'popularity', 'isAvailable',
    ];
    if (array_diff(array_keys($body), $allowed)) {
        hlebny_error(400, 'Товар содержит неизвестные поля.');
    }
    if ($partial && count($body) === 0) {
        hlebny_error(400, 'Укажите поля товара для изменения.');
    }

    $fields = [];
    $stringRules = [
        'name' => ['name', 2, 180],
        'slug' => ['slug', 2, 180],
        'ingredients' => ['ingredients', 2, 5000],
        'imageUrl' => ['image_url', 1, 1000],
    ];
    foreach ($stringRules as $key => [$column, $min, $max]) {
        if (!$partial || array_key_exists($key, $body)) {
            $fields[$column] = hlebny_required_string($body, $key, $min, $max);
        }
    }
    if (!$partial || array_key_exists('category', $body)) {
        if (!in_array($body['category'] ?? null, HLEBNY_CATEGORIES, true)) {
            hlebny_error(400, 'Выберите корректную категорию товара.');
        }
        $fields['category'] = $body['category'];
    }
    foreach ([
        'price' => ['price', 1, 2_000_000],
        'weightGrams' => ['weight_grams', 1, 100_000],
        'caloriesPer100' => ['calories_per_100', 0, 10_000],
        'popularity' => ['popularity', 0, 2_000_000_000],
    ] as $key => [$column, $min, $max]) {
        if (!$partial || array_key_exists($key, $body)) {
            $value = filter_var($body[$key] ?? null, FILTER_VALIDATE_INT);
            if ($value === false || $value < $min || $value > $max) {
                hlebny_error(400, "Поле «{$key}» заполнено неверно.");
            }
            $fields[$column] = $value;
        }
    }
    if (!$partial || array_key_exists('tags', $body)) {
        $tags = $body['tags'] ?? [];
        if (!is_array($tags) || array_filter($tags, static fn(mixed $tag): bool => !is_string($tag)) ||
            count(array_diff($tags, HLEBNY_TAGS)) > 0) {
            hlebny_error(400, 'Проверьте список тегов товара.');
        }
        $fields['tags'] = json_encode(array_values(array_unique($tags)), JSON_UNESCAPED_UNICODE);
    }
    if (!$partial || array_key_exists('isAvailable', $body)) {
        if (!is_bool($body['isAvailable'] ?? null)) {
            hlebny_error(400, 'Наличие должно быть логическим значением.');
        }
        $fields['is_available'] = $body['isAvailable'] ? 1 : 0;
    }
    return $fields;
}

function hlebny_status_filter(string $table, array $allowedStatuses): array
{
    $status = $_GET['status'] ?? null;
    if ($status !== null && (!is_string($status) || !in_array($status, $allowedStatuses, true))) {
        hlebny_error(400, 'Неизвестный статус.');
    }
    $sql = "SELECT * FROM {$table}";
    $params = [];
    if (is_string($status) && $status !== '') {
        $sql .= ' WHERE status = :status';
        $params['status'] = $status;
    }
    $sql .= ' ORDER BY created_at DESC, id DESC';
    return [$sql, $params];
}

function hlebny_save_upload(): never
{
    hlebny_require_admin();
    $file = $_FILES['image'] ?? null;
    if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        hlebny_error(400, 'Выберите фотографию товара для загрузки.');
    }
    if ((int) $file['size'] < 1 || (int) $file['size'] > 5 * 1024 * 1024) {
        hlebny_error(413, 'Размер изображения должен быть не больше 5 МБ.');
    }
    $temporaryPath = (string) $file['tmp_name'];
    if (!is_uploaded_file($temporaryPath)) {
        hlebny_error(400, 'Не удалось проверить загруженный файл.');
    }
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($temporaryPath);
    $extensions = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    if (!is_string($mime) || !isset($extensions[$mime]) || @getimagesize($temporaryPath) === false) {
        hlebny_error(415, 'Разрешены только корректные изображения JPEG, PNG и WebP.');
    }

    $filename = bin2hex(random_bytes(18)) . '.' . $extensions[$mime];
    $uploadDirectory = dirname(__DIR__) . '/uploads';
    if (!is_dir($uploadDirectory) && !mkdir($uploadDirectory, 0755, true) && !is_dir($uploadDirectory)) {
        hlebny_error(500, 'Не удалось подготовить папку для изображений.');
    }
    if (!move_uploaded_file($temporaryPath, $uploadDirectory . '/' . $filename)) {
        hlebny_error(500, 'Не удалось сохранить изображение.');
    }
    hlebny_json(201, ['url' => './api/uploads/' . $filename]);
}

function hlebny_serve_upload(string $path): never
{
    if (!preg_match('#^/uploads/([a-f0-9]{36}\.(?:jpg|png|webp))$#', $path, $match)) {
        hlebny_error(404, 'Изображение не найдено.');
    }
    $directory = realpath(dirname(__DIR__) . '/uploads');
    $file = $directory ? realpath($directory . '/' . $match[1]) : false;
    if (!$directory || !$file || !str_starts_with($file, $directory . DIRECTORY_SEPARATOR) || !is_file($file)) {
        hlebny_error(404, 'Изображение не найдено.');
    }
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        hlebny_error(415, 'Формат изображения не поддерживается.');
    }
    header('Content-Type: ' . $mime);
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: public, max-age=31536000, immutable');
    header('Content-Length: ' . filesize($file));
    readfile($file);
    exit;
}

function hlebny_admin_route(string $method, string $path): bool
{
    if (!str_starts_with($path, '/hlebny/admin/')) {
        return false;
    }
    hlebny_require_admin();
    $pdo = hlebny_pdo();

    if ($method === 'GET' && $path === '/hlebny/admin/summary') {
        $orderCount = (int) hlebny_scalar('SELECT COUNT(*) FROM bakery_orders');
        $pendingOrders = (int) hlebny_scalar("SELECT COUNT(*) FROM bakery_orders WHERE status IN ('accepted', 'baking')");
        $reservationCount = (int) hlebny_scalar('SELECT COUNT(*) FROM bakery_reservations');
        $pendingReservations = (int) hlebny_scalar("SELECT COUNT(*) FROM bakery_reservations WHERE status = 'pending'");
        $weeklyRevenue = (int) hlebny_scalar(
            "SELECT COALESCE(SUM(total), 0) FROM bakery_orders
             WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY) AND status <> 'cancelled'"
        );
        $weeklyOrdersQuery = $pdo->prepare(
            "SELECT items FROM bakery_orders
             WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY) AND status <> 'cancelled'"
        );
        $weeklyOrdersQuery->execute();
        $weeklyOrders = $weeklyOrdersQuery->fetchAll();
        $top = [];
        foreach ($weeklyOrders as $order) {
            foreach (hlebny_decode_json($order['items']) as $item) {
                $id = (int) ($item['productId'] ?? 0);
                if ($id < 1) {
                    continue;
                }
                if (!isset($top[$id])) {
                    $top[$id] = ['productId' => $id, 'name' => (string) ($item['name'] ?? 'Товар'), 'quantity' => 0];
                }
                $top[$id]['quantity'] += (int) ($item['quantity'] ?? 0);
            }
        }
        usort($top, static fn(array $a, array $b): int => $b['quantity'] <=> $a['quantity']);
        hlebny_json(200, [
            'orderCount' => $orderCount,
            'pendingOrders' => $pendingOrders,
            'reservationCount' => $reservationCount,
            'pendingReservations' => $pendingReservations,
            'weeklyRevenue' => $weeklyRevenue,
            'topProducts' => array_slice(array_values($top), 0, 5),
        ]);
    }

    if ($method === 'GET' && $path === '/hlebny/admin/products') {
        $statement = $pdo->prepare('SELECT * FROM bakery_products ORDER BY created_at DESC, id DESC');
        $statement->execute();
        hlebny_json(200, array_map('hlebny_product', $statement->fetchAll()));
    }
    if ($method === 'POST' && $path === '/hlebny/admin/uploads') {
        hlebny_save_upload();
    }
    if ($method === 'POST' && $path === '/hlebny/admin/products') {
        $fields = hlebny_product_input(hlebny_request_body());
        $keys = array_keys($fields);
        $columns = implode(', ', $keys);
        $values = implode(', ', array_map(static fn(string $key): string => ':' . $key, $keys));
        $statement = $pdo->prepare("INSERT INTO bakery_products ({$columns}) VALUES ({$values})");
        $statement->execute($fields);
        $statement = $pdo->prepare('SELECT * FROM bakery_products WHERE id = :id');
        $statement->execute(['id' => (int) $pdo->lastInsertId()]);
        hlebny_json(201, hlebny_product($statement->fetch()));
    }
    if ($method === 'PATCH' && preg_match('#^/hlebny/admin/products/([1-9][0-9]*)$#', $path, $match)) {
        $fields = hlebny_product_input(hlebny_request_body(), true);
        $sets = [];
        foreach ($fields as $key => $value) {
            $sets[] = "{$key} = :{$key}";
        }
        $fields['id'] = (int) $match[1];
        $statement = $pdo->prepare('UPDATE bakery_products SET ' . implode(', ', $sets) . ' WHERE id = :id');
        $statement->execute($fields);
        $select = $pdo->prepare('SELECT * FROM bakery_products WHERE id = :id');
        $select->execute(['id' => (int) $match[1]]);
        $product = $select->fetch();
        if (!$product) {
            hlebny_error(404, 'Товар не найден.');
        }
        hlebny_json(200, hlebny_product($product));
    }
    if ($method === 'DELETE' && preg_match('#^/hlebny/admin/products/([1-9][0-9]*)$#', $path, $match)) {
        $statement = $pdo->prepare('DELETE FROM bakery_products WHERE id = :id');
        $statement->execute(['id' => (int) $match[1]]);
        if ($statement->rowCount() === 0) {
            hlebny_error(404, 'Товар не найден.');
        }
        hlebny_json(204);
    }
    if ($method === 'GET' && $path === '/hlebny/admin/orders') {
        [$sql, $params] = hlebny_status_filter('bakery_orders', HLEBNY_ORDER_STATUSES);
        $statement = $pdo->prepare($sql);
        $statement->execute($params);
        hlebny_json(200, array_map('hlebny_order', $statement->fetchAll()));
    }
    if ($method === 'PATCH' && preg_match('#^/hlebny/admin/orders/([1-9][0-9]*)/status$#', $path, $match)) {
        $body = hlebny_request_body();
        if (!in_array($body['status'] ?? null, HLEBNY_ORDER_STATUSES, true)) {
            hlebny_error(400, 'Выберите корректный статус заказа.');
        }
        $statement = $pdo->prepare('UPDATE bakery_orders SET status = :status WHERE id = :id');
        $statement->execute(['status' => $body['status'], 'id' => (int) $match[1]]);
        $select = $pdo->prepare('SELECT * FROM bakery_orders WHERE id = :id LIMIT 1');
        $select->execute(['id' => (int) $match[1]]);
        $order = $select->fetch();
        if (!$order) {
            hlebny_error(404, 'Заказ не найден.');
        }
        hlebny_json(200, hlebny_order($order));
    }
    if ($method === 'GET' && $path === '/hlebny/admin/reservations') {
        [$sql, $params] = hlebny_status_filter('bakery_reservations', HLEBNY_RESERVATION_STATUSES);
        $statement = $pdo->prepare($sql);
        $statement->execute($params);
        hlebny_json(200, array_map('hlebny_reservation', $statement->fetchAll()));
    }
    if ($method === 'PATCH' && preg_match('#^/hlebny/admin/reservations/([1-9][0-9]*)/status$#', $path, $match)) {
        $body = hlebny_request_body();
        if (!in_array($body['status'] ?? null, HLEBNY_RESERVATION_STATUSES, true)) {
            hlebny_error(400, 'Выберите корректный статус брони.');
        }
        $statement = $pdo->prepare('UPDATE bakery_reservations SET status = :status WHERE id = :id');
        $statement->execute(['status' => $body['status'], 'id' => (int) $match[1]]);
        $select = $pdo->prepare('SELECT * FROM bakery_reservations WHERE id = :id LIMIT 1');
        $select->execute(['id' => (int) $match[1]]);
        $reservation = $select->fetch();
        if (!$reservation) {
            hlebny_error(404, 'Бронирование не найдено.');
        }
        hlebny_json(200, hlebny_reservation($reservation));
    }

    return false;
}
