# Master prompt: RBT coin community page (separate site + small additions to Review Booster)

Paste everything below the line into a Claude Code session opened in `/home/root509/rating`.

---

## Goal

Build a **separate, single-page coin community website** for **RBT (Review Booster Token, BNB Smart Chain)**, like the landing pages crypto communities share on Telegram. Mostly picture, very few words. It shows **live burn updates**, a **Join / Not now** form, and a **Telegram** button. The admin of Review Booster sees how many people joined, said "not now", and tapped Telegram.

There are three deliverables:

1. **New standalone repo** `/home/root509/rbt-coin` (its own `git init`): static site, no database, no secrets.
2. **Additive changes in `/home/root509/rating`** (the Review Booster app): two public API routes, one model, one admin page, one settings entry.
3. **Coin logo set**: an original gold "RB" coin (SVG + PNG sizes + Telegram preview image).

## Hard rules (do not break)

- **Ratings and feedback code must not change.** Everything here is additive.
- Everything is **optional and off by default**. The coin page and its API do nothing until the admin turns the switch on.
- **Never show fake numbers.** The RBT contract is **not deployed yet** and the repo has **no token contract**. When `config.configured` is false, the API returns `launched:false` and the page shows "Launching soon" with the Join form still working.
- **Never write secrets** (GitHub token, wallet keys, `.env`) into files or commits. The coin repo holds no secrets.
- Logo must be **original**. Do not copy Doge, Shib, Bitcoin or any other brand.
- No promises of price, profit or returns anywhere. Include one small line: "Not financial advice. Crypto is risky."
- Respect the existing admin switch `legalOk` (Admin → Token): when the network is real (`bsc`) and `legalOk` is off, the public API reports `launched:false`.
- AGENTS.md says this Next.js (16.4.6) differs from training data. **Read the relevant guide in `node_modules/next/dist/docs/` before writing any Next.js code** (route handlers, caching, `revalidate`).
- Commit only when asked. Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Push only when asked, using a one-off auth header, never writing the token to a file.
- Process safety: start dev servers with PID files, kill by PID (never `pkill -f "next dev"`), and stop the DB and server after testing.
- Don't run long test chains the user didn't ask for. Ask first. The tests listed under "Testing" below are requested.

## What already exists in the main app (read, don't rewrite)

- `lib/token.js`: `tokenConfig()` (network, token address, `configured`, `legalOk`, `canBurn`), `getTokenStatus()` (on-chain `supply`, `burned = INITIAL_SUPPLY - supply`, `symbol`), `explorerTx(c, hash)`, `INITIAL_SUPPLY = 1_000_000_000`, networks `local` / `bsc-testnet` / `bsc`.
- `models/TokenBurn.js`: one doc per IST day: `_id "YYYY-MM-DD"`, `ratings`, `tokens`, `status` (`pending|sent|confirmed|failed|skipped`), `txHash`, `blockNumber`.
- `lib/tokenSettings.js`: admin switches stored in `AppSetting` (id `token`), cached with tag `token-settings`.
- `lib/rateLimit.js`: `rateLimit(key, {limit, windowMs})`, `getClientIp`, `hashIp`.
- Admin layout: `app/app/admin/layout.jsx` (nav links array), token page `app/app/admin/token/page.jsx` (uses `requirePageRole("admin")`, `card` from `components/ui`), admin API under `app/api/admin/`.
- `vercel.json` has one daily cron. **Do not add crons.**

## Part A: Main app additions (`/home/root509/rating`)

### A1. Model `models/CoinInterest.js`
Fields: `who` (HMAC hash of IP plus a random device id the page sends; unique), `choice` (`"join" | "not_join"`), `name` (optional, max 40 chars, trimmed, plain text), `telegramClicks` (Number, default 0), timestamps. One document per device. A new choice replaces the old one. **No email, no wallet, no raw IP stored.**

