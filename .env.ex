# Application
# Environment: development, production
NODE_ENV=development
HOST=localhost
PORT=3000
FALLBACK_LANGUAGE=vi
TZ=Asia/Ho_Chi_Minh
REQUEST_BODY_LIMIT=50mb

# Database
DB_HOST=postgresql
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=B4INQgO0bU
DB_DATABASE=uhs_core_app_v1

# Keycloak
KEYCLOAK_ISSUER=http://keycloak:8080/realms/uhs
KEYCLOAK_JWKS_URI=
KEYCLOAK_AUDIENCE=
KEYCLOAK_CLIENT_ID=
KEYCLOAK_USER_CLAIM=preferred_username
KEYCLOAK_USER_LOOKUP_FIELD=username
KEYCLOAK_JWKS_CACHE_TTL_SECONDS=300

# Redis
REDIS_HOST = redis
REDIS_PORT = 6379
REDIS_PASSWORD = 
REDIS_PREFIX = uhs_core_app_v1
