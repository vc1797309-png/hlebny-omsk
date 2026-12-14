# Хлебный Омск

Русскоязычный MVP сайта сети ремесленных пекарен Омска: каталог, заказ, самовывоз и доставка, бронирование, личный кабинет и административная панель.

## Запуск в рабочей области

Веб-приложение использует общий API-сервер и PostgreSQL проекта:

```sh
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/hlebny-omsk run dev
```

В интерфейсе и базе находятся демонстрационные товары, адреса и телефоны. Перед реальным запуском замените их на подтверждённые данные пекарни.

## SEO и адрес сайта

Для сборки с публичным доменом передайте проверенный HTTPS-адрес:

```sh
VITE_PUBLIC_SITE_URL=https://ваш-домен.example \
PORT=19856 BASE_PATH=/hlebny-omsk/ \
pnpm --filter @workspace/hlebny-omsk run build
```

`VITE_PUBLIC_SITE_URL` задаёт canonical и Open Graph URL, а также включает генерацию `sitemap.xml` и ссылки на карту сайта в `robots.txt`. Пока домен не задан, сборка не подставляет тестовый адрес.

## Безопасность

Не добавляйте секреты в репозиторий. Для Telegram используйте серверные переменные `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID`; для подключения базы данных серверу нужен `DATABASE_URL`. Демо-вход администратора в production выключен, если отдельно не задано `DEMO_ACCOUNTS_ENABLED=true`.

## Docker

Dockerfile рассчитан на корень отдельного GitHub-репозитория сайта, где рядом с фронтендом находятся пакеты `packages/api-server`, `packages/db` и `packages/api-zod`. Образ собирает Vite-фронтенд и API-сервер, а Express раздаёт статические файлы и API на порту `8080`. PostgreSQL должен быть доступен отдельно.

Перед первым запуском создайте таблицы в выбранной базе:

```sh
DATABASE_URL="$DATABASE_URL" pnpm --filter @workspace/db run push
```

Сборка и запуск:

```sh
docker build -t hlebny-omsk --build-arg VITE_PUBLIC_SITE_URL=https://ваш-домен.example .
docker run --rm -p 8080:8080 \
  -e DATABASE_URL="$DATABASE_URL" \
  -e TELEGRAM_BOT_TOKEN="$TELEGRAM_BOT_TOKEN" \
  -e TELEGRAM_CHAT_ID="$TELEGRAM_CHAT_ID" \
  hlebny-omsk
```

Не передавайте реальные секреты в `--build-arg` и не добавляйте их в GitHub; задавайте их только при запуске контейнера. Если публичный домен ещё не назначен, собирайте образ без `VITE_PUBLIC_SITE_URL`.
