# Notification Service

This service stores in-app notifications and recipient read state. The public inbox, unread count, and read endpoints use the shared `JWT_SECRET` to validate access tokens. The internal event endpoint requires `X-Service-Token` with the configured `INTERNAL_SERVICE_TOKEN`.

Implementation setup, event handling, environment variables, tests, and operating instructions will be added after the service workspace is configured.

## Local container verification

Build from the monorepo root so npm workspace files are available:

```bash
docker build \
  --file services/notification-service/Dockerfile \
  --tag teamisty/notification-service:local \
  .
```

Run and verify the container:

```bash
docker run --rm --publish 3003:3003 teamisty/notification-service:local
curl http://localhost:3003/health
```
