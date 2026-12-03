# Tiny HTTP service

A dependency-free Node.js service with two JSON endpoints. The default demo runs one non-root Docker container with a built-in health check.

## Run and test

From the repository root, with Docker Compose v2 and Make installed:

```sh
make demo
```

The demo builds the image, waits for it to become healthy, and runs the API tests against the built code in a disposable container. The API stays available for curl. Run `make down` to clean up.

```sh
curl -fsS http://127.0.0.1:18080/health           # {"status":"ok"}
curl -fsS 'http://127.0.0.1:18080/hello?name=Sid' # {"message":"Hello, Sid!"}
curl -fsS http://127.0.0.1:18080/hello            # {"message":"Hello, world!"}
```

With Docker alone, run `docker compose up --build -d --wait` to build and start the API. If port 18080 is busy, run `HTTP_PORT=18081 make demo` and use port 18081 in the examples. Use `docker compose logs tiny-http` to diagnose startup failures.

## Code and tests

[server.js](src/server.js) starts the HTTP listener and handles shutdown. [routes.js](src/routes.js) handles requests and JSON responses. Invalid input returns 400, unknown paths return 404, and unsupported methods on known paths return 405.

For local development, use Node.js 22.16+ with npm. Run `npm test` for the [endpoint and error tests](test/server.test.js), then `npm start` to serve on `0.0.0.0:8080`. Set `PORT` to choose another port.

## Optional health latency alert

Run `docker compose --profile monitoring up --build -d --wait` to enable the [Prometheus alert](http://127.0.0.1:19090/alerts). A probe checks `/health` every five seconds. The alert fires after a minute of responses above 250 ms or failed checks. Sustained latency can reveal queuing even while the API still returns 200. Run `make test` to check both the API and the [alert timing and recovery](monitoring/alerts.test.yml).

## One thing I would change

If releases needed uninterrupted traffic, I would put two instances behind a proxy and send traffic to the new version once it passes its health check. Updating the single demo container can briefly interrupt requests.
