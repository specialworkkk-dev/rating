# BILLIONAIRE.md: my master plan (Review Booster + RBT coin)

This file is my one place to see **what is done, what I do next, and what comes later.**
Tick the boxes as I go: change `[ ]` to `[x]`.

**Honest note first.** Nobody can promise a billion. This plan builds the
real things that make a big business possible: **many paying shops**, a
**trusted product**, and a **coin with real, checkable activity** (every burn
comes from a real customer rating). The coin only has value if the business
behind it grows. So **shops come first, coin second.**

**Never put in this file:** passwords, private keys, recovery phrases, GitHub tokens.

---

## 1. Where I am today

| Thing | Status | Address / place |
|---|---|---|
| Review Booster app (shops, QR rating, offers, add-ons) | Live | https://rating-flax-delta.vercel.app |
| Coin community page (picture, Join / Not now, Telegram) | Deployed, **waiting to be switched on** | https://coin-three-phi.vercel.app |
| Coin page code | Pushed to GitHub | github.com/specialworkkk-dev/coin |
| Coin API + Admin → Coin | Deployed in the live app, **off by default** | Admin → Coin |
| Token contracts (token + 50% team lock) | Written and tested, **not deployed** | `token/` folder in the rating repo |
| Launch guide | Written | `token/LAUNCH.md` |
| Real coin on BNB network | **Not launched** | |

---

## 2. Do these NOW (about 15 minutes): switch the coin page on

### Step A: Make the Telegram group
- [ ] Open Telegram → New Group (or New Channel).
- [ ] Give it the name **Review Booster Token (RBT)**.
- [ ] Settings → make it **Public**, pick a link name, copy the link. It looks like `https://t.me/yourname`.
- [ ] Pin a first message: what RBT is, in two lines, with **no price promise**.

### Step B: Turn the page on in my live app
- [ ] Open https://rating-flax-delta.vercel.app/app/admin/coin and log in as admin.
- [ ] **Telegram link:** paste the link from Step A.
- [ ] **Coin site address:** type `https://coin-three-phi.vercel.app` (no `/` at the end).
- [ ] Switch **Coin page on** ON, then click **Save**. You should see "Saved."

### Step C: Check it on my phone
- [ ] Open https://coin-three-phi.vercel.app. It should say **Launching soon** (no numbers yet. That is correct, because the coin doesn't exist yet).
- [ ] Tap **Join the community**. The **Telegram** button should appear.
- [ ] Tap Telegram. It should open my group.
- [ ] Back in Admin → Coin: **Joined = 1**, **Telegram opened = 1**.
- [ ] Share the coin site link in the Telegram group. Check the **preview card** shows the gold coin picture.
  If the picture doesn't show, paste the link into Telegram's `@WebpageBot` to refresh it.

### Step C2: Try the celebrations and updates
- [ ] Admin → Coin → **Celebrations**: type a title and message, click **Preview** on each of the 5 (treasure box, fireworks, coin rain, rocket, burn flames).
- [ ] Open the coin site on my phone, then click **▶ Play for everyone**. The celebration should appear on my phone within about 15 seconds.
- [ ] Admin → Coin → **Updates**: post one News, one Event (with a date, it shows a countdown) and one Banner. They show on the coin page within a minute.
- [ ] Use celebrations for real moments only: a new burn, the testnet / mainnet launch, a listing, a member milestone. Never promise a price in the message.

### Step D: Safety clean-up
- [ ] On GitHub → Settings → Developer settings → Fine-grained tokens: **delete the old tokens** (`rating1234567` and the others). They have been pasted in chat many times. Make a new one only when I need to push again.
- [ ] Turn on **2FA** on Vercel and GitHub (Vercel is already asking).

---

## 3. Phase 1: Get the community and shops growing (start now, runs for months)

The coin page can be live before the coin exists. Use this time to build real users.

### 3.1 Shops (the money engine)
- [ ] Visit 10 shops near me with a printed QR poster. Show the live demo on my phone.
- [ ] Offer **30 days free** to the first 10 shops, in return for a short testimonial.
- [ ] Write down which shop type says yes fastest (salon, restaurant, clinic, kirana). Focus there.
- [ ] Get to **50 paying shops**, then **200**, then **1,000**. Each rating they get is a real burn later.
- [ ] Sell the add-ons: **Offers**, **Shop page** (₹149), **Spin & Win** (₹99), **Template packs** (₹99 each).
- [ ] Ask every happy shop for a phone video: "I got X new reviews this month."

