FROM node:22-bookworm-slim AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    mariadb-server \
    mariadb-client \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY --from=client-build /app/client/dist /app/client/dist
COPY db/mediverse_backup.sql.gz /app/db/mediverse_backup.sql.gz
COPY start.sh /app/start.sh
RUN sed -i 's/\r$//' /app/start.sh && chmod +x /app/start.sh

# Initialize MariaDB and pre-load the full Mediverse database at build time
RUN mkdir -p /run/mysqld && chown -R mysql:mysql /run/mysqld /var/lib/mysql \
    && mariadb-install-db --user=mysql --datadir=/var/lib/mysql >/dev/null \
    && mariadbd --user=mysql --bind-address=127.0.0.1 --port=3306 & \
    PID=$!; \
    for i in $(seq 1 30); do mariadb-admin ping --silent && break; sleep 1; done; \
    mariadb -u root -e "CREATE DATABASE IF NOT EXISTS mediverse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; ALTER USER 'root'@'localhost' IDENTIFIED VIA mysql_native_password USING ''; CREATE USER IF NOT EXISTS 'root'@'127.0.0.1' IDENTIFIED VIA mysql_native_password USING ''; GRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' WITH GRANT OPTION; FLUSH PRIVILEGES;" \
    && gunzip -c /app/db/mediverse_backup.sql.gz | mariadb -u root mediverse \
    && mariadb-admin -u root shutdown \
    && wait $PID \
    && rm -f /app/db/mediverse_backup.sql.gz

ENV NODE_ENV=production
ENV PORT=4000
ENV DB_HOST=127.0.0.1
ENV DB_PORT=3306
ENV DB_USER=root
ENV DB_NAME=mediverse

EXPOSE 4000
CMD ["/app/start.sh"]
