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

## Production

Build and start the Node server with:

```sh
npm run build
npm start
```

For a Render Web Service, use `npm install && npm run build` as the build command
and `npm start` as the start command. The server binds to Render's `PORT` on
`0.0.0.0`.

## Environment variables

Copy `env` to `.env` and fill in your values:

- `VITE_SUPABASE_URL` / `SUPABASE_URL` — your Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY` — public anon key
- `SUPABASE_SERVICE_ROLE_KEY` — service role key (server only)
- `DATABASE_URL` — Postgres connection string used by Drizzle migrations
- `CRON_SECRET` — shared secret for authenticating cron requests
- `CRON_SECRET_PREVIOUS` — optional previous secret for key rotation

PromBook creates accounts without collecting email addresses, using generated
`@prombook.online` identities for Supabase Auth. Disable email confirmation in
the Supabase Auth email provider; these generated addresses cannot receive mail.

## Database and royalty voting

Apply the journaled Drizzle migrations to the same Supabase project as the app.
For a fresh database, configure `DATABASE_URL` and run `bun run drizzle-kit migrate`.
If the project was set up manually already, do not replay the core migration;
apply only migrations that are not yet present in that project. In particular,
apply [the nominations and timed-voting migration](./drizzle/migrations/20261215122348_school_nominations_and_timed_voting.sql)
in the Supabase SQL Editor. It also installs the private `prom-photos` policies
needed for post and nominee photo uploads.

The `prom-photos` bucket must remain private. To authorize an admin, update that
person's `profiles.is_admin` field from the Supabase SQL Editor using a trusted
operator account; never expose an admin or service-role key in the browser.

## Stack

- [TanStack Start](https://tanstack.com/router/latest/docs/framework/react/start/overview)
- [TanStack Router](https://tanstack.com/router)
- [TanStack Query](https://tanstack.com/query)
- [Supabase](https://supabase.com)
- [Tailwind CSS v4](https://tailwindcss.com)
- [Drizzle ORM](https://orm.drizzle.team)
