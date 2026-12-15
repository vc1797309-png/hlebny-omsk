<?php
declare(strict_types=1);

function hlebny_current_user(): ?array
{
    static $user = null;
    static $resolved = false;
    if ($resolved) {
        return $user;
    }
    $resolved = true;

    $token = $_COOKIE['hlebny_session'] ?? '';
    if (!is_string($token) || strlen($token) < 32) {
        return null;
    }

    $statement = hlebny_pdo()->prepare(
        'SELECT u.* FROM bakery_sessions s
         INNER JOIN bakery_users u ON u.id = s.user_id
         WHERE s.token_hash = :token_hash AND s.expires_at > UTC_TIMESTAMP()
         LIMIT 1'
    );
    $statement->execute(['token_hash' => hash('sha256', $token)]);
    $row = $statement->fetch();
    if ($row) {
        $user = $row;
    }
    return $user;
}

function hlebny_require_user(): array
{
    $user = hlebny_current_user();
    if (!$user) {
        hlebny_error(401, 'Сначала войдите в аккаунт.');
    }
    return $user;
}

function hlebny_require_admin(): array
{
    $user = hlebny_require_user();
    if ($user['role'] !== 'admin') {
        hlebny_error(403, 'Доступ доступен только администратору.');
    }
    return $user;
}

