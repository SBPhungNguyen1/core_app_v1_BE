# Keycloak auth

API protected routes use `AuthGuard` to validate Bearer access tokens issued by Keycloak.

## Flow

1. Read the Bearer token from the `Authorization` header.
2. Read `kid` from the JWT header.
3. Load the Keycloak JWKS from `KEYCLOAK_JWKS_URI`, or from the OpenID discovery document at `KEYCLOAK_ISSUER/.well-known/openid-configuration`.
4. Convert the matching JWK to a PEM public key and verify the token with RS256 and the configured issuer.
5. Optionally check `KEYCLOAK_AUDIENCE` and `KEYCLOAK_CLIENT_ID`.
6. Map the configured token claim to a local `users` record and assign it to `request.user`.

## Environment

```env
KEYCLOAK_ISSUER=http://keycloak:8080/realms/uhs
KEYCLOAK_JWKS_URI=
KEYCLOAK_AUDIENCE=
KEYCLOAK_CLIENT_ID=
KEYCLOAK_USER_CLAIM=preferred_username
KEYCLOAK_USER_LOOKUP_FIELD=username
KEYCLOAK_JWKS_CACHE_TTL_SECONDS=300
```

`KEYCLOAK_USER_LOOKUP_FIELD` supports `username`, `email`, and `id`. The default maps `preferred_username` to `users.username`.
