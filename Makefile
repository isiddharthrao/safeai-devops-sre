.PHONY: demo up test down

demo: up test
	node scripts/verify-rollout.mjs
	@terraform -chdir=infra/cluster output

up:
	terraform -chdir=infra/cluster init -input=false
	terraform -chdir=infra/cluster apply -input=false -auto-approve
	terraform -chdir=infra/workloads init -input=false
	terraform -chdir=infra/workloads apply -input=false -auto-approve

test:
	npm test
	docker run --rm --entrypoint /bin/promtool -v "$(CURDIR)/infra/modules/monitoring:/rules:ro" -w /rules prom/prometheus:v3.16.0 test rules alerts.test.yml

down:
	terraform -chdir=infra/workloads destroy
	terraform -chdir=infra/cluster destroy
