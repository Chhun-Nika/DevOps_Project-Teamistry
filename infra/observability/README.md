# Observability

## Local stack

The local Compose `observability` profile runs Loki, Prometheus, Blackbox Exporter, Grafana, and Grafana Alloy. Alloy reads Docker logs and forwards structured application logs to Loki. Prometheus asks Blackbox Exporter to probe each backend's `/health` endpoint every 15 seconds and retains those results for seven days. The **Teamistry Backend Health** dashboard shows backend health state and probe latency. Anonymous access and self-sign-up are disabled; sign in with the Grafana administrator account for this local instance.

Start the stack from the repository root:

```sh
docker compose --file infra/compose/compose.local.yaml --env-file infra/compose/.env --profile observability up -d --remove-orphans
```

Open `http://localhost:3004/d/teamistry-services/teamistry-services`.

To verify down detection locally, leave the observability profile running and stop one backend, for example:

```sh
docker compose --file infra/compose/compose.local.yaml --env-file infra/compose/.env stop task-service
```

Within about 15 seconds, the **Teamistry Backend Health** dashboard at `http://localhost:3004/d/teamistry-backend-health/teamistry-backend-health` should show `task-service` as `DOWN`. Start it again with:

```sh
docker compose --file infra/compose/compose.local.yaml --env-file infra/compose/.env start task-service
```

The panel should return to `UP` after the next successful probe. This test changes only the local Compose stack; it does not operate on the OCI VM.

## Production overlay

Production observability is an optional Compose overlay on the existing OCI VM. It keeps Grafana, Loki, Prometheus, and Blackbox Exporter off host-published ports, exposes Grafana through Caddy at `https://<API_DOMAIN>/grafana/`, and protects it with Caddy Basic Auth plus Grafana login. Loki and Prometheus use named volumes with seven-day retention; Prometheus is capped at 512 MB of stored samples. Prometheus asks Blackbox Exporter to probe the three backend `/health` endpoints every 15 seconds. The **Teamistry Backend Health** dashboard shows `UP`/`DOWN` and probe latency; a stopped backend becomes `DOWN` within one or two probe intervals. Prometheus and Blackbox Exporter have 256 MB and 64 MB memory limits. Alloy collects application logs from User & Team, Task, and Notification; Caddy access logs are excluded because OAuth callback URLs can contain sensitive query parameters. Alloy talks to Docker through an internal socket proxy that allows container, event, and network reads while blocking POST operations.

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

To open the health dashboard, use `https://<API_DOMAIN>/grafana/d/teamistry-backend-health/teamistry-backend-health`. Prometheus probes services over the private Compose `api` network; no metrics or probe port is published to the internet. A Prometheus instance on this VM cannot report that the VM itself is unreachable; that requires an external monitor.

No Grafana, Loki, Prometheus, Blackbox Exporter, or Alloy port is opened in OCI ingress. The existing HTTPS ingress to Caddy is used; no new DNS record or Terraform apply is required.

## Correlation IDs

Every HTTP request gets an `X-Correlation-ID` response header. Send one from the client to trace a request across services:

```powershell
$id = [guid]::NewGuid().ToString()
curl.exe -H "X-Correlation-ID: $id" -H "x-user-id: <user-id>" -H "Content-Type: application/json" -d '{"title":"Invalid assignee","assigneeId":"<inactive-user-id>"}' http://localhost:8080/api/tasks/teams/<team-id>/tasks
```

In Grafana Explore, query `{compose_service=~"user-team-service|task-service|notification-service"} | correlationId="$id"`. The correlation ID is stored as structured metadata to avoid creating a high-cardinality Loki stream label.
