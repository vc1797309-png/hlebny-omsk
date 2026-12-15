<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/catalog.php';
require_once __DIR__ . '/orders.php';
require_once __DIR__ . '/admin.php';

function hlebny_api_path(): ?string
{
    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    if (!is_string($requestPath)) {
        return null;
    }
    if (preg_match('#(?:^|/)api(?:/|$)#', $requestPath, $match, PREG_OFFSET_CAPTURE)) {
        $start = $match[0][1] + strlen($match[0][0]) - (str_ends_with($match[0][0], '/') ? 1 : 0);
        return '/' . ltrim(substr($requestPath, $start), '/');
    }
    return null;
}

function hlebny_handle_api(): never
{
    hlebny_cors();
    hlebny_require_same_site_mutation();
    if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }

    $path = hlebny_api_path();
    if ($path === null) {
        hlebny_error(404, 'API-маршрут не найден.');
    }
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

    try {
        if ($method === 'GET' && str_starts_with($path, '/uploads/')) {
            hlebny_serve_upload($path);
        }
        hlebny_catalog_route($method, $path);
        hlebny_auth_route($method, $path);
        hlebny_order_route($method, $path);
        hlebny_admin_route($method, $path);
        hlebny_error(404, 'API-маршрут не найден.');
    } catch (InvalidArgumentException $error) {
        hlebny_error(400, $error->getMessage());
    } catch (PDOException $error) {
        error_log('[hlebny-api] Database request failed: ' . $error->getMessage());
        hlebny_error(500, 'Не удалось выполнить запрос к базе данных.');
    } catch (Throwable $error) {
        error_log('[hlebny-api] Request failed: ' . $error->getMessage());
        hlebny_error(500, 'Внутренняя ошибка сервера.');
    }
}

if (PHP_SAPI === 'cli-server') {
    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    if (is_string($requestPath) && preg_match('#(?:^|/)api(?:/|$)#', $requestPath)) {
        hlebny_handle_api();
    }
    return false;
}

hlebny_handle_api();
