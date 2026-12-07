# Observability

Compose provides Loki, Grafana, and Promtail under the `observability` profile. Start them with `docker compose --file infra/compose/compose.local.yaml --env-file infra/compose/.env --profile observability up -d`. The three services and Caddy emit JSON logs to stdout; Promtail reads Docker logs and sends them to Loki. Grafana automatically provisions the **Teamistry Services** dashboard with request rate, average latency, 5xx errors, and availability panels. Open `http://localhost:3004/d/teamistry-services/teamistry-services`.

Every HTTP request gets an `X-Correlation-ID` response header. Send one from the client to trace a request across services:

```powershell
$id = [guid]::NewGuid().ToString()
curl.exe -H "X-Correlation-ID: $id" -H "x-user-id: <user-id>" -H "Content-Type: application/json" -d '{"title":"Invalid assignee","assigneeId":"<inactive-user-id>"}' http://localhost:8080/api/tasks/teams/<team-id>/tasks
```

In Grafana Explore, query `{correlationId="$id"}`. This shows the gateway, Task, and User & Team request records when those services participate in the request.
