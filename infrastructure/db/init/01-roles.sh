#!/usr/bin/env bash
# Se ejecuta UNA sola vez, cuando el volumen de PostgreSQL está vacío (docker-entrypoint-initdb.d).
# Crea dos usuarios con privilegios mínimos:
#   saludplena_migrator: dueño de la base; aplica migraciones (DDL). Lo usa solo el job `migration`.
#   saludplena_app:      solo DML sobre las tablas que cree el migrador. Lo usa el backend en ejecución.
# Sin bit de ejecución, el entrypoint de PostgreSQL lo carga con `source`: se usan sus mismas opciones (sin -u).
set -eo pipefail

migrator_password="$(cat /run/secrets/db_migrator_password)"
app_password="$(cat /run/secrets/db_app_password)"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v migrator_password="$migrator_password" -v app_password="$app_password" <<-'SQL'
	CREATE ROLE saludplena_migrator LOGIN PASSWORD :'migrator_password';
	CREATE ROLE saludplena_app LOGIN PASSWORD :'app_password';
	CREATE DATABASE saludplena OWNER saludplena_migrator ENCODING 'UTF8' LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8' TEMPLATE template0;
	REVOKE ALL ON DATABASE saludplena FROM PUBLIC;
	GRANT CONNECT ON DATABASE saludplena TO saludplena_app;
SQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname saludplena <<-'SQL'
	-- El esquema public pertenece al dueño de la base (pg_database_owner): solo el migrador crea objetos.
	REVOKE ALL ON SCHEMA public FROM PUBLIC;
	GRANT USAGE ON SCHEMA public TO saludplena_app;
	-- Todo lo que cree el migrador en el futuro queda accesible al runtime solo para DML.
	ALTER DEFAULT PRIVILEGES FOR ROLE saludplena_migrator IN SCHEMA public
	  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO saludplena_app;
	ALTER DEFAULT PRIVILEGES FOR ROLE saludplena_migrator IN SCHEMA public
	  GRANT USAGE, SELECT ON SEQUENCES TO saludplena_app;
	ALTER DEFAULT PRIVILEGES FOR ROLE saludplena_migrator IN SCHEMA public
	  GRANT EXECUTE ON FUNCTIONS TO saludplena_app;
SQL

echo "Usuarios saludplena_migrator y saludplena_app creados."
