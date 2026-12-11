# Oracle Cloud Always Free (Hybrid Setup) — Deployment Guide

This guide moves your **Go backend (`mehar-api`)**, **PostgreSQL 17**, **uploaded frame photos**, and **automatic HTTPS (Caddy)** off Railway onto an **Oracle Cloud Always Free** VM, while keeping your **Next.js storefront** on **Vercel (Free)**.

---

## 1. Create the Oracle Cloud Always Free VM

1. Sign up / log in at **cloud.oracle.com** and pick a nearby Home Region (**Dubai `me-dubai-1`**, **Jeddah**, or **Mumbai/Hyderabad** for ~35–60ms latency to Karachi).
   > **Tip:** Upgrading the account to **Pay-As-You-Go (PAYG)** with a \$1 budget alert unlocks **Ampere A1.Flex** capacity and prevents Oracle from reclaiming idle free VMs. Staying within Always Free limits (<= 4 A1 OCPUs, <= 24 GB RAM, <= 200 GB storage) costs **\$0/month**.
2. Go to **Compute → Instances → Create Instance**:
   - **Image:** `Canonical Ubuntu 24.04` (Minimal or Standard)
   - **Shape:** `VM.Standard.A1.Flex` (**1–2 OCPU, 6–12 GB RAM**, Always Free) — or if A1 shows *Out of capacity*, pick `VM.Standard.E2.1.Micro` (**1 GB RAM**, Always Free). Both are supported by [docker-compose.oracle.yml](./docker-compose.oracle.yml).
   - **Networking:** Ensure **Assign a public IPv4 address** is enabled.
   - **SSH Keys:** Download or paste your `.pub` key.
3. Open **Ports 80 & 443** in Oracle VCN:
   - Open your instance → click its **Subnet** → click the **Security List** → **Add Ingress Rules**:
     - Source CIDR `0.0.0.0/0`, Protocol `TCP`, Destination Port Range `80,443`
     - Source CIDR `0.0.0.0/0`, Protocol `UDP`, Destination Port Range `443`

---

## 2. Bootstrap the Ubuntu VM

SSH into your Oracle VM (`ubuntu@<ORACLE_PUBLIC_IP>`):

```bash
ssh -i /path/to/your-key.key ubuntu@<ORACLE_PUBLIC_IP>
```

Clone your repository into `/opt/mehar-for-eyes` (or run the setup script directly first):

```bash
sudo mkdir -p /opt/mehar-for-eyes && sudo chown $USER:$USER /opt/mehar-for-eyes
git clone https://github.com/<YOUR_USER>/mehar-for-eyes.git /opt/mehar-for-eyes
cd /opt/mehar-for-eyes
chmod +x scripts/oracle-setup.sh scripts/oracle-backup.sh
./scripts/oracle-setup.sh
```

Log out and SSH back in once so the `docker` group permission takes effect:

```bash
exit
ssh -i /path/to/your-key.key ubuntu@<ORACLE_PUBLIC_IP>
```

---

## 3. Point HTTPS Domain & Create `.env.oracle`

