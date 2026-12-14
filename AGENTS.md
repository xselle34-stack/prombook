## PromBook application

- Keep the shared social shell and account provider around the root Outlet so navigation preserves identity and composer state.
- Store all user actions in Cloud tables and enforce school isolation, ownership, voting uniqueness, and matched-chat access with database policies; preview people must never impersonate real accounts.
- Keep uploaded photos in a private storage bucket and resolve authorized signed URLs; partner and editorial assets use CDN pointers.
- Do not put secret values in the repo; use environment variables.
- Do not edit files in `drizzle/` by hand; use `bun run drizzle-kit` to generate migrations.