### 3.2 Community (Telegram, Instagram, WhatsApp)
- [ ] Post 3 times a week in the group: a shop win, a screenshot (with permission), a product tip.
- [ ] Never promise a price. Never write "will go up", "moon", "100x", "guaranteed".
- [ ] Add moderators. Set group rules: no spam, no scam links, no price talk.
- [ ] Pin the warning: "Admins never DM first. Never share your seed phrase."
- [ ] Watch **Admin → Coin** weekly: how many joined, how many opened Telegram.

### 3.3 Trust (this is what makes a coin last)
- [ ] Write the **public token document** (one page): the 50 / 30 / 20 split, the team lock dates, the burn rule, all addresses, and "no price promise".
- [ ] Publish the team's real names / company, so people can trust who is behind it.
- [ ] Keep the **About** page on the coin site updated as things become real.

---

## 4. Phase 2: Legal and money groundwork (before ANY real money)

Do **not** skip this. This is the step that protects me.

- [ ] Meet a **lawyer** and a **CA** (chartered accountant). Show them `token/LAUNCH.md`. Ask:
  - Who should own the token: me or a company?
  - Tax on crypto in India (30% tax and 1% TDS) and how to report it.
  - Do I need to register with **FIU-IND** (anti-money-laundering)?
  - Is the 50% team allocation and selling it slowly allowed? How do I report it?
  - Is the **owner discount for holding RBT** allowed? (GST / consumer law.)
  - Is the **Join form** and the community page OK for India?
