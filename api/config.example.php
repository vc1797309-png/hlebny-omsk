<?php
declare(strict_types=1);

/*
 * Copy to config.php on the hosting account and fill in the database details.
 * Keep config.php out of Git. Environment variables override values from this
 * file, which lets Replit and other hosts inject credentials safely.
 */
return [
    'DB_HOST' => 'localhost',
    'DB_NAME' => 'hlebny_omsk',
    'DB_USER' => 'replace_with_database_user',
    'DB_PASS' => 'replace_with_database_password',
    'ADMIN_PASSWORD' => 'replace_with_a_long_unique_password',
    'TG_BOT_TOKEN' => '',
    'TG_CHAT_ID' => '',
    'DEMO_ACCOUNTS_ENABLED' => 'false',
    'CORS_ORIGIN' => '',
];
