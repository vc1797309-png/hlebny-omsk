<?php
declare(strict_types=1);

function hlebny_order_message(array $order): string
{
    $fulfillment = $order['fulfillmentType'] === 'pickup'
        ? 'Самовывоз: ' . ($order['storeName'] ?? 'пекарня не выбрана') .
            ($order['pickupAt'] ? ', ' . (new DateTimeImmutable($order['pickupAt']))->setTimezone(new DateTimeZone('Asia/Omsk'))->format('d.m.Y H:i') : '')
        : 'Доставка: ' . ($order['deliveryAddress'] ?? 'адрес не указан');
    $lines = array_map(
        static fn(array $item): string => '• ' . $item['name'] . ' × ' . $item['quantity'] .
            ' — ' . number_format((int) $item['price'] * (int) $item['quantity'], 0, ',', ' ') . ' ₽',
        $order['items']
    );
    return implode("\n", [
        'Новый заказ «Хлебный Омск» ' . $order['orderNumber'],
        $order['customerName'] . ', ' . $order['customerPhone'],
        $fulfillment,
        '',
        ...$lines,
        '',
        'Итого: ' . number_format((int) $order['total'], 0, ',', ' ') . ' ₽',
    ]);
}

function hlebny_send_telegram(string $message): string
{
    $config = hlebny_config();
    $token = (string) $config['TG_BOT_TOKEN'];
    $chatId = (string) $config['TG_CHAT_ID'];
    if ($token === '' || $chatId === '') {
        return 'not_configured';
    }

    $payload = json_encode(['chat_id' => $chatId, 'text' => $message], JSON_UNESCAPED_UNICODE);
    $context = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/json\r\n",
            'content' => $payload,
            'timeout' => 8,
            'ignore_errors' => true,
        ],
    ]);
    $response = @file_get_contents('https://api.telegram.org/bot' . $token . '/sendMessage', false, $context);
    if (!is_string($response)) {
        return 'failed';
    }
    $decoded = json_decode($response, true);
    return is_array($decoded) && ($decoded['ok'] ?? false) === true ? 'sent' : 'failed';
}

function hlebny_order_number(): string
{
    return 'HO-' . gmdate('Y') . '-' . strtoupper(bin2hex(random_bytes(3)));
}

function hlebny_reservation_number(): string
{
    return 'HO-B-' . strtoupper(bin2hex(random_bytes(4)));
}

