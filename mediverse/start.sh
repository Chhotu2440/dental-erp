#!/usr/bin/env sh
set -e

mkdir -p /run/mysqld
chown -R mysql:mysql /run/mysqld /var/lib/mysql

mariadbd --user=mysql --bind-address=127.0.0.1 --port=3306 &
DB_PID=$!

i=0
until mariadb-admin ping --host=127.0.0.1 --silent >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 30 ]; then
    echo "MariaDB failed to start within 30s" >&2
    exit 1
  fi
  sleep 1
done

exec node src/index.js
