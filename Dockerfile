# Build the React/Vite site from the workspace root, then serve it with Apache/PHP.
FROM node:24-bookworm-slim AS frontend-build
WORKDIR /workspace
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
ARG VITE_PUBLIC_SITE_URL=
ENV VITE_PUBLIC_SITE_URL=${VITE_PUBLIC_SITE_URL}
RUN if [ -f artifacts/hlebny-omsk/package.json ]; then \
      pnpm --filter @workspace/hlebny-omsk run build; \
    else \
      pnpm run build; \
    fi \
  && mkdir -p /package \
  && if [ -d artifacts/hlebny-omsk/dist ]; then \
       cp -a artifacts/hlebny-omsk/dist/. /package/; \
     else \
       cp -a dist/. /package/; \
     fi

FROM php:8.2-apache
RUN apt-get update \
  && apt-get install -y --no-install-recommends libonig-dev \
  && docker-php-ext-install pdo_mysql mbstring \
  && rm -rf /var/lib/apt/lists/* \
  && a2enmod rewrite \
  && sed -ri 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
  && sed -ri 's/<VirtualHost \*:80>/<VirtualHost *:8080>/' /etc/apache2/sites-available/000-default.conf

COPY --from=frontend-build /package/ /var/www/html/
RUN chown -R www-data:www-data /var/www/html/uploads \
  && find /var/www/html/uploads -type d -exec chmod 755 {} \;

ENV PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["php", "-r", "$r=@file_get_contents('http://127.0.0.1:8080/api/hlebny/health'); exit($r===false?1:0);"]
CMD ["apache2-foreground"]
