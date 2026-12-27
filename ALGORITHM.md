# DarkSight — Algorithms

A plain-English walkthrough of every algorithm in this project, with
pseudo-code, flow diagrams and file references. Read this alongside the
source; each section links the exact file it describes.

---

## Table of contents

1. [Chat request pipeline (local-first + graceful degradation)](#1-chat-request-pipeline)
2. [Local command interpreter (regex intent cascade)](#2-local-command-interpreter)
3. [Server-side admin authentication (constant-time, fail-closed)](#3-server-side-admin-authentication)
4. [Per-IP fixed-window rate limiter](#4-per-ip-fixed-window-rate-limiter)
5. [Salted password hashing (client demo) + FNV-1a fallback](#5-salted-password-hashing)
6. [Password strength scoring](#6-password-strength-scoring)
7. [Procedural neon art generator (seeded LCG)](#7-procedural-neon-art-generator)
8. [Fuzzy subsequence matcher](#8-fuzzy-subsequence-matcher)
9. [Deterministic pseudo-location hashing](#9-deterministic-pseudo-location-hashing)
10. [Security headers (what each one prevents)](#10-security-headers)

---

## 1. Chat request pipeline

**File:** `lib/ai.ts` → `askDarkSight()`

Every user message is resolved through a three-stage cascade. The design
goal is *graceful degradation* (spec §22): the assistant stays useful even
with no network at all, and fast system commands never pay the cost of a
network round-trip.

```
 user text
     │
     ▼
┌────────────────────┐   handled
│ 1. interpret(text) │──────────────►  local reply + UI effect
│  lib/engine.ts     │                 (open app, timer, calc, …)
└────────┬───────────┘
         │ not handled
         ▼
┌────────────────────┐   res.ok
│ 2. POST /api/chat  │──────────────►  cloud reply (z-ai SDK)
│  rate-limited,     │
│  length-capped     │
└────────┬───────────┘
         │ error / offline / incognito
         ▼
┌────────────────────┐
│ 3. localAnswer()   │──►  offline persona reply + recalled knowledge
└────────────────────┘
```

Pseudo-code:

```
askDarkSight(text, history, settings, name):
    if settings.incognito: forceOffline = true

    # Stage 1 — local commands first (zero latency, no network)
    cmd = interpret(text)
    if cmd.handled: return local(cmd.reply, cmd.effect)

    # Stage 2 — cloud tier (AI engine behind /api/chat)
    if not forceOffline:
        res = POST /api/chat {
            text,                              # capped at 8000 chars server-side
            history: last 12 messages,         # context window
            system: buildSystemPrompt(...),    # persona + mode + length rules
            model: settings.aiModel,
        }
        if res.ok: return cloud(res.reply)

    # Stage 3 — offline core with personality
    recall = last 5 knowledge entries for this user
    return offline(localAnswer(text, {name, personality, recall}))
```

Why this order matters:

| Stage | Latency | Works offline | Can perform UI effects |
|---|---|---|---|
| 1. Local interpreter | ~0 ms | yes | yes |
| 2. Cloud AI | 1–10 s | no | no |
| 3. Offline core | ~0 ms | yes | no |

Incognito mode skips stage 2 entirely, so nothing is sent to any server.

---

## 2. Local command interpreter

**File:** `lib/engine.ts` → `interpret()`, `findApp()`, `safeCalc()`

A deterministic **regex intent cascade**. Intents are checked in priority
order; the first match wins and returns a `CommandResult` containing the
reply plus an `effect` that the UI executes (open an app, start a timer,
add a task, …).

```
input: "set a timer for 25 minutes"
   │
   ├─ remember/recall pattern?          no
   ├─ open|launch|start + app name?     no
   ├─ close|quit|kill + app name?       no
   ├─ screenshot / screen record?       no
   ├─ generate image of …?              no
   ├─ timer for <N> <unit>?             YES → effect {type:'timer', payload:1500}
   ▼ stop
```

Longest-match app resolution (`findApp`): scan the app registry and keep
the **longest** app name found in the text, so `"open file explorer"`
resolves to *File Explorer* rather than a shorter substring. Regex aliases
map colloquial names (`vscode`, `mspaint`, `finder`) to canonical apps.

Natural-language calculator (`safeCalc`) normalizes spoken math before
evaluating:

```
"15% of 430"  →  "15% of 430"
   .replace of/x/plus/minus/times/divided by → operators
   .strip everything except [0-9 + - * / ( ) . % space]
   .replace %  →  /100
   →  15/100 * 430  →  64.5
```

Only a sanitized arithmetic expression survives to evaluation; everything
else is rejected and returns `null` (the message then falls through to the
cloud tier).

---

## 3. Server-side admin authentication

**File:** `app/api/auth/route.ts`

The admin password is a **private secret** that lives only in the
`ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables. Verification is
server-side only, constant-time, and **fails closed**.

```
POST /api/auth { email, password }
        │
        ▼
 content-length ≤ 8 KB?  ──no──► 413
        │ yes
        ▼
 both fields present?    ──no──► 400
        │ yes
        ▼
 env vars configured?    ──no──► 503  (fail-closed: refuse, never fall back)
        │ yes
        ▼
 hashSHA(email) == hashSHA(cfgEmail)   ┐
                                       ├─ AND ──► 200 {ok, role:'admin'}
 hashSHA(password) == hashSHA(cfgPass) ┘         or 401 "Incorrect admin credentials"
```

**Constant-time comparison (`safeEqual`):**

```
safeEqual(a, b):
    ha = SHA256(a)          # 32 bytes, fixed length
    hb = SHA256(b)
    return timingSafeEqual(ha, hb)   # Node.js crypto primitive
```

Naive string comparison (`a === b`) leaks information through *timing*:
the function returns at the first differing character, so an attacker
measuring response times can reconstruct a secret one character at a time.
`timingSafeEqual` always walks the full buffer, making elapsed time
independent of where (or whether) the inputs differ.

The inputs are hashed **before** comparing because `timingSafeEqual`
requires equal-length buffers — and hashing also equalizes length, so a
shorter guess cannot be distinguished by timing either.

**Fail-closed behavior:** if the owner never set the env vars, the endpoint
returns `503` with setup instructions. It never accepts a default
credential — an unconfigured deployment cannot be logged into at all.

---

## 4. Per-IP fixed-window rate limiter

**File:** `lib/rate-limit.ts` → `rateLimit()`, `clientIp()`

Both AI proxy endpoints (`/api/chat`, `/api/image`) are public and forward
requests to paid engines. Each caller gets a **fixed-window quota**:

- `/api/chat` — 20 requests per 5 minutes
- `/api/image` — 6 requests per 5 minutes (image generation is expensive)

```
 rateLimit(key, limit, windowMs)
        │
        ▼
 bucket = map[key]
        │
        ├─ no bucket, or window expired ──► count = 1, reset = now + windowMs
        │                                   return OK
        ├─ count ≥ limit ──► return DENY + retryAfterSec = ceil((reset - now)/1000)
        └─ else ──► count += 1, return OK
```

Key composition: `"<route>:<client-ip>"`, where the client IP comes from
the `x-forwarded-for` header (first hop) with `x-real-ip` as fallback —
the values Vercel's edge injects, so a visitor cannot spoof them.

**Memory-bounded pruning:** buckets older than their window are swept
whenever the map grows past 5,000 entries, so an attacker cycling IPs
cannot grow the map without bound.

```
if map.size > 5000:
    for (key, bucket) in map:
        if now > bucket.reset: delete map[key]
```

**Honest limitation (documented in code):** this limiter is
*per-instance*. On serverless platforms each warm instance keeps its own
counter, so the effective global limit is `limit × instances`. It is
strong enough against casual abuse; for strictly global enforcement, back
it with a shared store (Vercel KV / Upstash).

---

## 5. Salted password hashing

**File:** `lib/security.ts` → `randomSalt()`, `hashPassword()`, `sha256()`

Regular (non-admin) user accounts are local-first: their data lives in the
visitor's own browser, so their credentials are also verified locally.

```
registration / password change:
    salt      = 16 random bytes → 32 hex chars
    passHash  = SHA256("darksight::" + salt + "::" + password)
    store (passHash, salt) — never the password itself

login:
    candidate = SHA256("darksight::" + user.salt + "::" + enteredPassword)
    accept iff candidate === user.passHash
```

Why the salt: without it, equal passwords produce equal hashes, and a
precomputed rainbow table of common passwords would crack them instantly.
With a per-user random salt, identical passwords hash differently, and
rainbow tables are useless — an attacker would have to brute-force each
account from scratch.

**`sha256()` fallback:** WebCrypto's `crypto.subtle` requires a *secure
context*; if it is unavailable, the function falls back to a JS
implementation of **FNV-1a** (two 32-bit rounds, widened and repeated ×4
to fill a 64-hex-char output). This keeps the demo functional on any
context — with the honest caveat, noted in the file header, that
production multi-user deployments should use Argon2id server-side.

**Admin login exception:** the admin account never verifies locally. Its
stored `passHash` is a sentinel string (`"server-verified"`), and the real
check goes through `/api/auth` (algorithm 3). A locally reset admin hash
(created via the in-browser recovery flow) is accepted only because it was
produced by the account owner on that device.

---

## 6. Password strength scoring

**File:** `lib/security.ts` → `passwordStrength()`, `validNewPassword()`

A deterministic rubric that awards one point per satisfied criterion and
maps the total to a level:

```
points:
    +1  length ≥ 8
    +1  length ≥ 12
    +1  contains lowercase AND uppercase
    +1  contains a digit
    +1  contains a non-alphanumeric symbol
    +1  length ≥ 16 AND at least 4 of the above

mapping:
    score ≤ 2 → weak
    score  3  → medium
    score  4  → strong
    score ≥ 5 → unbreakable
```

`validNewPassword()` is the hard gate used at registration: **12+
characters with at least one uppercase, one lowercase, one digit and one
symbol** — every criterion is mandatory, not merely scored.

---

## 7. Procedural neon art generator

**File:** `lib/ai.ts` → `proceduralArt()`

The offline image engine: when the cloud generator is unavailable, the
same prompt deterministically renders the same neon SVG artwork. No
randomness from the environment — the prompt itself is the seed.

```
seed     = prompt + style
h        = 31-multiplier string hash of seed        # a0
rnd()    = LCG:  h = (h * 1664525 + 1013904223) mod 2^32
                  return h / 2^32                       # in [0, 1)

hue      = floor(rnd() * 360)

artwork:
    7 circles   : center (0–1024, 0–1024), radius 120–440,
                  hue offset 0–120 from base, opacity 0.16–0.41
    14 lines    : random endpoints ±350 px from origin,
                  complementary hue (base + 180), opacity 0.25
    backdrop    : dark radial gradient
    gaussian blur filter (stdDeviation 42) applied to the blob group
    2 concentric neon rings (r = 240, r = 168) centered
    → serialized to SVG → base64 data URL
```

The **linear congruential generator** (multiplier 1664525, increment
1013904223, modulus 2³² — the classic Numerical Recipes constants) gives a
uniform, repeatable sequence: `proceduralArt("neon city")` always returns
byte-identical output. Hash quality is irrelevant to security here; it
only needs to spread visually distinct prompts across distinct seeds.

---

## 8. Fuzzy subsequence matcher

**File:** `lib/engine.ts` → `fuzzyScore(query, target)`

Scores how well `query` appears inside `target`, ignoring spaces and case
— used for tolerant matching of user-typed app/command names.

```
fuzzyScore(q, s):
    q, s = lowercase, strip spaces
    if s contains q  →  return 100 − index    # earlier match = higher score
    walk s once, consuming q's characters in order:
        on each match:  qi++, streak++, score += 2 + streak
        on miss:        streak = 0
    if all of q was consumed → return score
    else → 0                              # not a subsequence
```

The **streak bonus** (`2 + streak`) rewards *consecutive* character runs,
so `"spotify"` scores much higher against `"spotify"` variants than a
scattered subsequence like `"spy"` does against `"synergy"`. Returning
`0` for non-subsequences makes it a strict gate: candidates that do not
contain the query in order are never ranked.

---

## 9. Deterministic pseudo-location hashing

**File:** `lib/security.ts` → `pseudoIp()`, `pseudoLocation()`

The demo login history needs a plausible "device location". To keep it
stable for a given browser (the same session should not teleport between
cities), a fake IP is generated once, persisted to `localStorage`, and
mapped through a multiplier hash into a fixed city list:

```
pseudoIp():
    saved = localStorage["darksight-ip"]
    if saved: return saved
    ip = "103.<10–209>.<10–259>.<10–259>"    # 103.0.0.0/8 block
    persist and return

pseudoLocation(ip):
    h = 0
    for ch in ip: h = (h * 31 + ord(ch)) mod 2^32
    return LOCATIONS[h mod 5]
    # Mumbai, Bengaluru, Delhi, Hyderabad, Pune
```

Both are **demo-grade by design** and labeled as such: nothing real is
collected, nothing leaves the browser. The `103.` block is used purely as
a visually plausible dummy range.

---

## 10. Security headers

**File:** `next.config.mjs`

Applied to every route (`/(.*)`):

| Header | Value | Prevents |
|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Protocol-downgrade and cookie theft over plain HTTP (forces HTTPS for 2 years, all subdomains) |
| `X-Frame-Options` | `DENY` | Clickjacking — no other site may embed this app in an iframe |
| `X-Content-Type-Options` | `nosniff` | MIME confusion — browsers must honor the declared `Content-Type`, not guess |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Leaking full URLs (with query strings) to third-party sites via the `Referer` header |
| `Permissions-Policy` | `camera/mic/display-capture=(self), geolocation/payment/usb=()` | Other origins using this browser's sensors; only the app's own pages may use camera, mic and screen capture |
| `X-DNS-Prefetch-Control` | `off` | Background DNS lookups that leak which third-party hosts the page references |

`Permissions-Policy` deliberately keeps `microphone=(self)` and
`display-capture=(self)` — the voice (Web Speech) and screen tools
features need them — while denying everything else.

---

## Cross-cutting guarantees

Putting the pieces together, a public deployment guarantees:

1. **No secret ever reaches the browser.** Admin credentials are
   environment variables read only inside `/api/auth` (algorithm 3);
   the client bundle ships only the non-secret identifier.
2. **Unconfigured deployments cannot be entered.** Missing env vars ⇒
   HTTP 503 on every login attempt (fail-closed).
3. **Paid engines are quota-protected.** Both AI proxies enforce per-IP
   fixed windows plus payload caps (algorithm 4).
4. **Users own their data.** All user state persists to that visitor's
   `localStorage` (`lib/store.ts`, Zustand `persist`); the server stores
   nothing about users.
5. **Everything degrades gracefully.** No network still yields a working
   assistant: local commands, offline core and procedural art
   (algorithms 1, 2, 7).
