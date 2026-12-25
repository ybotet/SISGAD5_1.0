#!/bin/bash
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE DATABASE bd_sisgad5_users;
    CREATE DATABASE bd_sisgad5_mp;
    CREATE DATABASE bd_sisgad5_materiales;
    CREATE DATABASE bd_sisgad5_predictions;
EOSQL
echo "All databases created."