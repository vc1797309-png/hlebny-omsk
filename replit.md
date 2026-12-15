# «Хлебный Омск» — правила проекта

- Backend: чистый PHP 8.1+ без тяжёлого фреймворка.
- База данных: MySQL или MariaDB через PDO и подготовленные выражения `prepare` / `execute`.
- Не добавлять Node.js/Express/Next.js API, Python/FastAPI/Flask, PostgreSQL или SQLite для серверной логики и хранения данных.
- Node.js разрешён только для React/Vite и сборки фронтенда.
- Настройки `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, `ADMIN_PASSWORD`, `TG_BOT_TOKEN` и `TG_CHAT_ID` читать из переменных окружения или `api/config.php`.
- `api/config.php` содержит локальные секреты и никогда не коммитится; `api/config.example.php` хранится в репозитории без реальных паролей.
- PHP API размещать в `api/`, SQL-структуру — в `database/schema.sql`, пользовательские загрузки — в `uploads/` с проверкой типа и случайным именем.
- Сборка `npm run build` должна помещать фронтенд, `api/`, `database/` и `uploads/` в `dist/` для загрузки в `public_html`.
