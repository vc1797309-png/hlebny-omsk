# Хлебный Омск

Русскоязычный MVP сети ремесленных пекарен Омска: каталог, самовывоз и доставка, бронирование, аккаунты, административная панель и уведомления о заказах.

## Архитектура

- Frontend: React, Vite, Tailwind CSS.
- Backend: чистый PHP 8.1+; JSON API расположен в `api/`.
- Database: MySQL/MariaDB через PDO и подготовленные выражения.
- Фотографии хлеба и товаров хранятся в локальных WebP-файлах `public/images/products/`; предпросмотр не требует доступности внешнего image CDN.
- Корзина и временный чек остаются в `localStorage` / `sessionStorage`.
- Существующая Replit PostgreSQL-база не экспортируется в MySQL этим пакетом и остаётся нетронутой; SQL-дамп создаёт отдельную MySQL-схему с демонстрационными товарами.

## Локальный запуск в Replit

Установите зависимости и запустите PHP API с локальной MariaDB:

```sh
pnpm install
bash scripts/dev-php.sh
```

В отдельном терминале запустите сайт:

```sh
pnpm run dev
```

Локальный сценарий создаёт базу только в игнорируемом `.cache/hlebny-local/`, импортирует `database/schema.sql` и использует случайные пароли, которые не попадают в Git.

Если сайт открыт как часть общей рабочей области Replit, API запускается командой `bash artifacts/hlebny-omsk/scripts/dev-php.sh`, а интерфейс — `pnpm --filter @workspace/hlebny-omsk run dev`.

## Развёртывание на Beget или другом PHP-хостинге

1. Создайте базу MySQL и пользователя в панели хостинга.
2. Импортируйте `database/schema.sql` через phpMyAdmin.
3. Скопируйте `api/config.example.php` в `api/config.php` и заполните реквизиты либо задайте переменные окружения.
4. Соберите сайт командой `npm run build` или `pnpm run build` из корня репозитория. В общей рабочей области используйте `pnpm --filter @workspace/hlebny-omsk run build`.
5. Загрузите **содержимое** `dist/` в корневую папку сайта. В сборке уже будут `api/`, `database/`, `uploads/` и `.htaccess`.
6. Убедитесь, что хостинг использует PHP 8.1+ с расширениями `pdo_mysql`, `fileinfo` и `mbstring`; папка `uploads/` должна быть доступна PHP для записи.

Обязательные настройки: `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, `ADMIN_PASSWORD`. Необязательные: `TG_BOT_TOKEN`, `TG_CHAT_ID`, `DEMO_ACCOUNTS_ENABLED`, `CORS_ORIGIN`. Не публикуйте реальные значения в GitHub.

### Первичная настройка и проверка на Beget

1. В панели Beget назначьте этому сайту PHP 8.1 или новее. Текущая версия видна в настройках сайта; PHP 5.x не поддерживает код API.
2. Создайте MySQL-базу и пользователя, затем выберите эту базу в phpMyAdmin и импортируйте `database/schema.sql`.
3. В файловом менеджере скопируйте `api/config.example.php` как `api/config.php`. Укажите точные имя базы, пользователя, пароль и хост из панели Beget.
4. Проверьте `https://ваш-домен/api/hlebny/health`. Успешный ответ — JSON `{"status":"ok"}`. Ответ 404 означает, что нужно проверить наличие `api/` и актуального корневого `.htaccess`; ответ 500 требует проверки версии PHP и журнала ошибок хостинга.
5. Выпустите бесплатный Let's Encrypt сертификат для домена в разделе SSL панели Beget. Включайте перенаправление на HTTPS только после успешного выпуска сертификата.

Для входа в локальную админ-панель задайте `ADMIN_PASSWORD` в Secrets перед запуском API. Если переменная не задана, dev-скрипт создаст случайный пароль в игнорируемом `.cache/hlebny-local/dev-secrets`; в PHP-конфиг и `dist/` он не копируется.

Администратор загружает фото через `POST ./api/hlebny/admin/uploads` (`multipart/form-data`, поле `image`). Разрешены JPEG, PNG и WebP размером до 5 МБ; сервер проверяет MIME, генерирует случайное имя и отдаёт изображение через `./api/uploads/<имя>`.

Вход администратора доступен по логину `admin` и значению `ADMIN_PASSWORD`; кнопка «Демо-администратор» также требует этот пароль. Демо-вход клиента можно включить отдельно через `DEMO_ACCOUNTS_ENABLED=true`.

## Telegram

Если заданы `TG_BOT_TOKEN` и `TG_CHAT_ID`, API отправляет заказ боту. Без этих переменных заказ всё равно сохраняется, а экран подтверждения показывает текст и ссылки для ручной отправки через Telegram или WhatsApp.

## Сборка, SEO и Docker

```sh
VITE_PUBLIC_SITE_URL=https://ваш-домен.example pnpm --filter @workspace/hlebny-omsk run build
```

Сборка создаёт `dist/` для публикации из корня домена или подпапки. При заданном HTTPS-адресе скрипт также создаёт `sitemap.xml` и `robots.txt`.

Dockerfile запускает Apache + PHP на порту `8080`; MySQL остаётся отдельной службой. В отдельном GitHub-репозитории соберите образ из его корня:

```sh
docker build -t hlebny-omsk .
```

В общей рабочей области используйте корень monorepo как контекст: `docker build -f artifacts/hlebny-omsk/Dockerfile -t hlebny-omsk .`. Перед первым запуском импортируйте `database/schema.sql` и передайте контейнеру значения `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` и `ADMIN_PASSWORD`.
