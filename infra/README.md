# Local Kubernetes environment

Run these commands from the repository root. The API listens on host port 18080 and Prometheus on 19090. Both port mappings bind to loopback.

## Start the cluster and workloads

Install Docker with BuildKit, Terraform 1.5 or newer, kind, and kubectl. The rollout check also needs Node.js 22.16 or newer. The first apply needs network access for providers and images.

```sh
terraform -chdir=infra/cluster init
terraform -chdir=infra/cluster apply
terraform -chdir=infra/workloads init
terraform -chdir=infra/workloads apply

curl -fsS http://127.0.0.1:18080/health
curl -fsS 'http://127.0.0.1:18080/hello?name=Sid'
kubectl --kubeconfig=infra/cluster/kubeconfig -n tiny-http get deployments,pods
```

- `cluster/` uses the kind provider to create a single Docker-backed Kubernetes node. It writes a dedicated kubeconfig beside its local Terraform state. Keep both private.
- `workloads/` uses the Kubernetes provider with that kubeconfig. Its separate state lets Terraform plan against a running API server.
- `modules/application/` builds a local Docker image tagged with a hash of its inputs, loads it onto the kind node, and manages the Deployment and NodePort Service.
- `modules/monitoring/` manages one Prometheus instance and a Blackbox Exporter sidecar. Their configuration and the alert rule are separate YAML files.

## Verify an update under traffic

On a freshly deployed cluster, exercise a rolling restart with the current image.

```sh
node scripts/verify-rollout.mjs
```

To test an **image update**, edit application code in `src/` or bump the release version in `package.json`. Review the workload plan, then let the verifier apply it while traffic is flowing.

```sh
terraform -chdir=infra/workloads plan
node scripts/verify-rollout.mjs --apply
```

The verifier expects two ready replicas at the start. It sends concurrent requests to both endpoints using fresh and persistent HTTP connections, with a two-second deadline and no retries. It checks status and body through the host-facing Service until both old pods are gone and both replacements are ready. Any failed request or incomplete replacement fails the check. Use the default restart mode when the application image and pod template are unchanged.

The Deployment requires both replicas to stay available. It creates one extra pod and waits for five seconds of continuous readiness before retiring an old one. During termination the old pod asks keep-alive clients to reconnect and continues serving for eight seconds while Service routing updates. On SIGTERM, Node stops accepting new connections and gives active requests up to 30 seconds to finish. The pod's 45-second termination budget covers both phases. This exercise covers planned updates with capacity for the surge pod. Both replicas share the same kind node.

## Inspect the health alert

Open the local [Prometheus alerts page](http://127.0.0.1:19090/alerts). Every five seconds, Blackbox Exporter performs a GET through the same Kubernetes Service that routes application traffic. It checks the HTTP 200 status and expected JSON body. The duration includes DNS, connection setup, and the HTTP response.

**HealthEndpointDegraded** fires when the probe takes over 250 ms, returns an invalid result, or cannot be collected continuously for one minute. A cheap endpoint can still return 200 while requests queue up. Sustained latency gives an early signal of that degradation, and the hold time filters isolated spikes. The threshold is a starting budget for this local service. The alert is visible in Prometheus and its API. External paging requires an Alertmanager receiver. Metrics use pod-local storage and reset when the monitoring pod is replaced.

To read the latest latency in seconds and the current firing or pending alerts:

```sh
curl -fsSG http://127.0.0.1:19090/api/v1/query \
  --data-urlencode 'query=probe_duration_seconds{job="tiny-http-health"}'
curl -fsS http://127.0.0.1:19090/api/v1/alerts
```

To test the timing and recovery of the same rule with known samples:

```sh
docker run --rm --entrypoint /bin/promtool \
  -v "$PWD/infra/modules/monitoring:/rules:ro" -w /rules \
  prom/prometheus:v3.16.0 test rules alerts.test.yml
```

## Troubleshooting and cleanup

- **Pod stuck Pending** — Inspect `kubectl --kubeconfig=infra/cluster/kubeconfig -n tiny-http describe pods`. A rollout needs room for three application pods during the update.
- **Image missing after a manual node or image deletion** — Run `terraform -chdir=infra/workloads apply -replace=module.application.terraform_data.image` to rebuild and reload the image.
- **Port already allocated** — Check ports 18080 and 19090 before creating the cluster. The Docker-only example uses 8080 and can run alongside kind.
- **Alert firing** — Inspect the probe target and the current ready endpoints. Start with `kubectl --kubeconfig=infra/cluster/kubeconfig -n tiny-http get endpointslices,pods` and the Prometheus targets page.

To remove this environment, destroy the workloads while their API server is available, then destroy the cluster.

```sh
terraform -chdir=infra/workloads destroy
terraform -chdir=infra/cluster destroy
```