### A2. Settings
Store in `AppSetting` (id `coin`): `enabled` (bool, default false), `telegramUrl` (string, must start with `https://t.me/` or `https://telegram.me/`, validated), `origin` (the coin site's origin used for CORS, validated as a URL origin). Read through a small cached helper (like `lib/tokenSettings.js`) with a tag, and revalidate the tag when admin saves.

### A3. Public read API `GET /api/public/coin`
- When `enabled` is false: return `{ enabled:false }`.
- Otherwise return JSON: `{ enabled, launched, symbol:"RBT", network, supply, burned, burnedPct, telegramUrl, burns:[{day, ratings, tokens, txUrl}] (last 14 confirmed days) , updatedAt }`.
- `launched` is true only when `tokenConfig().configured` is true, the chain read succeeded, and (if network is real) `legalOk` is true.
- Data source: `TokenBurn` plus on-chain `totalSupply` through the existing helpers. **Cache about 60 seconds** (`unstable_cache` or route `revalidate`, per the Next docs), so Telegram traffic can't hammer the DB or the RPC. A chain-read error must not be cached, and the API must still answer with `launched:false` plus the DB burn history.
- CORS: `Access-Control-Allow-Origin` set to the saved `origin` only (no `*`), `GET, OPTIONS`.

### A4. Public write API `POST /api/public/coin/join` and `POST /api/public/coin/click`
- `join`: body `{ choice, name?, device }`. Validate strictly. Rate-limit with `rateLimit` (e.g. 10 per hour per IP hash). Upsert on `who`. Return `{ ok:true, choice, telegramUrl }` (telegramUrl only when choice is `join`).
- `click`: body `{ device }`. Increment `telegramClicks` for that device (only if it exists and chose join). Rate-limited.
- Both do nothing and return 404 when `enabled` is false. CORS as above, including `OPTIONS` preflight.
- Never log names or IPs.

### A5. Admin page `app/app/admin/coin/page.jsx` + admin API
- Add `{ href: "/app/admin/coin", label: "Coin" }` to the admin nav.
- Show: total **Joined**, **Not now**, **Telegram opened**, last 7 days per day, latest 20 names (with date), and a CSV-free simple table.
- Controls: switch "Coin page on/off", Telegram link field, coin-site origin field, Save. Validate server-side, `requirePageRole("admin")` / the admin API role check used by the other admin routes.
- Show the live API URL the coin site should call, with a Copy button.

## Part B: Coin site (`/home/root509/rbt-coin`, new repo)

Plain static files: `index.html`, `style.css`, `app.js`, `assets/`, `README.md`, `vercel.json` (clean URLs, cache headers for assets), `.gitignore`. No build step, no framework, no dependencies. **One config line** at the top of `app.js`: `const API = "https://YOUR-MAIN-APP-DOMAIN"` (documented in the README).

Page, top to bottom, mobile-first (most visitors arrive from Telegram on a phone):

1. **Hero:** big rotating gold coin (CSS 3D or SVG animation; respect `prefers-reduced-motion`), the name "RBT", one short line.
2. **Live numbers:** Total burned, Supply left, Last burn. They refresh every 60 s with a gentle count-up. If `launched` is false: show "Launching soon" instead of numbers (no zeros posing as data).
3. **Burn feed:** last 5 burns (date, tokens, "verify" link to BscScan). Hidden while not launched.
4. **Join form:** optional name field and two big buttons, **"Join the community"** and **"Not now"**. On Join, show a thank-you and the big **Telegram** button (the app returns the link). Calls `click` when Telegram is tapped. Device id is a random value kept in `localStorage`. Handle offline, error and double-tap states.
5. **Footer:** "Not financial advice. Crypto is risky." plus the contract link once launched.

Style: dark background, gold accents, large type, very few words. Include `<meta>` for Open Graph and Twitter cards (title, short description, `assets/og.png` 1200×630) so Telegram shows a preview card. Add a favicon and a theme colour. Accessible: labels, focus rings, contrast, button targets of at least 48px.

## Part C: Logo set (`rbt-coin/assets/`)

Original design: a gold coin with an embossed **"RB"** mark and a small star or flame, rim detail and a soft highlight. Deliver:
- `coin.svg` (the master vector)
- `coin-256.png`, `coin-512.png`, `coin-1024.png` (transparent background; the 256 and 512 are the sizes used for BscScan, CoinGecko and wallet submissions)
- `og.png` (1200×630, coin centred on the dark background, with "RBT")
- `favicon.png`

Note in the README: a token logo is **not** stored in the contract. It must be submitted after deployment to BscScan, CoinGecko, CoinMarketCap, PancakeSwap and Trust Wallet.

## Testing (requested)

Use the scratchpad dir for temp files. Local DB with `node scripts/dev-db.mjs`, dev server on port 3111 started with a PID file.
1. `next build` passes in the main app.
2. API, disabled: `GET /api/public/coin` returns `{enabled:false}`; `join` returns 404.
3. API, enabled, not launched: `launched:false`; no numbers invented.
4. Join twice from one device → one record; change `join` to `not_join` → the count moves; bad `choice`, a 500-character name and bad Telegram URLs are rejected; rate limit triggers.
5. CORS: allowed origin works, another origin gets no allow header, `OPTIONS` preflight is answered.
6. Admin page: counts match the data; non-admin gets redirected; settings validation works.
7. Coin site: serve it with a static server, open it in headless Chrome at a 390px viewport, check the "Launching soon" state, the form flow, and that the Telegram button appears only after Join. Check there is no horizontal scroll.
8. Existing flows still work: the rating page and the admin Token page return 200.

## Finish

Report what was built, what was tested and what was not (real phone, real deployed contract, real Telegram preview card). Do **not** commit or push until asked. When the user asks, commit each repo separately. For the new repo the user must first create an empty GitHub repo and give its name.

## Out of scope (offer as follow-ups, do not do now)

- Writing and deploying the RBT token contract and the 50% team-lock contract (start on the BNB test network).
- Submitting the logo to BscScan, CoinGecko, CoinMarketCap and Trust Wallet after deployment.
- Legal review of the token launch (Lawyer & CA approval is already tracked by the `legalOk` switch).
