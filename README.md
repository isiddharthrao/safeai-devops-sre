# Tiny HTTP Service

A dependency-free Node.js service with a health endpoint and a personalized greeting.

For the Terraform-managed kind deployment, rolling update test, and health latency alert, follow the [local Kubernetes guide](infra/README.md).

## Run with Docker

From the root of your clone, build the image and start the container.

```sh
docker build -t tiny-http-service .
docker run -d --rm --name tiny-http -p 127.0.0.1:8080:8080 tiny-http-service
```

Try the three requests below. Each returns HTTP 200.

```sh
curl -fsS http://127.0.0.1:8080/health
# {"status":"ok"}

curl -fsS 'http://127.0.0.1:8080/hello?name=Sid'
# {"message":"Hello, Sid!"}

curl -fsS http://127.0.0.1:8080/hello
# {"message":"Hello, world!"}
```

The image runs as the unprivileged `node` user. Its built-in Docker health check requests `/health` on the configured port. After the first successful probe, the following command prints `healthy`.

```sh
docker inspect --format '{{.State.Health.Status}}' tiny-http
```

Stop the container when finished.

```sh
docker stop tiny-http
```

## Run locally

Install Node.js 22.16 or newer with npm, then run these commands from the project root. No package installation is needed.

```sh
npm test
npm start
```

The service listens on `0.0.0.0`. The default port is `8080`. To change it locally, run `PORT=3000 npm start`. To change it inside Docker, run the following and use port 3000 in the curl commands.

```sh
docker run --rm -e PORT=3000 -p 127.0.0.1:3000:3000 tiny-http-service
```

## API errors

- **400 Bad Request** — Malformed URL encoding, a request target longer than 2,048 characters, or malformed HTTP input returns `{"error":"Invalid request"}`.
- **400 Bad Request** — A supplied `name` must occur once and contain 1–100 UTF-16 code units. Empty names and ASCII control characters also return `{"error":"Invalid name"}`. Omit the parameter for the default greeting.
- **404 Not Found** — An unknown path returns `{"error":"Not found"}`.
- **405 Method Not Allowed** — An unsupported method on either endpoint returns `{"error":"Method not allowed"}` and the `Allow: GET` header. HTTP HEAD responses have headers only.

To inspect a status code and headers, use `curl -i`, for example `curl -i -X POST http://127.0.0.1:8080/hello`.

## Tests and source

`npm test` runs the built-in Node.js test runner. The suite starts a server on a temporary loopback port and covers both routes, JSON responses, error handling, and port validation.

- `src/server.js` configures the HTTP listener and handles protocol errors and shutdown.
- `src/routes.js` validates input and writes endpoint responses.
- `test/server.test.js` contains the automated tests.

## Troubleshooting

- **Port already in use** — For Docker, change the host mapping to `-p 127.0.0.1:8081:8080` and use port 8081 with curl. For local execution, set `PORT` to an available port.
- **Invalid port** — Set `PORT` to a decimal integer from 1 through 65535.
- **Connection refused or unhealthy container** — Check `docker ps`, `docker logs tiny-http`, and `docker inspect --format '{{json .State.Health}}' tiny-http`. The last port in the mapping must match the service port inside the container.
- **Build fails** — Check that the Docker engine is running and can pull `node:22-alpine` from Docker Hub.