function hlebny_issue_session(array $user): array
{
    $pdo = hlebny_pdo();
    $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $expires = (new DateTimeImmutable('+30 days', new DateTimeZone('UTC')))->format('Y-m-d H:i:s');
    $statement = $pdo->prepare(
        'INSERT INTO bakery_sessions (token_hash, user_id, expires_at) VALUES (:token_hash, :user_id, :expires_at)'
    );
    $statement->execute([
        'token_hash' => hash('sha256', $token),
        'user_id' => (int) $user['id'],
        'expires_at' => $expires,
    ]);
    setcookie('hlebny_session', $token, [
        'expires' => time() + 30 * 24 * 60 * 60,
        'path' => '/',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
            (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    return hlebny_user($user);
}

function hlebny_clear_session(): void
{
    $token = $_COOKIE['hlebny_session'] ?? '';
    if (is_string($token) && $token !== '') {
        $statement = hlebny_pdo()->prepare('DELETE FROM bakery_sessions WHERE token_hash = :token_hash');
        $statement->execute(['token_hash' => hash('sha256', $token)]);
    }
    setcookie('hlebny_session', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
            (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function hlebny_admin_user(): array
{
    $pdo = hlebny_pdo();
    $statement = $pdo->prepare('SELECT * FROM bakery_users WHERE login = :login LIMIT 1');
    $statement->execute(['login' => 'admin']);
    $user = $statement->fetch();

    if (!$user) {
        $insert = $pdo->prepare(
            'INSERT INTO bakery_users (email, login, password_hash, display_name, role)
             VALUES (:email, :login, :password_hash, :display_name, :role)'
        );
        $insert->execute([
            'email' => 'admin@hlebny-omsk.ru',
            'login' => 'admin',
            'password_hash' => password_hash((string) hlebny_config()['ADMIN_PASSWORD'], PASSWORD_DEFAULT),
            'display_name' => 'Администратор пекарни',
            'role' => 'admin',
        ]);
        $statement->execute(['login' => 'admin']);
        $user = $statement->fetch();
    }
    if (!$user || $user['role'] !== 'admin') {
        hlebny_error(500, 'Не удалось открыть учётную запись администратора.');
    }
    return $user;
}

function hlebny_auth_route(string $method, string $path): bool
{
    $pdo = hlebny_pdo();

    if ($method === 'GET' && $path === '/hlebny/auth/me') {
        $user = hlebny_current_user();
        hlebny_json(200, ['user' => $user ? hlebny_user($user) : null]);
    }

    if ($method === 'POST' && $path === '/hlebny/auth/register') {
        $body = hlebny_request_body();
        $email = strtolower(hlebny_required_string($body, 'email', 3, 254));
        $login = strtolower(hlebny_required_string($body, 'login', 3, 80));
        $password = hlebny_required_string($body, 'password', 8, 200);
        $displayName = hlebny_required_string($body, 'displayName', 2, 160);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            hlebny_error(400, 'Укажите корректный email.');
        }
        if (in_array($login, ['admin', 'demo-admin', 'demo-client'], true) ||
            in_array($email, ['admin@hlebny-omsk.ru', 'demo-admin@hlebny-omsk.ru', 'demo-client@hlebny-omsk.ru'], true)) {
            hlebny_error(409, 'Этот логин зарезервирован.');
        }
        $phone = hlebny_optional_string($body['phone'] ?? null, 40);
        $check = $pdo->prepare('SELECT id FROM bakery_users WHERE email = :email OR login = :login LIMIT 1');
        $check->execute(['email' => $email, 'login' => $login]);
        if ($check->fetch()) {
            hlebny_error(409, 'Такой email или логин уже используется.');
        }
        try {
            $insert = $pdo->prepare(
                'INSERT INTO bakery_users (email, login, password_hash, display_name, role, phone)
                 VALUES (:email, :login, :password_hash, :display_name, :role, :phone)'
            );
            $insert->execute([
                'email' => $email,
                'login' => $login,
                'password_hash' => password_hash($password, PASSWORD_DEFAULT),
                'display_name' => $displayName,
                'role' => 'customer',
                'phone' => $phone,
            ]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') {
                hlebny_error(409, 'Такой email или логин уже используется.');
            }
            throw $error;
        }
        $statement = $pdo->prepare('SELECT * FROM bakery_users WHERE id = :id');
        $statement->execute(['id' => (int) $pdo->lastInsertId()]);
        $user = $statement->fetch();
        hlebny_json(201, ['user' => hlebny_issue_session($user)]);
    }

    if ($method === 'POST' && $path === '/hlebny/auth/login') {
        $body = hlebny_request_body();
        $identity = strtolower(hlebny_required_string($body, 'login', 1, 254));
        $password = hlebny_required_string($body, 'password', 1, 200);
        $config = hlebny_config();
        if ($identity === 'admin' && $config['ADMIN_PASSWORD'] !== '' &&
            hash_equals((string) $config['ADMIN_PASSWORD'], $password)) {
            $user = hlebny_admin_user();
            hlebny_json(200, ['user' => hlebny_issue_session($user)]);
        }
        $statement = $pdo->prepare(
            'SELECT * FROM bakery_users WHERE login = :login_identity OR email = :email_identity LIMIT 1'
        );
        $statement->execute(['login_identity' => $identity, 'email_identity' => $identity]);
        $user = $statement->fetch();
        if (!$user || !$user['password_hash'] || !password_verify($password, $user['password_hash'])) {
            hlebny_error(401, 'Проверьте email или логин и пароль.');
        }
        hlebny_json(200, ['user' => hlebny_issue_session($user)]);
    }

    if ($method === 'POST' && $path === '/hlebny/auth/demo') {
        $body = hlebny_request_body();
        $role = $body['role'] ?? null;
        if (!in_array($role, ['customer', 'admin'], true)) {
            hlebny_error(400, 'Выберите тип демо-входа.');
        }
        $config = hlebny_config();
        $isProduction = (getenv('APP_ENV') ?: getenv('NODE_ENV')) === 'production';
        if ($isProduction && $config['DEMO_ACCOUNTS_ENABLED'] !== 'true') {
            hlebny_error(403, 'Демо-вход отключён для опубликованной версии.');
        }
        if ($role === 'admin') {
            $password = $body['password'] ?? '';
            if (!is_string($password) || $config['ADMIN_PASSWORD'] === '' ||
                !hash_equals((string) $config['ADMIN_PASSWORD'], $password)) {
                hlebny_error(401, 'Введите пароль администратора из настроек сайта.');
            }
            $user = hlebny_admin_user();
        } else {
            $statement = $pdo->prepare('SELECT * FROM bakery_users WHERE login = :login LIMIT 1');
            $statement->execute(['login' => 'demo-client']);
            $user = $statement->fetch();
            if (!$user) {
                $insert = $pdo->prepare(
                    'INSERT INTO bakery_users (email, login, password_hash, display_name, role)
                     VALUES (:email, :login, NULL, :display_name, :role)'
                );
                $insert->execute([
                    'email' => 'demo-client@hlebny-omsk.ru',
                    'login' => 'demo-client',
                    'display_name' => 'Демо-клиент',
                    'role' => 'customer',
                ]);
                $statement->execute(['login' => 'demo-client']);
                $user = $statement->fetch();
            }
        }
        if (!$user) {
            hlebny_error(500, 'Не удалось открыть демо-аккаунт.');
        }
        hlebny_json(200, ['user' => hlebny_issue_session($user)]);
    }

    if ($method === 'POST' && $path === '/hlebny/auth/logout') {
        hlebny_clear_session();
        hlebny_json(204);
    }

    if ($method === 'PATCH' && $path === '/hlebny/profile') {
        $user = hlebny_require_user();
        $body = hlebny_request_body();
        $allowed = ['displayName', 'phone', 'savedAddress', 'favoriteStoreId'];
        if (!$body || array_diff(array_keys($body), $allowed)) {
            hlebny_error(400, 'Укажите хотя бы одно разрешённое поле профиля.');
        }
        $sets = [];
        $params = ['id' => (int) $user['id']];
        if (array_key_exists('displayName', $body)) {
            $sets[] = 'display_name = :display_name';
            $params['display_name'] = hlebny_required_string($body, 'displayName', 2, 160);
        }
        if (array_key_exists('phone', $body)) {
            $sets[] = 'phone = :phone';
            $params['phone'] = hlebny_optional_string($body['phone'], 40);
        }
        if (array_key_exists('savedAddress', $body)) {
            $sets[] = 'saved_address = :saved_address';
            $params['saved_address'] = hlebny_optional_string($body['savedAddress'], 500);
        }
        if (array_key_exists('favoriteStoreId', $body)) {
            $storeId = hlebny_optional_string($body['favoriteStoreId'], 32);
            if ($storeId !== null && !hlebny_find_store($storeId)) {
                hlebny_error(400, 'Выберите одну из трёх пекарен.');
            }
            $sets[] = 'favorite_store_id = :favorite_store_id';
            $params['favorite_store_id'] = $storeId;
        }
        $statement = $pdo->prepare('UPDATE bakery_users SET ' . implode(', ', $sets) . ' WHERE id = :id');
        $statement->execute($params);
        $statement = $pdo->prepare('SELECT * FROM bakery_users WHERE id = :id');
        $statement->execute(['id' => (int) $user['id']]);
        $updated = $statement->fetch();
        hlebny_json(200, hlebny_user($updated));
    }

    return false;
}
