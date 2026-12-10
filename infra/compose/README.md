# Docker Compose

`compose.local.yaml` starts the Teamisty local development stack:

- React/Vite frontend
- User & Team, Task, and Notification Services
- One PostgreSQL database per backend service
- RabbitMQ with its management interface
- Caddy API gateway on port 8080

## Start the stack

From the monorepo root:

```bash
cp infra/compose/.env.example infra/compose/.env
docker compose \
  --file infra/compose/compose.local.yaml \
  --env-file infra/compose/.env \
  up --build
```

## Local endpoints

| Component | URL |
| --- | --- |
| Frontend | `http://localhost:5173` |
| User & Team health | `http://localhost:3001/health` |
| Task health | `http://localhost:3002/health` |
| Notification health | `http://localhost:3003/health` |
| Public API gateway | `http://localhost:8080` |
| RabbitMQ management | `http://localhost:15672` |
| Swagger UI (optional) | `http://localhost:8081` |

The gateway is the public local entry point on port 8080. Backend ports remain exposed temporarily for local development and health verification; internal service routes are not routed through the gateway.

For gateway access with an existing Compose `.env`, set `VITE_API_BASE_URL=http://localhost:8080/api`, `VITE_TASK_API_BASE_URL=http://localhost:8080/api`, and `AUTH_REFRESH_COOKIE_PATH=/api/auth`. For direct service access, the board defaults to Task Service at `http://localhost:3002` when `VITE_TASK_API_BASE_URL` is unset.

## Apply the board migration

Run this from the monorepo root before starting the updated stack. The migration adds In review to existing default boards and sets existing task priorities to Medium.

```bash
docker compose -f infra/compose/compose.local.yaml --env-file infra/compose/.env up -d --wait task-db
docker compose -f infra/compose/compose.local.yaml --env-file infra/compose/.env \
  run --build --rm --no-deps task-service npm run prisma:migrate:deploy
```

Then start the stack with `up --build` as shown above, using your existing `.env`.

Start the optional API reference separately with `docker compose -f infra/compose/compose.local.yaml --env-file infra/compose/.env up -d swagger-ui`. See the [OpenAPI README](../../contracts/openapi/README.md) for browser testing setup.

## Stop or reset

```bash
docker compose --file infra/compose/compose.local.yaml down
```

To remove local database and RabbitMQ data as well:

```bash
docker compose --file infra/compose/compose.local.yaml down -v
```

## Deploy the backend with published images

`compose.prod.yaml` pulls the three backend images from GHCR using a shared `sha-<commit>` tag. It starts one PostgreSQL database per service, RabbitMQ, and Caddy. Compose runs each service's Prisma migrations before starting that service. Caddy is the only service with published ports and keeps its certificates on a named volume.

Use a commit tag from a successful backend publishing run that verified both AMD64 and ARM64. Make the API hostname's DNS record point to the VM and allow incoming TCP on ports 80 and 443 so Caddy can obtain its certificate.

From the repository root, create the runtime environment file and fill in the required values.

```bash
umask 077
cp infra/compose/.env.prod.example infra/compose/.env.prod
```

- Set `TEAMISTY_IMAGE_TAG` to the verified `sha-<commit>` tag.
- Set `API_DOMAIN` to the API hostname and `AUTH_TRUSTED_ORIGINS` to the exact frontend origin. Use URL-safe values for the PostgreSQL and RabbitMQ usernames and passwords because they are interpolated into connection URLs.
- If using Google sign-in, register `https://<API_DOMAIN>/api/auth/google/callback` in Google and set `GOOGLE_SIGN_IN_SUCCESS_URL` to the frontend callback URL.
- Set the hosted frontend's `VITE_API_BASE_URL`, `VITE_TASK_API_BASE_URL`, and `VITE_NOTIFICATION_API_BASE_URL` to `https://<API_DOMAIN>/api`.

Pull and start the stack on the deployment host. Authenticate Docker to GHCR with package read access if the images are private.

```bash
docker compose -f infra/compose/compose.prod.yaml --env-file infra/compose/.env.prod pull
docker compose -f infra/compose/compose.prod.yaml --env-file infra/compose/.env.prod up -d --wait
```

Check `/api/user-team/health`, `/api/task/health`, and `/api/notification/health` over HTTPS. If startup fails, use `docker compose logs` with the same Compose file and environment file. Check the migration job for the affected service first. Use `down` without `-v` to stop the stack and preserve the database, broker, and certificate volumes.

## Enable production observability

The optional observability overlay adds Grafana, Loki, and Alloy to the same VM. Before enabling it, set `GRAFANA_ADMIN_PASSWORD` to a unique value and generate `GRAFANA_BASIC_AUTH_PASSWORD_HASH` with Caddy's `caddy hash-password` command. Put the hash in single quotes in `.env.prod` so its `$` characters remain literal. Keep these values only in the ignored runtime file.

After the observability changes are merged and checked out on the VM, run:

```bash
docker compose \
  --file infra/compose/compose.prod.yaml \
  --file infra/compose/compose.observability.yaml \
  --env-file infra/compose/.env.prod \
  --profile observability \
  up -d --wait
```

Open `https://<API_DOMAIN>/grafana/`. Caddy Basic Auth is the first login prompt; Grafana then requires its own administrator login. Grafana and Loki have no host-published ports, and the OCI ingress rules remain unchanged.
