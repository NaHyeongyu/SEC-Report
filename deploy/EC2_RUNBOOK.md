# EC2 Deployment Runbook

## 1) EC2 instance
- OS: Ubuntu 22.04 LTS (or newer)
- Instance: start with `t4g.small` or `t3.small` for MVP
- Storage: 30GB gp3
- Security Group inbound:
  - `22/tcp` (your IP only)
  - `80/tcp` (0.0.0.0/0)
  - `443/tcp` (0.0.0.0/0)
- Do **not** open `5432` or `6379`.

## 2) DNS
- Point `app.example.com` A record to EC2 public IP.

## 3) Bootstrap server (one-time)
```bash
git clone <your-repo-url> investment
cd investment
sudo bash deploy/ec2/bootstrap-ubuntu.sh
```

Then reconnect SSH once (to apply docker group), and verify:
```bash
docker --version
docker compose version
```

## 4) Configure env
```bash
cp deploy/.env.ec2.example .env
vi .env
```

Required values to change:
- `SEC_USER_AGENT`
- `DOMAIN`
- `CORS_ORIGINS`
- `NEXT_PUBLIC_API_BASE_URL`
- `POSTGRES_PASSWORD` (+ `DATABASE_URL`)
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`
- `ADMIN_SESSION_SECRET`

## 5) Deploy
```bash
bash deploy/ec2/deploy.sh
```

## 6) Verify
- Web: `https://app.example.com`
- API health: `https://app.example.com/api/healthz`
- Admin: `https://app.example.com/admin`

## 7) Update deployment
```bash
git pull
bash deploy/ec2/deploy.sh
```

## Cost and ops tips
- Keep single EC2 + Docker Compose for MVP to minimize 운영비.
- Keep `SYNC_AUTO_ENABLED=false` and trigger sync manually in admin page.
- Set `MARKET_CACHE_TTL_SECONDS`/`MANAGER_CACHE_TTL_SECONDS` high enough to reduce API/DB load.
- Use daily DB backup (cron + `pg_dump`) to `/var/backups` + S3 sync.
