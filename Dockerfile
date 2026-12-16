FROM php:8.3-apache

RUN apt-get update && apt-get install -y \
    libsqlite3-dev \
    libcurl4-openssl-dev \
    zlib1g-dev \
    && docker-php-ext-install pdo_sqlite curl \
    && a2enmod rewrite \
    && sed -i 's/AllowOverride None/AllowOverride All/g' /etc/apache2/apache2.conf \
    && printf "memory_limit = 256M\nmax_execution_time = 120\nupload_max_filesize = 32M\npost_max_size = 32M\n" > /usr/local/etc/php/conf.d/erp.ini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /var/www/html
COPY erp/ /var/www/html/

RUN mkdir -p /var/www/html/storage \
    && php -r "require '/var/www/html/lib/db.php'; get_db();" \
    && chown -R www-data:www-data /var/www/html/storage

# Render sets $PORT dynamically at runtime (default 10000)
CMD ["sh", "-c", "sed -i \"s/:80>/:${PORT:-10000}>/g\" /etc/apache2/sites-available/000-default.conf && sed -i \"s/Listen 80$/Listen ${PORT:-10000}/g\" /etc/apache2/ports.conf && apache2-foreground"]
