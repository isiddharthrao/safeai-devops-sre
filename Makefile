.PHONY: demo up test down

demo: up
	docker compose run --rm --no-deps -T -v "$(CURDIR)/test:/app/test:ro" tiny-http node --test
	@echo "API ready at http://127.0.0.1:$${HTTP_PORT:-18080}/health"

up:
	docker compose up --build -d --wait

test:
	npm test
	docker run --rm --entrypoint /bin/promtool -v "$(CURDIR)/monitoring:/rules:ro" -w /rules prom/prometheus:v3.16.0 test rules alerts.test.yml

down:
	docker compose --profile monitoring down -v
