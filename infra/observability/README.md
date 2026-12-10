# Observability

## Local stack

The local Compose `observability` profile runs Loki, Grafana, and Grafana Alloy. Alloy reads Docker logs and forwards structured application logs to Loki. Grafana provisions the **Teamistry Services** dashboard with request rate, average latency, 5xx errors, and availability panels. Anonymous access and self-sign-up are disabled; sign in with the Grafana administrator account for this local instance.

Start the stack from the repository root:

```sh
docker compose --file infra/compose/compose.local.yaml --env-file infra/compose/.env --profile observability up -d --remove-orphans
```

Open `http://localhost:3004/d/teamistry-services/teamistry-services`.

## Production overlay

Production observability is an optional Compose overlay on the existing OCI VM. It keeps Grafana and Loki off host-published ports, exposes Grafana through Caddy at `https://<API_DOMAIN>/grafana/`, and protects it with Caddy Basic Auth plus Grafana login. Loki stores logs on its named volume and enforces a seven-day retention period. Alloy collects logs only from User & Team, Task, and Notification; Caddy access logs are excluded because OAuth callback URLs can contain sensitive query parameters. Alloy talks to Docker through an internal socket proxy that allows container/event reads and blocks POST operations.

Before deploying the overlay, add these values to the VM's ignored `infra/compose/.env.prod` file:

- `GRAFANA_ADMIN_USER`
- `GRAFANA_ADMIN_PASSWORD` (use a unique random value)
- `GRAFANA_BASIC_AUTH_USER`
- `GRAFANA_BASIC_AUTH_PASSWORD_HASH` (generate with `caddy hash-password`; put the resulting hash in single quotes in `.env.prod` so its `$` characters remain literal)

After merging this branch, deploy the optional services from `/opt/teamistry` with:

```sh
docker compose \
  --file infra/compose/compose.prod.yaml \
  --file infra/compose/compose.observability.yaml \
  --env-file infra/compose/.env.prod \
  --profile observability \
  up -d
```

No Grafana, Loki, or Alloy port is opened in OCI ingress. The existing HTTPS ingress to Caddy is used; no new DNS record or Terraform apply is required.

## Correlation IDs

Every HTTP request gets an `X-Correlation-ID` response header. Send one from the client to trace a request across services:

```powershell
$id = [guid]::NewGuid().ToString()
curl.exe -H "X-Correlation-ID: $id" -H "x-user-id: <user-id>" -H "Content-Type: application/json" -d '{"title":"Invalid assignee","assigneeId":"<inactive-user-id>"}' http://localhost:8080/api/tasks/teams/<team-id>/tasks
```

In Grafana Explore, query `{compose_service=~"user-team-service|task-service|notification-service"} | correlationId="$id"`. The correlation ID is stored as structured metadata to avoid creating a high-cardinality Loki stream label.
