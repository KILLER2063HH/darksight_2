# DarkSight (DS-Ω)

A Tier-1 autonomous desktop assistant concept, implemented as a working
local-first web app per the 25-section "DarkSight — System Specification":
floating orb (Canvas particle engine), command bar / chat with cloud AI +
offline fallback, image generation, screen tools, Mod Menu radial wheel,
command palette, voice (Web Speech), Admin Panel, User Panel, password
recovery, first-launch onboarding, and the Neon Noir design language.

Built with **Next.js 14 + TypeScript + Zustand**, persisting all user data in
the visitor's own browser (`localStorage`) — nothing about users is stored
server-side.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                  # http://localhost:3000
```

## Deploy to Vercel

See [DEPLOY.md](./DEPLOY.md) — it includes the full **public vs private**
checklist (what may be published vs what must stay in environment variables)
and the exact deploy steps.

## Algorithms

See [ALGORITHM.md](./ALGORITHM.md) — every algorithm in the codebase
(chat pipeline, command interpreter, constant-time auth, rate limiter,
password hashing, procedural art generator, fuzzy matcher) explained with
pseudo-code and flow diagrams.

## Security model (short version)

| | |
|---|---|
| **Public** (committed, visible to visitors) | All source code, UI, demo logic; `NEXT_PUBLIC_*` env values; each visitor's own localStorage data stays in their browser |
| **Private** (environment variables only) | `ADMIN_EMAIL`, `ADMIN_PASSWORD` (server-side admin verification via `/api/auth`, constant-time, fail-closed); any platform API keys; `.env*` files (gitignored) |
| **Abuse protection** | `/api/chat` and `/api/image` are per-IP rate-limited (20 / 6 per 5 min) with payload caps, since they proxy paid engines |
| **Headers** | HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, scoped `Permissions-Policy` |

> Note: authentication in this build remains a local-first demo (salted
> SHA-256 in the browser). For a production multi-user deployment, move
> auth fully server-side with Argon2id and real session cookies.