function hlebny_order_route(string $method, string $path): bool
{
    $pdo = hlebny_pdo();

    if ($method === 'GET' && $path === '/hlebny/orders') {
        $user = hlebny_require_user();
        $status = $_GET['status'] ?? null;
        if ($status !== null && !in_array($status, HLEBNY_ORDER_STATUSES, true)) {
            hlebny_error(400, 'Неизвестный статус заказа.');
        }
        $sql = 'SELECT * FROM bakery_orders WHERE user_id = :user_id';
        $params = ['user_id' => (int) $user['id']];
        if (is_string($status) && $status !== '') {
            $sql .= ' AND status = :status';
            $params['status'] = $status;
        }
        $sql .= ' ORDER BY created_at DESC, id DESC';
        $statement = $pdo->prepare($sql);
        $statement->execute($params);
        hlebny_json(200, array_map('hlebny_order', $statement->fetchAll()));
    }

    if ($method === 'POST' && $path === '/hlebny/orders') {
        $body = hlebny_request_body();
        $items = $body['items'] ?? null;
        if (!is_array($items) || count($items) < 1 || count($items) > 100) {
            hlebny_error(400, 'Добавьте хотя бы один товар в заказ.');
        }
        $merged = [];
        foreach ($items as $item) {
            if (!is_array($item)) {
                hlebny_error(400, 'Состав заказа заполнен неверно.');
            }
            $productId = hlebny_positive_int($item['productId'] ?? null, 'productId');
            $quantity = hlebny_positive_int($item['quantity'] ?? null, 'quantity', 50);
            $merged[$productId] = ($merged[$productId] ?? 0) + $quantity;
            if ($merged[$productId] > 50) {
                hlebny_error(400, 'Количество одной позиции не может превышать 50.');
            }
        }

        $fulfillmentType = $body['fulfillmentType'] ?? null;
        if (!in_array($fulfillmentType, ['pickup', 'delivery'], true)) {
            hlebny_error(400, 'Выберите самовывоз или доставку.');
        }
        $store = null;
        $pickupAt = null;
        if ($fulfillmentType === 'pickup') {
            $storeId = hlebny_required_string($body, 'storeId', 1, 32);
            $store = hlebny_find_store($storeId);
            if (!$store) {
                hlebny_error(400, 'Выберите одну из трёх пекарен Омска.');
            }
            $pickupValue = hlebny_required_string($body, 'pickupAt', 10, 80);
            try {
                $pickupDate = new DateTimeImmutable($pickupValue, new DateTimeZone('Asia/Omsk'));
            } catch (Throwable) {
                hlebny_error(400, 'Укажите корректное время самовывоза.');
            }
            if ($pickupDate->getTimestamp() <= time()) {
                hlebny_error(400, 'Время самовывоза должно быть в будущем.');
            }
            $pickupAt = $pickupDate->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
        }
        $deliveryAddress = null;
        if ($fulfillmentType === 'delivery') {
            $deliveryAddress = hlebny_required_string($body, 'deliveryAddress', 8, 500);
        }

        $customerName = hlebny_required_string($body, 'customerName', 2, 160);
        $customerPhone = hlebny_required_string($body, 'customerPhone', 7, 40);
        $customerEmail = hlebny_optional_string($body['customerEmail'] ?? null, 254);
        if ($customerEmail !== null && !filter_var($customerEmail, FILTER_VALIDATE_EMAIL)) {
            hlebny_error(400, 'Укажите корректный email.');
        }
        $comment = hlebny_optional_string($body['comment'] ?? null, 500);

        $ids = array_keys($merged);
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $pdo->beginTransaction();
        try {
            $select = $pdo->prepare("SELECT * FROM bakery_products WHERE id IN ({$placeholders}) FOR UPDATE");
            $select->execute($ids);
            $products = [];
            foreach ($select->fetchAll() as $product) {
                $products[(int) $product['id']] = $product;
            }
            $orderItems = [];
            foreach ($merged as $productId => $quantity) {
                $product = $products[$productId] ?? null;
                if (!$product || !(bool) $product['is_available']) {
                    $pdo->rollBack();
                    hlebny_error(409, 'Одна из позиций закончилась. Обновите корзину.');
                }
                $orderItems[] = [
                    'productId' => (int) $product['id'],
                    'name' => (string) $product['name'],
                    'price' => (int) $product['price'],
                    'quantity' => (int) $quantity,
                    'weightGrams' => (int) $product['weight_grams'],
                    'imageUrl' => (string) $product['image_url'],
                ];
            }
            $total = array_reduce(
                $orderItems,
                static fn(int $sum, array $item): int => $sum + $item['price'] * $item['quantity'],
                0
            );
            $user = hlebny_current_user();
            $insert = $pdo->prepare(
                'INSERT INTO bakery_orders
                 (order_number, user_id, status, fulfillment_type, store_id, store_name, pickup_at,
                  delivery_address, customer_name, customer_phone, customer_email, comment, items, total)
                 VALUES
                 (:order_number, :user_id, :status, :fulfillment_type, :store_id, :store_name, :pickup_at,
                  :delivery_address, :customer_name, :customer_phone, :customer_email, :comment, :items, :total)'
            );
            $insert->execute([
                'order_number' => hlebny_order_number(),
                'user_id' => $user ? (int) $user['id'] : null,
                'status' => 'accepted',
                'fulfillment_type' => $fulfillmentType,
                'store_id' => $store['id'] ?? null,
                'store_name' => $store['name'] ?? null,
                'pickup_at' => $pickupAt,
                'delivery_address' => $deliveryAddress,
                'customer_name' => $customerName,
                'customer_phone' => $customerPhone,
                'customer_email' => $customerEmail,
                'comment' => $comment,
                'items' => json_encode($orderItems, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'total' => $total,
            ]);
            $orderId = (int) $pdo->lastInsertId();
            $selectOrder = $pdo->prepare('SELECT * FROM bakery_orders WHERE id = :id LIMIT 1');
            $selectOrder->execute(['id' => $orderId]);
            $orderRow = $selectOrder->fetch();
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }

        $order = hlebny_order($orderRow);
        $message = hlebny_order_message($order);
        hlebny_json(201, [
            'order' => $order,
            'telegramDelivery' => hlebny_send_telegram($message),
            'telegramMessage' => $message,
            'telegramManualUrl' => 'https://t.me/share/url?text=' . rawurlencode($message),
            'whatsappManualUrl' => 'https://wa.me/?text=' . rawurlencode($message),
        ]);
    }

    if ($method === 'GET' && preg_match('#^/hlebny/orders/([1-9][0-9]*)$#', $path, $match)) {
        $user = hlebny_require_user();
        $statement = $pdo->prepare('SELECT * FROM bakery_orders WHERE id = :id LIMIT 1');
        $statement->execute(['id' => (int) $match[1]]);
        $order = $statement->fetch();
        if (!$order || ((int) ($order['user_id'] ?? 0) !== (int) $user['id'] && $user['role'] !== 'admin')) {
            hlebny_error(404, 'Заказ не найден.');
        }
        hlebny_json(200, hlebny_order($order));
    }

    if ($method === 'POST' && preg_match('#^/hlebny/orders/([1-9][0-9]*)/repeat$#', $path, $match)) {
        $user = hlebny_require_user();
        $statement = $pdo->prepare('SELECT * FROM bakery_orders WHERE id = :id LIMIT 1');
        $statement->execute(['id' => (int) $match[1]]);
        $order = $statement->fetch();
        if (!$order || ((int) ($order['user_id'] ?? 0) !== (int) $user['id'] && $user['role'] !== 'admin')) {
            hlebny_error(404, 'Заказ не найден.');
        }
        $previousItems = hlebny_decode_json($order['items']);
        $ids = array_values(array_unique(array_map(
            static fn(array $item): int => (int) $item['productId'],
            $previousItems
        )));
        $products = [];
        if ($ids) {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $select = $pdo->prepare("SELECT * FROM bakery_products WHERE id IN ({$placeholders})");
            $select->execute($ids);
            foreach ($select->fetchAll() as $product) {
                $products[(int) $product['id']] = $product;
            }
        }
        $result = [];
        foreach ($previousItems as $previous) {
            $current = $products[(int) $previous['productId']] ?? null;
            $result[] = [
                'productId' => (int) $previous['productId'],
                'name' => $current['name'] ?? $previous['name'],
                'price' => (int) ($current['price'] ?? $previous['price']),
                'quantity' => (int) $previous['quantity'],
                'imageUrl' => $current['image_url'] ?? $previous['imageUrl'],
                'isAvailable' => $current ? (bool) $current['is_available'] : false,
            ];
        }
        hlebny_json(200, ['items' => $result]);
    }

    if ($method === 'GET' && $path === '/hlebny/reservations') {
        $user = hlebny_require_user();
        $statement = $pdo->prepare('SELECT * FROM bakery_reservations WHERE user_id = :user_id ORDER BY created_at DESC, id DESC');
        $statement->execute(['user_id' => (int) $user['id']]);
        hlebny_json(200, array_map('hlebny_reservation', $statement->fetchAll()));
    }

    if ($method === 'POST' && $path === '/hlebny/reservations') {
        $body = hlebny_request_body();
        $kind = $body['kind'] ?? null;
        if (!in_array($kind, ['table', 'cake'], true)) {
            hlebny_error(400, 'Выберите столик или заказ торта.');
        }
        $storeId = hlebny_required_string($body, 'storeId', 1, 32);
        $store = hlebny_find_store($storeId);
        if (!$store) {
            hlebny_error(400, 'Выберите одну из трёх пекарен Омска.');
        }
        $date = hlebny_required_string($body, 'date', 10, 10);
        $parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $date, new DateTimeZone('Asia/Omsk'));
        $dateErrors = DateTimeImmutable::getLastErrors();
        if (!$parsedDate || ($dateErrors && ($dateErrors['warning_count'] || $dateErrors['error_count'])) ||
            $parsedDate->format('Y-m-d') !== $date ||
            $date < (new DateTimeImmutable('today', new DateTimeZone('Asia/Omsk')))->format('Y-m-d')) {
            hlebny_error(400, 'Выберите сегодняшнюю или будущую дату.');
        }
        $time = hlebny_required_string($body, 'time', 5, 5);
        if (!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/', $time)) {
            hlebny_error(400, 'Укажите корректное время.');
        }
        $guests = filter_var($body['guests'] ?? null, FILTER_VALIDATE_INT);
        if ($guests === false || $guests < 1 || $guests > 20) {
            hlebny_error(400, 'Количество гостей должно быть от 1 до 20.');
        }
        $name = hlebny_required_string($body, 'contactName', 2, 160);
        $phone = hlebny_required_string($body, 'contactPhone', 7, 40);
        $comment = hlebny_optional_string($body['comment'] ?? null, 1000);
        $user = hlebny_current_user();
        $insert = $pdo->prepare(
            'INSERT INTO bakery_reservations
             (reservation_number, user_id, kind, store_id, store_name, reservation_date, reservation_time,
              guests, comment, contact_name, contact_phone, status)
             VALUES (:number, :user_id, :kind, :store_id, :store_name, :date, :time,
              :guests, :comment, :contact_name, :contact_phone, :status)'
        );
        $insert->execute([
            'number' => hlebny_reservation_number(),
            'user_id' => $user ? (int) $user['id'] : null,
            'kind' => $kind,
            'store_id' => $store['id'],
            'store_name' => $store['name'],
            'date' => $date,
            'time' => $time . ':00',
            'guests' => $guests,
            'comment' => $comment,
            'contact_name' => $name,
            'contact_phone' => $phone,
            'status' => 'pending',
        ]);
        $statement = $pdo->prepare('SELECT * FROM bakery_reservations WHERE id = :id');
        $statement->execute(['id' => (int) $pdo->lastInsertId()]);
        hlebny_json(201, hlebny_reservation($statement->fetch()));
    }

    return false;
}