Choose **one** domain option for your API (`API_DOMAIN`):
- **Option A (Custom domain):** Add an `A` DNS record for `api.yourdomain.com` → `<ORACLE_PUBLIC_IP>` (DNS Only / unproxied so Caddy handles Let's Encrypt SSL).
- **Option B (No domain yet — free instant HTTPS):** Use `<ORACLE_PUBLIC_IP>.sslip.io` (replace dots with dashes or use dots directly, e.g. `129-151-123-45.sslip.io`).

Create `.env.oracle` on the VM:

```bash
cd /opt/mehar-for-eyes
cp .env.oracle.example .env.oracle
```

Generate your Admin password hash (on your laptop or using a temporary Go container on the VM):

```bash
docker run --rm -v "$PWD/backend:/src" -w /src golang:1.26-alpine go run ./cmd/hashpw 'YourStrongAdminPassword'
```

> **Important:** In `.env.oracle`, escape every `$` in `ADMIN_PASSWORD_HASH` as `$$` (for example `$$argon2id$$v=19$$...`).

Edit `.env.oracle` (`nano .env.oracle`) and set:
- `API_DOMAIN=api.yourdomain.com` (or `129-151-123-45.sslip.io`)
- `ALLOW_ORIGIN=https://your-vercel-domain.com` (exact Vercel origin, no trailing slash)
- `POSTGRES_PASSWORD=<strong-random-password>`
- `ADMIN_EMAIL=<your-admin-email>`
- `ADMIN_PASSWORD_HASH=$$argon2id$$...`
- Optional: `GEMINI_API_KEY=...`

Start Postgres + Go API + Caddy:

```bash
docker compose -f docker-compose.oracle.yml --env-file .env.oracle up -d --build
```

Verify live HTTPS + DB migrations:

```bash
curl https://<API_DOMAIN>/healthz
# Expected: {"status":"ok"}
```

---

## 4. Migrate Data from Railway (or Local DB)

Run these commands from your **laptop** (if transferring from Railway) or directly if transferring a backup:

1. **Export Postgres from Railway** (replace with Railway Postgres `DATABASE_PUBLIC_URL`):
   ```bash
   pg_dump "<RAILWAY_DATABASE_PUBLIC_URL>" --no-owner --no-acl -f railway_dump.sql
   ```
2. **Copy `railway_dump.sql` to Oracle VM & import:**
   ```bash
   scp -i /path/to/key railway_dump.sql ubuntu@<ORACLE_PUBLIC_IP>:/opt/mehar-for-eyes/
   ssh -i /path/to/key ubuntu@<ORACLE_PUBLIC_IP>
   cd /opt/mehar-for-eyes
   docker compose -f docker-compose.oracle.yml --env-file .env.oracle stop api
   docker compose -f docker-compose.oracle.yml --env-file .env.oracle exec -T postgres psql -U mehar -d mehar < railway_dump.sql
   docker compose -f docker-compose.oracle.yml --env-file .env.oracle start api
   rm -f railway_dump.sql
   ```
3. **Copy uploaded frame photos** (if any exist on Railway / local `backend_uploads` volume):
   - From local Kiri backup (`uploads.tar.gz`) or Railway volume dump, extract into the Oracle `uploads` volume:
   ```bash
   docker compose -f docker-compose.oracle.yml --env-file .env.oracle exec -T api tar -xzf - -C /data/uploads < uploads.tar.gz
   ```

---

## 5. Point Vercel Frontend to Oracle

In **Vercel Dashboard → Project Settings → Environment Variables** (`Production` + `Preview`), set:

- `API_URL` = `https://<API_DOMAIN>`
- `NEXT_PUBLIC_API_URL` = `https://<API_DOMAIN>`
- `API_ALLOW_ORIGIN` = `https://your-vercel-domain.com` (must match `ALLOW_ORIGIN` in `.env.oracle`)
- `NEXT_PUBLIC_SITE_URL` = `https://your-vercel-domain.com`

Trigger a **Redeploy** on Vercel. Once verified working end-to-end (products load, photos load, admin login works), you can safely **delete/pause the Railway `mehar-api` & `Postgres` services** to stop all Railway billing.

---

## 6. Enable Automatic Deploy & Backups

### Auto-Deploy on `git push main`
In **GitHub Repo → Settings → Secrets and variables → Actions**, add:
- `SSH_HOST`: `<ORACLE_PUBLIC_IP>`
- `SSH_USER`: `ubuntu`
- `SSH_PRIVATE_KEY`: contents of your private SSH key
- `COMPOSE_FILE`: `docker-compose.oracle.yml`
- `ENV_FILE`: `.env.oracle`

### Daily Backups on Oracle VM
Add a daily 3:00 AM cron job on the Oracle VM:

```bash
(crontab -l 2>/dev/null; echo "0 3 * * * /opt/mehar-for-eyes/scripts/oracle-backup.sh >> /var/log/mehar-backup.log 2>&1") | crontab -
```
