# syntax=docker/dockerfile:1

# Imágenes base fijadas por digest: cada build usa exactamente la misma base.
# Para actualizar: docker buildx imagetools inspect <tag> y reemplazar el sha256.

# =====================================================================
# Etapa 1: base PHP de ejecución (extensiones compiladas, sin herramientas
# de compilación). La usan tanto la etapa de dependencias como la final.
# =====================================================================
FROM php:8.2-fpm-alpine3.24@sha256:dea99001700a53a56dd6d2ea88aa92e10dbcc9a1de2e60b42e0c24285682525c AS php-base

# Paquetes de ejecución:
# - nginx + supervisor: servidor web y gestor de procesos
# - imagemagick + ghostscript: conversión PDF -> PNG (StockDisponiblePdfController)
# - libzip, libpq, oniguruma, libpng, libjpeg-turbo, freetype: librerías que
#   necesitan las extensiones PHP en ejecución
# Las cabeceras *-dev solo se instalan para compilar y se eliminan después.
RUN apk upgrade --no-cache \
    && apk add --no-cache \
        nginx \
        supervisor \
        imagemagick \
        ghostscript \
        ghostscript-fonts \
        libzip \
        libpq \
        oniguruma \
        libpng \
        libjpeg-turbo \
        freetype \
    && apk add --no-cache --virtual .build-deps \
        libzip-dev \
        zlib-dev \
        postgresql-dev \
        oniguruma-dev \
        libpng-dev \
        libjpeg-turbo-dev \
        freetype-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" zip pdo_mysql mbstring pdo_pgsql gd \
    && apk del .build-deps \
    && rm -rf /tmp/* /usr/src/php* \
    && { \
        echo "max_execution_time = 120"; \
        echo "max_input_time = 120"; \
        echo "memory_limit = 512M"; \
        echo "post_max_size = 100M"; \
        echo "upload_max_filesize = 100M"; \
    } > /usr/local/etc/php/conf.d/zz-app.ini \
    && mkdir -p /run/nginx /var/log/supervisor

WORKDIR /app

# =====================================================================
# Etapa 2: dependencias PHP (composer solo existe en esta etapa)
# =====================================================================
FROM php-base AS vendor
COPY --from=composer:2@sha256:5b2137f112f939a92788ceb5e55f54859d9dbf467a44037cf7760bdda949f365 /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist \
    && rm -rf /root/.composer/cache

# =====================================================================
# Etapa 3: compilar el frontend (node y node_modules solo existen aquí)
# =====================================================================
FROM node:24-alpine3.25@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vite.config.ts tsconfig.json components.json ./
COPY resources ./resources
COPY public ./public
# NODE_ENV=production: vite.config.ts usa el plugin de Wayfinder "seguro",
# que no necesita PHP (los archivos generados ya están en el repositorio).
RUN NODE_ENV=production npm run build

# =====================================================================
# Etapa 4: armar la aplicación (código + vendor + build) con permisos
# =====================================================================
FROM vendor AS app
COPY . .
COPY --from=assets /app/public/build ./public/build
RUN composer dump-autoload --optimize --no-dev --no-interaction \
    && php artisan package:discover --ansi \
    && php artisan config:cache \
    && php artisan route:cache \
    && php artisan view:cache \
    && php artisan optimize \
    && mkdir -p \
        storage/app/private \
        storage/app/public/clientes/fotos_lugar \
        storage/app/public/productos \
        storage/app/public/empresas \
        storage/app/public/entregas \
        storage/app/public/visitas \
        storage/app/public/proveedores \
        storage/app/public/fotos_lugar \
        storage/app/backups/images \
        storage/logs \
        storage/framework/cache \
        storage/framework/sessions \
        storage/framework/views \
        public/bootstrap/cache \
    # Fuentes del frontend: ya están compiladas en public/build
    && rm -rf resources/js resources/css node_modules \
        package.json package-lock.json vite.config.ts tsconfig.json components.json \
    # Mismos permisos que antes (el volumen de Railway depende de ellos).
    # Se aplican aquí, en la etapa de armado, para no duplicar archivos en
    # una capa extra de la imagen final.
    && chmod -R 777 storage/ public/ bootstrap/cache

# =====================================================================
# Etapa 5: imagen final (sin composer, node, npm ni git)
# =====================================================================
FROM php-base

COPY --from=app /app /app
COPY nginx.conf /etc/nginx/http.d/default.conf
COPY supervisord.conf /etc/supervisord.conf

EXPOSE 8080

CMD ["/usr/bin/supervisord", "-c", "/etc/supervisord.conf"]
