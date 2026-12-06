# syntax=docker/dockerfile:1
# check=skip=SecretsUsedInArgOrEnv
# (Las VITE_* no son secretos: Vite las incrusta en el JavaScript público. Ver etapa 3.)

# Imágenes base fijadas por digest: cada build usa exactamente la misma base.
# Para actualizar: docker buildx imagetools inspect <tag> y reemplazar el sha256
# (Dependabot lo hace automáticamente).

# =====================================================================
# Etapa 1: base PHP de ejecución (extensiones compiladas, sin herramientas
# de compilación). La usan la etapa de dependencias y la imagen final.
# =====================================================================
FROM php:8.2-fpm-alpine3.24@sha256:dea99001700a53a56dd6d2ea88aa92e10dbcc9a1de2e60b42e0c24285682525c AS php-base

# Paquetes de ejecución:
# - nginx: servidor web
# - tini: PID 1 liviano que reenvía señales y limpia procesos huérfanos
#   (reemplaza a supervisor, que necesitaba Python)
# - libzip, libpq, oniguruma, libpng, libjpeg-turbo, freetype: librerías que
#   necesitan las extensiones PHP en ejecución
# Sin ImageMagick/Ghostscript: la conversión PDF -> imagen la hace el servicio
# Python externo (PDF_IMAGE_SERVICE_*) y, si no responde, se entrega el PDF.
# Las cabeceras *-dev solo se instalan para compilar y se eliminan después.
# tar solo lo usa docker-php-source al compilar: se quita al final (arrastra CVE).
RUN apk upgrade --no-cache \
    && apk add --no-cache \
        nginx \
        tini \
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
    && apk del --no-cache tar \
    && rm -rf /tmp/* /usr/src/php* \
    && { \
        echo "max_execution_time = 120"; \
        echo "max_input_time = 120"; \
        echo "memory_limit = 512M"; \
        echo "post_max_size = 100M"; \
        echo "upload_max_filesize = 100M"; \
    } > /usr/local/etc/php/conf.d/zz-app.ini

WORKDIR /app

# =====================================================================
# Etapa 2: código + dependencias PHP (composer solo existe en esta etapa)
# Se instala sobre la misma base PHP de producción, así composer respeta
# la versión de PHP y las extensiones reales.
# =====================================================================
FROM php-base AS vendor
COPY --from=composer:2@sha256:5b2137f112f939a92788ceb5e55f54859d9dbf467a44037cf7760bdda949f365 /usr/bin/composer /usr/bin/composer

COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-scripts --no-autoloader \
        --no-interaction --no-progress \
    && rm -rf /root/.composer/cache

COPY . .
RUN composer dump-autoload --no-dev --optimize --no-scripts --no-interaction

# Separa el código en tres partes para copiarlas a la imagen final sin capas duplicadas:
#   /app          -> código (dueño root, solo lectura para php-fpm)
#   /out/writable -> storage y cachés (se copian con dueño www-data)
#   /out/seed     -> imágenes del repo (storage/app/public), que el arranque copia
#                    al volumen en cada deploy sin pisar las existentes
# Además se quitan las fuentes del frontend: ya están compiladas en public/build.
RUN mkdir -p /out/seed /out/writable/bootstrap /out/writable/public/bootstrap \
    && mkdir -p storage/app/public public/bootstrap/cache bootstrap/cache \
    && cp -a storage/app/public /out/seed/public \
    && find storage/app/public -mindepth 1 -delete \
    && chmod -R u=rwX,g=rwX,o= storage bootstrap/cache public/bootstrap/cache \
    && mv storage /out/writable/storage \
    && mv bootstrap/cache /out/writable/bootstrap/cache \
    && mv public/bootstrap/cache /out/writable/public/bootstrap/cache \
    && rm -rf resources/js resources/css docker \
        package.json package-lock.json vite.config.ts tsconfig.json components.json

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

# Variables VITE_*: Vite las incrusta en el JavaScript al compilar, así que deben
# existir en el build (el .env no entra en la imagen). Railway pasa automáticamente
# las variables del servicio a los ARG declarados; en local las pasa
# docker-compose.local.yml (build.args). Son públicas por diseño (quedan en el JS).
ARG VITE_APP_NAME
ARG VITE_GOOGLE_MAPS_API_KEY
ARG VITE_WEBSOCKET_URL
ARG VITE_API_URL
ARG VITE_LOGO_SVG
ARG VITE_LOGO_PNG
ARG VITE_LOGO_ALT

# NODE_ENV=production: vite.config.ts usa el plugin de Wayfinder "seguro",
# que no necesita PHP (los archivos generados ya están en el repositorio).
ENV NODE_ENV=production
RUN npm run build

# =====================================================================
# Etapa 4: imagen final (PHP-FPM + nginx, arrancados por docker/entrypoint.sh)
# Sin composer, node, npm, git, supervisor ni Python.
# =====================================================================
FROM php-base

COPY --from=vendor /app /app
COPY --from=vendor --chown=www-data:www-data /out/writable /app
COPY --from=vendor /out/seed /opt/storage-seed
COPY --from=assets /app/public/build /app/public/build
COPY --chmod=0755 docker/entrypoint.sh /usr/local/bin/entrypoint.sh

# public/storage -> storage/app/public (enlace en la imagen; el volumen se monta en el destino).
# optimize: cachés de rutas, eventos y vistas (la de configuración se rehace al arrancar).
RUN if [ -L public/storage ]; then rm -f public/storage; elif [ -e public/storage ]; then echo "public/storage existe y no es un enlace" >&2; exit 1; fi \
    && ln -s /app/storage/app/public public/storage \
    && php artisan package:discover --ansi \
    && php artisan optimize \
    && mkdir -p /run/nginx

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1

EXPOSE 8080

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/usr/local/bin/entrypoint.sh"]
