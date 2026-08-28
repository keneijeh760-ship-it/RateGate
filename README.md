# RateGate

A lightweight API gateway that sits in front of backend services and centralizes rate limiting, API-key authentication, structured logging, and path-based routing.

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [API Reference](#api-reference)
- [Testing](#testing)
- [Deployment](#deployment)
- [Future Work](#future-work)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)

## Overview

Individual backend services often end up reimplementing the same cross-cutting concerns: per-client rate limits, request logging, and API-key validation. RateGate extracts those concerns into a single gateway layer so upstream services stay focused on business logic.

**Core capabilities:**

- Reverse proxy routing by path prefix
- Redis-backed sliding-window rate limiting (per API key, IP fallback)
- Postgres-backed API key validation
- Structured JSON request logging (pino)
- Health checks for gateway dependencies

## Architecture

```mermaid
flowchart LR
  Client["Client (API key)"] --> Gateway["RateGate (Express)"]
  Gateway --> Redis["Redis (rate limit counters)"]
  Gateway --> Postgres["Postgres (API keys)"]
  Gateway --> UpstreamA["Upstream: /api/users"]
  Gateway --> UpstreamB["Upstream: /api/orders"]
```

**Request flow:**

1. Assign request ID and start timer
2. Validate API key (if provided) against Postgres
3. Enforce Redis sliding-window rate limit
4. Proxy request to configured upstream
5. Emit one JSON log line with client, route, status, latency, and rate-limit flag

## Getting Started

### Prerequisites

- Node.js 20+
- Docker and Docker Compose

### One-command local run

```bash
docker compose up --build
```

Gateway: `http://localhost:3000`

Demo API key: `demo-key-abc123`

### Quick demo

```bash
# Health check
curl http://localhost:3000/health

# Successful proxied request
curl -H "X-API-Key: demo-key-abc123" http://localhost:3000/api/users/1

# Trigger rate limiting (last responses should be 429)
for i in $(seq 1 105); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "X-API-Key: demo-key-abc123" \
    http://localhost:3000/api/users/1
done
```

Example log line:

```json
{
  "level": 30,
  "clientId": "demo-client",
  "method": "GET",
  "path": "/api/users/1",
  "status": 200,
  "latencyMs": 12,
  "rateLimited": false,
  "requestId": "f47ac10b-58cc-4372-a567-0e02b2c3d479"
}
```

### Local development (without Docker)

```bash
cp .env.example .env
npm install
npm run dev
```

## API Reference

### `GET /health`

Returns gateway and dependency status.

```json
{
  "status": "ok",
  "redis": "ok",
  "postgres": "ok",
  "upstreams": {
    "/api/users": {
      "prefix": "/api/users",
      "upstream": "http://users:4001",
      "reachable": true
    }
  }
}
```

### Proxied routes

Configured via `ROUTES_CONFIG`:

| Prefix | Upstream |
|---|---|
| `/api/users` | users service |
| `/api/orders` | orders service |

### Headers

| Header | Required | Description |
|---|---|---|
| `X-API-Key` | Optional | Client API key for authenticated rate-limit identity |
| `X-RateLimit-Limit` | Response | Configured request limit |
| `X-RateLimit-Remaining` | Response | Remaining requests in current window |
| `Retry-After` | Response (429) | Seconds until retry |

### Error responses

| Status | Body | Meaning |
|---|---|---|
| `401` | `{ "error": "api_key_inactive" }` | API key exists but is disabled |
| `404` | `{ "error": "route_not_found" }` | No route prefix matched |
| `429` | `{ "error": "rate_limit_exceeded" }` | Client exceeded limit |
| `502` | `{ "error": "upstream_unavailable" }` | Upstream failed |

## Testing

```bash
npm test
```

Unit tests cover:

- Sliding-window rate limiter logic (`tests/rateLimiter.test.ts`)
- Route resolution (`tests/routing.test.ts`)

## Deployment

RateGate is configured for Railway deployment via [`railway.toml`](railway.toml).

Required environment variables:

- `PORT`
- `REDIS_URL`
- `DATABASE_URL`
- `ROUTES_CONFIG`
- `DEFAULT_RATE_LIMIT`
- `RATE_LIMIT_WINDOW_MS`
- `API_KEY_HEADER` (optional)
- `TIER_LIMITS` (optional)

Live instance: _Add your Railway URL after deployment_

## Future Work

- Circuit breakers and upstream retries
- Admin UI for API keys and tier limits
- Distributed tracing (OpenTelemetry)
- Additional auth strategies (OAuth, JWT)

## Contributing

1. Fork the repository
2. Create a feature branch
3. Add tests for core logic changes
4. Open a pull request with a clear description

## Acknowledgements

- [Express](https://expressjs.com/) — HTTP framework
- [ioredis](https://github.com/redis/ioredis) — Redis client
- [Kysely](https://kysely.dev/) — Type-safe SQL query builder
- [pino](https://getpino.io/) — Structured logging
- MLH Fellowship code sample guidance
