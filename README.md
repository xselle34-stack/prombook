# PromBook

A school prom community app for sharing moments, finding a prom date, and voting for prom king and queen.
Built with TanStack Start, React, TypeScript, and Tailwind CSS.

## Development

You need Node.js (or Bun) installed.

```sh
git clone <this-repository-url>
cd prombook
bun install   # or: npm install
bun dev       # or: npm run dev
```

## Environment variables

Copy `env` to `.env` and fill in your values:

- `VITE_SUPABASE_URL` / `SUPABASE_URL` — your Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY` — public anon key
- `SUPABASE_SERVICE_ROLE_KEY` — service role key (server only)
- `DATABASE_URL` — Postgres connection string used by Drizzle migrations
- `CRON_SECRET` — shared secret for authenticating cron requests
- `CRON_SECRET_PREVIOUS` — optional previous secret for key rotation

## Stack

- [TanStack Start](https://tanstack.com/router/latest/docs/framework/react/start/overview)
- [TanStack Router](https://tanstack.com/router)
- [TanStack Query](https://tanstack.com/query)
- [Supabase](https://supabase.com)
- [Tailwind CSS v4](https://tailwindcss.com)
- [Drizzle ORM](https://orm.drizzle.team)
