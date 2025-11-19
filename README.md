## NaYaVyapar Backend API

Express + Prisma service that powers authentication, catalog, carts, orders, and payments for the NaYaVyapar storefront.

### Tech Stack
- Node.js + Express
- Prisma ORM with SQLite (default) or any database supported by Prisma
- TypeScript + ESLint + TSX dev runner

### Getting Started
```bash
cd backend
cp env.sample .env
npm install
npm run prisma:migrate   # or npx prisma migrate dev
npm run dev              # starts http://localhost:4001
```

### Key Environment Variables (`env.sample`)
- `DATABASE_URL` – connection string (defaults to local SQLite file)
- `PORT` – HTTP port, default `4001`
- `FRONTEND_ORIGIN` – comma-separated list for CORS
- `NV_*` – seed/admin credentials and session expiry config

### NPM Scripts
- `npm run dev` – start dev server with tsx watch
- `npm run build` – compile to `dist/`
- `npm start` – run compiled server
- `npm run lint` – ESLint
- `npm run prisma:migrate` / `npm run prisma:generate` / `npm run prisma:studio`

### Seeding Credentials
Automatically created on first boot (configurable via env):
- Admin: `admin@nayavyapar.com / admin123`
- Customer: `customer@nayavyapar.com / customer123`


