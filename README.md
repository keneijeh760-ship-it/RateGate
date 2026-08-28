# RateGate

> A lightweight, Redis-backed API gateway that centralizes rate limiting, request logging, and routing — so your backend services don't have to.

## Table of Contents

- [Overview & Motivation](#overview--motivation)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Run with Docker Compose](#run-with-docker-compose)
  - [Run Locally (without Docker)](#run-locally-without-docker)
  - [Quick Demo](#quick-demo)
- [API Reference](#api-reference)
- [Testing](#testing)
- [Deployment](#deployment)
- [Further Development](#further-development)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)

---

## Overview & Motivation

Every production API eventually needs the same infrastructure layer: per-client rate limiting, request logging, and basic auth before traffic hits your actual services. Without a gateway, each backend team ends up reinventing that logic — different limits, inconsistent logs, duplicated API-key checks.

**RateGate** solves that by sitting in front of one or more upstream services and handling those cross-cutting concerns in one place. It is intentionally small enough to explain in a 15-minute interview, but built with real engineering underneath:

| Feature | Implementation |
|---|---|
| Reverse proxy routing | Config-driven path prefix → upstream mapping |
| Rate limiting | Hand-rolled sliding-window log in Redis (per API key, IP fallback) |
| API key auth | Postgres-backed key validation (SHA-256 hashed) |
| Structured logging | JSON logs to stdout via pino (container/log-pipeline friendly) |
| Health checks | `/health` reports gateway, Redis, Postgres, and upstream status |

**Stack:** Node.js · TypeScript · Express · Redis (ioredis) · Postgres (Kysely) · pino · Vitest · Docker

---

## Architecture

```mermaid
flowchart LR
  Client["Client\n(X-API-Key header)"] --> Gateway["RateGate\n(Express)"]
  Gateway --> Redis["Redis\n(rate limit counters)"]
  Gateway --> Postgres["Postgres\n(API keys)"]
  Gateway --> Users["Upstream\n/api/users"]
  Gateway --> Orders["Upstream\n/api/orders"]
```

**Request flow:**

```
Client Request
     │
     ▼
┌─────────────────┐
│  requestLogger  │  ← assign request ID, start timer
└────────┬────────┘
         ▼
┌─────────────────┐
│      auth       │  ← validate X-API-Key against Postgres
└────────┬────────┘
         ▼
┌─────────────────┐
│   rateLimit     │  ← sliding-window check in Redis
└────────┬────────┘
         ▼
┌─────────────────┐
│     proxy       │  ← forward to matched upstream
└────────┬────────┘
         ▼
   JSON log line → stdout
   { clientId, route, status, latencyMs, rateLimited }
```

---

## Project Structure

```
rategate/
├── src/
│   ├── index.ts              # App entrypoint
│   ├── config/
│   │   ├── env.ts            # Environment variable loading & validation
│   │   └── routes.ts         # Route → upstream mapping & resolver
│   ├── middleware/
│   │   ├── auth.ts           # API key validation
│   │   ├── rateLimit.ts      # Redis-backed limiter middleware
│   │   └── requestLogger.ts  # Structured pino logging
│   ├── lib/
│   │   ├── redis.ts          # Redis client singleton
│   │   ├── db.ts             # Postgres/Kysely client singleton
│   │   └── rateLimiter.ts    # Core sliding-window algorithm (unit-tested)
│   ├── routes/
│   │   ├── health.ts         # Dependency health check endpoint
│   │   └── proxy.ts          # Reverse proxy handler
│   └── types/
│       └── index.ts
├── tests/
│   ├── rateLimiter.test.ts   # Rate limiter unit tests
│   └── routing.test.ts       # Route resolver unit tests
├── services/
│   ├── users/                # Demo upstream stub
│   └── orders/               # Demo upstream stub
├── scripts/
│   └── seed.sql              # Postgres schema + demo API key
├── docker-compose.yml
├── Dockerfile
├── railway.toml
└── .env.example
```

---

## Getting Started

### Prerequisites

- **Node.js** 20 or later
- **Docker** and **Docker Compose** (recommended for one-command setup)
- **Git**

### Run with Docker Compose

This starts the gateway, Redis, Postgres, and two demo upstream services:

```bash
git clone https://github.com/keneijeh760-ship-it/RateGate.git
cd RateGate
docker compose up --build
```

Gateway available at: **http://localhost:3000**

Demo API key: `demo-key-abc123`

### Run Locally (without Docker)

You will need Redis and Postgres running separately.

```bash
cp .env.example .env
# Edit .env with your local Redis and Postgres URLs

npm install
npm run dev
```

### Quick Demo

**1. Health check** — confirms gateway, Redis, Postgres, and upstreams are reachable:

```bash
curl http://localhost:3000/health
```

Expected response:

```json
{
  "status": "ok",
  "redis": "ok",
  "postgres": "ok",
  "upstreams": {
    "/api/users": { "prefix": "/api/users", "upstream": "http://users:4001", "reachable": true },
    "/api/orders": { "prefix": "/api/orders", "upstream": "http://orders:4002", "reachable": true }
  }
}
```

**2. Successful proxied request** (under the rate limit):

```bash
curl -H "X-API-Key: demo-key-abc123" http://localhost:3000/api/users/1
```

Expected response:

```json
{ "service": "users", "id": "1" }
```

**3. Rate-limited request** (exceeds the 100 req/min default limit):

```bash
# PowerShell
1..105 | ForEach-Object {
  (Invoke-WebRequest -Uri "http://localhost:3000/api/users/1" `
    -Headers @{ "X-API-Key" = "demo-key-abc123" } -UseBasicParsing).StatusCode
}

# Bash
for i in $(seq 1 105); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "X-API-Key: demo-key-abc123" \
    http://localhost:3000/api/users/1
done
```

The last responses return `429` with:

```json
{ "error": "rate_limit_exceeded" }
```

**4. Example structured log line** (printed to gateway stdout):

```json
{
  "level": 30,
  "clientId": "demo-client",
  "method": "GET",
  "path": "/api/users/1",
  "status": 200,
  "latencyMs": 14,
  "rateLimited": false,
  "requestId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

---

## API Reference

### `GET /health`

Returns the health status of the gateway and all dependencies.

| Field | Type | Description |
|---|---|---|
| `status` | `string` | `"ok"` or `"degraded"` |
| `redis` | `string` | `"ok"` or `"unavailable"` |
| `postgres` | `string` | `"ok"` or `"unavailable"` |
| `upstreams` | `object` | Per-route upstream reachability |

### Proxied Routes

Configured via the `ROUTES_CONFIG` environment variable:

| Path Prefix | Upstream Service |
|---|---|
| `/api/users` | `http://users:4001` |
| `/api/orders` | `http://orders:4002` |

All other paths return `404 { "error": "route_not_found" }`.

### Request Headers

| Header | Required | Description |
|---|---|---|
| `X-API-Key` | Optional | Client API key. Identifies the client for rate limiting. Falls back to IP if absent. |

### Response Headers

| Header | When | Description |
|---|---|---|
| `X-RateLimit-Limit` | Always (proxied routes) | Configured request limit for the client's tier |
| `X-RateLimit-Remaining` | Always (proxied routes) | Remaining requests in the current window |
| `Retry-After` | `429` responses | Seconds until the client can retry |
| `X-Request-Id` | Proxied requests | Unique ID forwarded to upstream |

### Error Responses

| HTTP Status | Body | Cause |
|---|---|---|
| `401` | `{ "error": "api_key_inactive" }` | API key exists but has been deactivated |
| `404` | `{ "error": "route_not_found" }` | No route prefix matched the request path |
| `429` | `{ "error": "rate_limit_exceeded" }` | Client exceeded their rate limit |
| `502` | `{ "error": "upstream_unavailable" }` | Upstream service failed or is unreachable |
| `503` | Health check body | One or more dependencies are down |

### Environment Variables

All secrets and config are loaded from environment variables — never hardcoded. See [`.env.example`](.env.example) for the full list.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Gateway listen port |
| `REDIS_URL` | — | Redis connection URL (required) |
| `DATABASE_URL` | — | Postgres connection URL (required) |
| `ROUTES_CONFIG` | — | JSON array of `{ prefix, upstream }` (required) |
| `DEFAULT_RATE_LIMIT` | `100` | Requests per window for the default tier |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Sliding window size in milliseconds |
| `API_KEY_HEADER` | `X-API-Key` | Header name for API key |
| `TIER_LIMITS` | `{"default":100}` | Per-tier limit overrides (JSON) |

---

## Testing

```bash
npm test
```

Unit tests focus on the two pieces worth testing — not Express boilerplate:

| Test file | What it covers |
|---|---|
| `tests/rateLimiter.test.ts` | Sliding-window algorithm: under limit, at limit, window expiry, key isolation |
| `tests/routing.test.ts` | Longest-prefix route matching, unknown routes, config parse errors |

---

## Deployment

RateGate is configured for [Railway](https://railway.app) deployment via [`railway.toml`](railway.toml).

**Services needed:**
1. Gateway (this repo — Docker build)
2. Railway Redis plugin
3. Railway Postgres plugin

Set all environment variables from `.env.example`, run `scripts/seed.sql` against Postgres to seed API keys, then verify `GET /health` returns `"status": "ok"`.

> Live instance: _Add your Railway URL here after deploying_

---

## Further Development

The following are explicitly out of scope for the MVP but are natural next steps:

- **Circuit breakers / retries** — prevent cascading failures when upstreams go down
- **Admin UI** — manage API keys and per-tier rate limits without touching the database
- **Distributed tracing** — OpenTelemetry integration for end-to-end request visibility
- **Additional auth strategies** — OAuth 2.0, JWT validation alongside API keys
- **CI/CD pipeline** — GitHub Actions to run tests and deploy on merge to `main`

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Make your changes and add tests for any core logic changes
4. Run `npm test` and `npm run build` to verify nothing is broken
5. Open a pull request with a clear description of what changed and why

---

## Acknowledgements

- [Express](https://expressjs.com/) — lightweight HTTP framework
- [ioredis](https://github.com/redis/ioredis) — Redis client with pipelining support
- [Kysely](https://kysely.dev/) — type-safe SQL query builder (no ORM overhead)
- [pino](https://getpino.io/) — fast structured JSON logger
- [http-proxy-middleware](https://github.com/chimurai/http-proxy-middleware) — reverse proxy for Express
- [Vitest](https://vitest.dev/) — unit test runner
- [MLH Fellowship](https://fellowship.mlh.io/) — code sample guidance and structure inspiration
