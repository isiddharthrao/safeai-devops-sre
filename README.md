# Tiny HTTP service

A dependency-free Node.js API running on a local kind cluster. The demo deploys it with Terraform, tests the API and its health alert, and replaces both application pods while requests are flowing.

## Run the assignment

From the repository root on macOS or Linux, with Docker running and Make, Terraform 1.5+, kind, kubectl, and Node.js 22.16+ with npm installed:

```sh
make demo
```

A successful run ends with **two replacement pods**, a request count, and **0 failed**. The service and Prometheus stay running. Use `make down` to remove the demo.

```sh
curl -fsS http://127.0.0.1:18080/health          # {"status":"ok"}
curl -fsS 'http://127.0.0.1:18080/hello?name=Sid' # {"message":"Hello, Sid!"}
curl -fsS http://127.0.0.1:18080/hello           # {"message":"Hello, world!"}
```

## How it works

- **API.** The HTTP listener and route handlers live in `src/`. Invalid input returns JSON with HTTP 400, unknown paths return 404, and unsupported methods on known paths return 405.
- **Rolling update.** Terraform creates the cluster, then deploys two replicas. Kubernetes waits for a replacement to pass readiness before retiring an old pod. The retiring pod continues serving for eight seconds while routing updates, then finishes in-flight requests. [Application deployment](infra/modules/application/deployment.tf)
- **One alert.** Prometheus probes `/health` through the Kubernetes Service every five seconds. It alerts after one minute of responses above 250 ms or failed probes. A cheap endpoint can still return 200 while requests queue, so latency catches degradation early. [Alert rule](infra/modules/monitoring/alerts.yml) · [Live alerts](http://127.0.0.1:19090/alerts)

## What I checked

`make test` runs the Node.js endpoint and error tests plus a Prometheus rule test for sustained latency and recovery. `make demo` also checks both response bodies during a rolling restart using fresh and persistent connections, with retries disabled.

In a separate **image update**, all **2,115 requests passed** while both old pods were replaced. I also introduced delay on the monitoring path. The alert fired with a successful **417 ms** health response and cleared at **10 ms**. [Reproduce an image update](infra/README.md#verify-an-update-under-traffic)

## One thing I would change

I would spread the replicas across worker nodes. Both pods currently share one kind node, so the rollout test demonstrates continuity during a planned update. Losing that node would take both replicas offline.

## Run just the API

Run `npm start` locally or use Docker alone:

```sh
docker build -t tiny-http-service .
docker run --rm -p 127.0.0.1:8080:8080 tiny-http-service
```

Use port 8080 in the curl examples above. The container runs as a non-root user and includes a Docker health check. If port 8080 is busy, use `PORT=8081 npm start` locally or change the Docker mapping to `127.0.0.1:8081:8080`. For cluster setup or troubleshooting, see the [infrastructure guide](infra/README.md).