- [ ] Get their **OK in writing**. Keep it.
- [ ] Decide the company / legal structure.
- [ ] Open a business bank account and set up accounting for crypto income.
- [ ] **Budget:**
  - [ ] BNB for fees (small, but check the day's fees).
  - [ ] BNB to put in the PancakeSwap pool. This sets the starting price and **is at risk**. Only use money I can afford to lose.

---

## 5. Phase 3: Test the coin with fake money (free, BNB TEST network)

Detailed commands are in `token/LAUNCH.md` (Steps 1 to 4). Short version:

### 5.1 Make 5 wallets (MetaMask), each on its own
| Wallet | Job | Key lives |
|---|---|---|
| Deployer | Pays fees to create contracts | Only on my computer while deploying |
| Team | Gets my 50% as it unlocks | Hardware wallet (Ledger / Trezor) is best. Never on a server |
| Liquidity | Holds 30%, adds it to PancakeSwap | My MetaMask |
| Burn reserve (cold) | Holds the 20% burn pool | MetaMask or hardware. Never on a server |
| Burn (hot) | Burns tokens each night | The only key that goes on Vercel. Keep just 1 to 2 months of burns in it |

- [ ] Write each **recovery phrase on paper**, offline. **Never** type it in chat, email or screenshots. **Never send me a key.**

### 5.2 Deploy to the test network
- [ ] Add **BNB Smart Chain Testnet** in MetaMask. Get free test BNB from the official faucet.
- [ ] Create `token/.env` (never uploaded to GitHub) with the wallet addresses. Fill it from `token/.env.example`.
- [ ] `cd token && npm install && npm test` (every test must pass).
- [ ] `npm run deploy:testnet`. Note the **token address** and **team-lock address** it prints.
- [ ] Run the two `npx hardhat verify ...` commands it prints.
- [ ] From the burn reserve, send a little test RBT and test BNB to the hot burn wallet.

### 5.3 Connect the live app to the test coin
Most of it is typed in **Admin → Token → Token settings** now, with no redeploy:
- [ ] **Network** = BNB test network
- [ ] **Token contract address** and **Team lock contract address** (from the deploy)
- [ ] **Liquidity wallet** and **Burn reserve wallet** (public addresses)
- [ ] **First burn day** = a date a day or two ahead
- [ ] **RBT burned per rating** = `10`
- [ ] Click **Save token settings**
- [ ] The only secret goes in Vercel → project **rating** → Settings → Environment Variables, type **Secret**: `TOKEN_BURN_WALLET_KEY` (the hot burn wallet's key). It is never typed into the admin screen. **Redeploy once** after adding it.
- [ ] Open **Admin → Token**: supply, team lock and wallets should show, with no problems.
- [ ] Press **Run burn now**, or wait for the night. Check the burn on testnet.bscscan.com.
- [ ] Open https://coin-three-phi.vercel.app. **Live numbers should appear** (marked as test), with burn links.

### 5.4 Tell the shop owners
- [ ] Admin → Token → Switches → turn on **Owners told**.
- [ ] Every owner is asked to accept the updated Terms. Check Admin → Shops for "terms not agreed" and follow up.
- [ ] Customers see **nothing** about the token. Keep it that way.

---

## 6. Phase 4: The real launch (real money, only after Phase 2 is done)

Everything below needs the lawyer and CA's written OK.

- [ ] Put the real Deployer wallet in `token/.env` and add `LEGAL_OK=yes`, `CONFIRM_MAINNET=yes`.
- [ ] Put real BNB in the Deployer wallet for fees.
- [ ] `npm run deploy:mainnet`, then run both `verify` commands.
- [ ] **Check on bscscan.com before anything else:**
  - [ ] Total supply is exactly 1,000,000,000.
  - [ ] Team wallet has 50 lakh, the TeamVesting contract has 49.5 crore.
  - [ ] Liquidity wallet has 30%, burn reserve has 20%.
- [ ] **Empty the Deployer wallet.** It must hold no RBT.
- [ ] **PancakeSwap pool:** connect the Liquidity wallet, Add liquidity, choose BNB and paste the **RBT contract address** (never pick by name, because fake copies exist).
  - Starting price = BNB added ÷ RBT added. Decide this number carefully with the CA.
- [ ] **Lock the LP tokens** with a well-known public locker. Publish the lock link.
- [ ] Type the pool address into Admin → Token → Token settings → PancakeSwap pool address.
- [ ] Admin → Token → Token settings: Network = **BNB Smart Chain (real money)** (type `REAL NETWORK` to confirm), the real addresses, and First burn day = launch day. In Vercel, replace the secret `TOKEN_BURN_WALLET_KEY` with the real hot burn wallet key.
- [ ] Admin → Token → Switches: **Owners told** stays ON, and turn on **Lawyer & CA approved** only with their written OK.
- [ ] Fund the hot burn wallet with 1 to 2 months of burns, plus a little BNB.
- [ ] **Redeploy once** (for the new burn key). Admin → Token must say "BNB Smart Chain (real money)" with no problems.
- [ ] Coin site: add the **contract address and BscScan link** (the API shows it once launched). Update the About page, since the coin split is no longer a plan.

### 6.1 Make the coin look proper everywhere (logo submissions)
The logo files are in `coin/assets/` (256 and 512 PNG). A logo is **not** stored in the contract. Submit it after launch:
- [ ] **BscScan:** token info update (with the contract address).
- [ ] **Trust Wallet** assets repo (needs a pull request, with the logo and info).
- [ ] **PancakeSwap** token list.
- [ ] **CoinGecko** listing request.
- [ ] **CoinMarketCap** listing request.
  (Each wants a working website, a real community and the contract address. The coin site and Telegram group cover this.)

---

## 7. Every week and month after launch

- [ ] **Admin → Token:** if the burn wallet has fewer than 14 days of burns, top it up from the reserve.
- [ ] If gas shows "Low", add a little BNB to the burn wallet.
- [ ] A day marked **"Check BscScan"** means a crash happened mid-burn. Open the burn wallet on BscScan and confirm the burn happened once.
- [ ] **Missed days:** if Admin → Token shows “Day X was missed and is outside the automatic window” (the nightly job goes back 60 days, 7 days per night), press **Burn this day now** or **Skip** for each. Nothing is dropped silently.
- [ ] **Milestones (optional):** Admin → Coin → *Milestones*: set goals like “1,00,000 scans, all shops together”, a celebration and a FIXED bonus burn to announce. It only decides when the celebration plays; nothing is burned automatically. After the milestone, burn the bonus yourself from the burn wallet and paste the BscScan link as proof. Keep the wording plain: no price, profit or return promises (same lawyer/CA check as the rest of the coin page).
- [ ] **Telegram cards (optional):** Admin → Coin → *Cards for Telegram* makes picture cards (news, burn report, milestone, event…). Downloading works at once. To post from the admin page: (1) in Telegram, open **@BotFather**, send `/newbot`, copy the token; (2) in your channel → Administrators → Add Administrator → the bot, with only **Post messages**; (3) in Vercel → Settings → Environment Variables add `TELEGRAM_BOT_TOKEN`, then redeploy; (4) in the card maker, type the channel name (`@YourChannel`) and press Save channel. Never share the token in chat or put it in the code. If it leaks, revoke it in @BotFather (`/revoke`). Cards refuse words that promise a price or profit.
- [ ] To stop burning at once: Admin → Token → **Pause daily burns**.
- [ ] Download the database backup weekly (Admin → Services).
- [ ] **Team tokens:** after the 6-month cliff, release unlocked tokens from the TeamVesting contract (BscScan → Write Contract → `release`). Sell **slowly**, in small amounts. Keep records for the CA.
- [ ] Post the monthly numbers in Telegram: shops, ratings, tokens burned (with links).
- [ ] Reply to the community every day. A silent group dies.

---

## 8. Future features to build (ask me to build any of these)

**For shop owners (this is what makes the money)**
- [ ] Five new poster types: menu / price list, big price tag, countdown, collage / before-after, move-things-yourself.
- [ ] Notification banner picture (`pushImageUrl`) so a push shows the offer picture.
- [ ] Customer list with visit history.
- [ ] Owner push reminders (e.g. "Send an offer today").
- [ ] Translate the rest of the owner screens into Hindi and Gujarati (ratings, messages, shop page editor, prize check, banner editor). Get a native speaker to review all the translations.
- [ ] Meta (Instagram / Facebook) direct posting (needs Meta app review).
- [ ] A real-phone test of the whole owner flow, and real push notifications.

**For the coin**
- [ ] Live burn chart on the coin page (burns per day).
- [ ] "Burn counter" widget the Telegram bot can post every day (a bot that announces each burn with the BscScan link).
- [ ] Translate the coin page into Hindi and Gujarati.
- [ ] A public "proof" page: all wallets and lock dates in one place.
- [ ] Owner discount for holding RBT (already built; needs lawyer OK, then turn it on).

**Business growth**
- [ ] Referral plan: a shop that brings another shop gets a month free.
- [ ] Agency / reseller plan: people who sell to 20+ shops get a share.
- [ ] More cities and languages.
- [ ] Better speed and uptime monitoring (a free uptime monitor can call `/api/health` every 5 minutes).

---

## 9. House-keeping (small but important)

- [ ] The branch `feature/rbt-holder-discount` still exists on GitHub. Merge or delete it.
- [ ] The holder-discount feature was merged earlier but never fully reviewed. Test it on the test network before turning it on.
- [ ] Add `NEXT_PUBLIC_SITE_URL=https://rating-flax-delta.vercel.app` in Vercel if it isn't set (so links in emails and QR codes are right).
- [ ] Buy a real domain (for the app and a separate one for the coin, e.g. `rbtcoin.com`). Then update: Vercel Domains, Admin → Coin "Coin site address", the `API` line and preview image tags in the coin repo.
- [ ] Keep Vercel on the free plan only while small. Upgrade before the shop count makes the app slow.
- [ ] Keep MongoDB backups. Test a restore once.

---

## 10. Never do this (it can ruin everything)

- Never put the **Team**, **Deployer** or **Reserve** keys on a server, in GitHub, or in a chat. Only the hot burn key goes on Vercel.
- Never promise anyone that RBT's price will rise or that they will earn money.
- Never mention RBT on the customer rating page, or link any reward to ratings or reviews. Google treats that as paid reviews and can block a shop's reviews.
- Never launch on the real network before the lawyer and CA have said OK in writing.
- Never pick a token on PancakeSwap by name. Always use the contract address.
- Never send DMs first from the admin account. Scammers do, and the community learns to distrust that.
- Never skip testing on the test network first.

---

## 11. My weekly 10-minute check

1. Admin → Shops: new shops this week? Anyone unpaid or "terms not agreed"?
2. Admin → Coin: how many joined? How many opened Telegram?
3. Admin → Token: burn wallet balance, gas, last burn OK?
4. Telegram group: unanswered questions?
5. One thing I did this week to get **one more paying shop.**

---

## 12. Important addresses (public, safe to keep here)

| What | Address |
|---|---|
| Live app | https://rating-flax-delta.vercel.app |
| Admin → Coin | https://rating-flax-delta.vercel.app/app/admin/coin |
| Admin → Token | https://rating-flax-delta.vercel.app/app/admin/token |
| Coin site | https://coin-three-phi.vercel.app |
| App code | https://github.com/specialworkkk-dev/rating |
| Coin site code | https://github.com/specialworkkk-dev/coin |
| Telegram group | (add the link after Step A) |
| Token contract (test) | (add after deploy) |
| Token contract (real) | (add after deploy) |
| TeamVesting (real) | (add after deploy) |
| PancakeSwap pool | (add after the pool is made) |
| LP lock link | (add after locking) |

Detailed command-by-command guide: `token/LAUNCH.md`.
