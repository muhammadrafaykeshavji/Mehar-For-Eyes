# 🚀 Quick Docker Cheat Sheet — Mehar for Eyes

Quick reference commands to start, stop, and manage the website.

---

## 💻 1. Local Development (Daily Work)

For normal everyday development: Docker runs the database + backend, and Next.js runs on your machine for instant hot-reload.

### 🟢 Start Local Backend & Database

Open a terminal in the project root:

```powershell
cd backend
docker compose up -d
```

*(Optionally add `--build` if you made Go changes: `docker compose up -d --build`)*

- **Backend Health Check**: [http://localhost:8080/healthz](http://localhost:8080/healthz)

### 🟢 Start Frontend

In the project root (open a second terminal or in your main terminal):

```powershell
npm run dev
```

- **Website**: [http://localhost:3000](http://localhost:3000)
- **Admin Dashboard**: [http://localhost:3000/admin](http://localhost:3000/admin)

### 🔴 Stop Local Containers

```powershell
cd backend
docker compose down
```

---

## 🌐 2. Full Production Stack (All in Docker)

To run the complete production setup with Caddy (Reverse Proxy + SSL) + Go + Postgres + Next.js inside Docker containers:

### 🟢 Start Production Stack

In the project root:

```powershell
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

### 🔴 Stop Production Stack

```powershell
docker compose -f docker-compose.prod.yml --env-file .env.prod down
```

---

## 🛠️ Handy Docker Commands

| What you want to do | Command |
| --- | --- |
| **Check running containers** | `docker ps` |
| **View backend live logs** | `cd backend; docker compose logs -f api` |
| **View database live logs** | `cd backend; docker compose logs -f db` |
| **Restart backend only** | `cd backend; docker compose restart api` |
| **Wipe & reset local DB** | `cd backend; docker compose down -v` *(Deletes database volume)* |
