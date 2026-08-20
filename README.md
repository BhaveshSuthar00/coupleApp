# Couples Connection Platform

Two independent apps. Install and run each from its own folder. Do not use a root `package.json` or global npm packages.

## Prerequisites

- Node.js 20+
- Local MySQL 8 (`root` / `password`), database `couples`

## Backend

```bash
cd backend
npm install
copy .env.example .env   # Windows
npm run db:migrate
npm run db:seed
npm run dev
```

API: `http://localhost:4000`

## Frontend

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

SPA: `http://localhost:5173`

Auth: send `Authorization: Bearer <accessToken>` on every authenticated request. Tokens are JSON only — no cookies.
