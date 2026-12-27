# DarkSight — Publish to Vercel (with public/private safety checklist)

## 1. Public vs Private — the rule that matters

**Anything in the client bundle can be read by every visitor.** Next.js makes
any variable starting with `NEXT_PUBLIC_` part of the browser JavaScript, and
everything imported by a `'use client'` file ends up there too. Secrets must
exist only in server-side environment variables.

### PUBLIC — safe to commit, push and deploy

| Item | Why it's safe |
|---|---|
| All source code (`app/`, `components/`, `lib/`) | Contains no secrets since the credential refactor (see below) |
| `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.mjs` | Configuration only |
| `.env.example` | Template with placeholder values only |
| `.gitignore`, `README.md`, `DEPLOY.md` | Documentation |
| Each visitor's `localStorage` ("darksight-db") | Stays inside their own browser — users' chats, settings, audit logs are never sent to the server |

### PRIVATE — never commit, never put in the client bundle

| Item | Where it belongs |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Vercel → Project → Settings → Environment Variables (server-only names, no `NEXT_PUBLIC_` prefix); locally: `.env.local` (gitignored) |
| Any `NEXT_PUBLIC_*` value | Only non-secret identifiers. Whatever you put here, assume the whole world can read it |
| AI SDK credentials / API keys | Managed by the platform integration; never in code |
| `.env`, `.env.local`, `.env.*` | Gitignored — never pushed |
| `.next/`, `node_modules/`, `.vercel/` | Build artifacts, gitignored |

**What changed in the code to enforce this:** the admin email/password that
were previously hardcoded in `lib/store.ts` (visible to anyone in the JS
bundle) were removed. Admin sign-in now calls `/api/auth`, which verifies
against `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars with a constant-time
comparison and fails closed if they are not configured. The login screen only
displays the non-secret admin identifier.

## 2. Set the environment variables

In Vercel: **Project → Settings → Environment Variables**, add for
Production + Preview + Development:

| Name | Example | Visibility |
|---|---|---|
| `ADMIN_EMAIL` | `you@your-domain.com` | Private (server-only) |
| `ADMIN_PASSWORD` | a long random passphrase (12+ chars) | Private (server-only) |

For local development: `cp .env.example .env.local`, fill the two values.
Never commit `.env.local`.

## 3. Deploy

Option A — Git integration (recommended):
1. Create the repository on github.com: **New repository → name `darksight` → Public → Create** (leave it empty — no README, no .gitignore, no license). Public is safe: every tracked file has been audited for secrets per the checklist in section 1. The assistant's GitHub connection can push commits and open PRs but cannot create repositories, so this one step is manual.
2. In Vercel: **Add New… → Project → Import** the repo.
3. Framework preset auto-detects Next.js; no build settings needed.
4. Add the two env vars from step 2.
5. Click **Deploy**.

Option B — CLI (no GitHub needed):
1. Download the project zip, unzip it, open a terminal in the folder.
2. `npm i -g vercel && vercel login`
3. `vercel link` (create the project when prompted)
4. `vercel env add ADMIN_EMAIL production` and `vercel env add ADMIN_PASSWORD production` (paste values when asked)
5. `vercel --prod`

## 4. Built-in protections you get on Vercel

- `/api/chat` — 20 requests / 5 min / IP, 128 KB payload cap, 8 000-char input cap
- `/api/image` — 6 requests / 5 min / IP, prompt capped at 1 000 chars, size whitelist
- `/api/auth` — 8 KB cap, constant-time credential comparison, fail-closed when unset
- Security headers on every route: HSTS, `X-Frame-Options: DENY`, `nosniff`,
  `strict-origin-when-cross-origin`, `Permissions-Policy` scoped to
  `camera/microphone/display-capture=(self)` (the app's own features) and
  everything else denied
- Rate limits are per serverless instance; for guaranteed global limits,
  back `lib/rate-limit.ts` with Vercel KV later

## 5. Post-deploy sanity check

1. Open the deployed URL → the login screen should show the admin identifier, not any personal email.
2. Admin sign-in with the env-var credentials must succeed; a wrong password must fail.
3. Send a chat message → if AI keys are active you get a cloud reply; otherwise the offline core answers (graceful degradation).
4. View page source / the JS bundle and search for any secret-looking string — you should find none.
