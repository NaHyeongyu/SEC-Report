.PHONY: install dev test lint format up down up-prod down-prod logs-prod ec2-deploy

install:
	python3 -m venv .venv
	. .venv/bin/activate && pip install -r backend/requirements.txt
	cd frontend && npm install

dev:
	@echo "Use 'make up' to run full stack via docker compose."

test:
	. .venv/bin/activate && cd backend && pytest -q

lint:
	. .venv/bin/activate && python -m compileall backend/app
	cd frontend && npm run lint

format:
	@echo "No formatter configured."

up:
	docker compose up --build

down:
	docker compose down -v

up-prod:
	docker compose -f docker-compose.prod.yml up -d --build

down-prod:
	docker compose -f docker-compose.prod.yml down

logs-prod:
	docker compose -f docker-compose.prod.yml logs -f --tail=200

ec2-deploy:
	bash deploy/ec2/deploy.sh
