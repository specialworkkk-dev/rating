# Review Booster Token (RBT): launch guide

From nothing to a live token on PancakeSwap, step by step. **Do the steps in
order.** Steps 1–4 use the free BNB *test* network (fake money). Step 5 onwards
is real money and only happens after Step 0.

**The token**

- **Name and network:** Review Booster Token (RBT), on BNB Smart Chain (BEP-20).
- **Supply:** 100 crore (1,000,000,000), all created once. No one can ever create more.
- **50% team:** **50 lakh** go straight to the Team wallet at launch. The other **49.5 crore** go into a public time-lock contract (TeamVesting): nothing unlocks for 6 months, then a quarter unlocks at once and the rest steadily until month 24.
- **30% liquidity:** for the PancakeSwap pool.
- **20% burn pool:** burned at 10 RBT per real customer rating, once a day.

---

## Step 0: before any real money (you)

1. **Lawyer and CA.** Show them this plan. Ask about:
   - who should own the token (you or a company);
   - the 30% tax and 1% TDS on crypto;
   - registering with FIU-IND (anti-money-laundering);
   - whether selling team tokens over time is allowed, and how to report it.

   Keep their written OK.
2. **Write the public token document.** It should state:
   - the 50/30/20 split and all contract addresses, including "Team: 50 lakh free at launch, 49.5 crore locked";
   - the team lock dates;
   - the burn rule ("10 RBT per real rating, daily, from the burn pool");
   - **no promise of any price**.
3. **Budget for the launch.** You need:
   - **BNB for transaction fees:** small, often well under 0.05 BNB in total, but check the fees on the day;
   - **the BNB you will put into the PancakeSwap pool next to the 30%.** That BNB sets the starting price and is at risk.

## Step 1: make the wallets (you, in MetaMask)

Create **five** separate wallets. Write each **secret recovery phrase on paper**
and keep it offline. **Never** paste a phrase or private key into a chat, an
email or a screenshot.

| Wallet | What it does | Where its key lives |
|---|---|---|
| **Deployer** | Pays the fees to create the contracts; ends up holding nothing | Only on your computer, only while deploying |
| **Team** | Receives your 50% as it unlocks | Best on a hardware wallet (Ledger/Trezor). Never on a server |
| **Liquidity** | Holds the 30%, then adds it to PancakeSwap | Your MetaMask |
| **Burn reserve (cold)** | Receives the 20% at creation; you top up the burn wallet from it | Your MetaMask or a hardware wallet. Never on a server |
| **Burn (hot)** | Burns the tokens each night | **The only key on the server** (Vercel). Keep just 1–2 months of burns in it |

Why the reserve: if the server were ever hacked, only what's in the hot burn
wallet could be taken, not all 20 crore.

## Step 2: try everything on the test network (you + this code)

1. In MetaMask, add **BNB Smart Chain Testnet**. The admin Token page's "Switch network" button does this.
2. Get free **test BNB** for the Deployer and Burn wallets from the official BNB Chain testnet faucet (search "BNB Chain testnet faucet").
3. Create the file `token/.env` (it's never uploaded to GitHub):

   ```
   DEPLOYER_KEY=0x...            # Deployer wallet private key (testnet use)
   TEAM_WALLET=0x...
   TEAM_UNLOCKED_NOW=5000000     # 50 lakh free at launch (0 = all locked)
   LIQUIDITY_WALLET=0x...
   BURN_WALLET=0x...             # the burn RESERVE (cold) wallet's address
   VEST_CLIFF_MONTHS=6
   VEST_MONTHS=24
   ETHERSCAN_API_KEY=...         # free key from etherscan.io (works for BscScan)
   ```

4. In a terminal, run `cd token && npm install && npm test`. All tests must pass.
5. Then run `npm run deploy:testnet`. It prints the token address, the team lock address and two `npx hardhat verify ...` commands.
6. Run both verify commands. The contract code is then public and readable on testnet.bscscan.com.
7. From the burn reserve wallet, **send a small amount of RBT to the hot burn wallet** (for example 1,00,000), plus a little test BNB for fees.

## Step 3: connect the app on the test network (you, in the Admin → Token page)

Most of these are typed in the admin screen now. **No redeploy is needed** and no environment variable is needed, except for the burn wallet's private key.

1. Open **Admin → Token → Token settings** and fill in:

   | Box | What to put |
   |---|---|
   | Network | **BNB test network** |
   | Token contract address | printed by the deploy |
   | Team lock contract address | printed by the deploy |
   | Liquidity wallet | the Liquidity wallet's address |
   | Burn reserve wallet (cold) | the reserve wallet's address |
   | First burn day | the first day to burn (a date) |
   | RBT burned per rating | `10` |
   | Owner discount levels | optional; the standard levels are 10,000 RBT → 10% and 50,000 RBT → 25% |

   Click **Save token settings**. Every change is logged with your email and the time.

2. **The burn wallet's private key stays in Vercel only.** Vercel → Settings → Environment Variables, type **Secret**:

   ```
   TOKEN_BURN_WALLET_KEY=0x...          (hot burn wallet private key)
   ```

   It is never typed into the admin screen and never stored in the database. After adding it, redeploy once. The Token page then shows "Burn wallet key: ✓ set in Vercel".

   (Older setups can still use environment variables for everything else: `TOKEN_NETWORK`, `TOKEN_ADDRESS`, `TOKEN_VESTING_ADDRESS`, `TOKEN_LIQUIDITY_WALLET`, `TOKEN_BURN_RESERVE_WALLET`, `TOKEN_LP_PAIR`, `TOKEN_BURN_START`, `TOKEN_BURN_PER_RATING`, `TOKEN_MAX_BURN_PER_DAY`, `TOKEN_DISCOUNT_TIERS`, `TOKEN_RPC_URL`. A value typed in the admin screen wins; a box left empty uses the Vercel value.)

3. Open **Admin → Token**. You should see the supply, the team lock and the wallets.
4. The night after the first burn day, the first burn runs by itself. You can also press **Run burn now**.
5. Click the transaction links and check each burn on testnet.bscscan.com.

## Step 4: tell the shop owners (still before mainnet)

1. In **Admin → Token → Switches**, turn on **"Owners told"**. It takes effect at once, with no redeploy.
2. The Terms of Service now include a "Review Booster Token" section. **Every owner is asked to agree again** on their dashboard.
3. The admin Shops list shows "terms not agreed" until each owner has agreed.

Customers see nothing: no token wording anywhere on the rating pages.

### Optional: owner discount, "hold RBT, pay less" (test it now on the test network)

Shop owners who hold RBT in their own wallet get a discount on the **base plan** (not on Offers). The app only *reads* their balance; nobody pays in RBT and no price for RBT is needed.

1. **Before deploying the app:** run `npm run migrate` (against production too). It adds the index that lets one wallet link to one shop only.
2. Optional, in **Admin → Token → Token settings → Owner discount levels**: for example hold 10,000 RBT for 10% off and 50,000 for 25%. Each level must give a bigger discount than the one before; the most allowed is 50%. Without your own levels, those two are used.
3. **Admin → Token → Switches:** "Owners told" must be on, then turn on **"Hold RBT, get a discount (owners)"**. The Terms become version 3 (with an optional holder-discount clause) and every owner is asked to agree again.
4. The **"Owner discount"** box on the Token page says "Live", or lists what is still missing.
5. Owners then see **"RBT holder discount"** on their dashboard, connect MetaMask, and sign a free message (it proves the wallet is theirs and cannot move anything). The discount shows on their plan price, and in Admin as "RBT holder −10%".
6. Balances are re-checked every night and when the owner presses "Check my balance". Switching the feature off removes every discount at once.

How payment works is unchanged: you still mark a shop paid by hand, and the amount shown on the button already includes the discount. **Before marking paid, glance at the shop's discount in Admin.** It is the balance from the last check, so a wallet could briefly borrow tokens. If you see doubtful cases, ask the owner to keep the discount level for a month, or check the wallet on BscScan.

**On the real network** it needs the same two gates as the burn: "Owners told" and "Lawyer & CA approved". Ask your lawyer and CA about the discount as well: a price reduction linked to holding a token may have tax (GST) and consumer-law treatment of its own.

## Step 5: real launch on BNB Smart Chain (only after Step 0)

1. In `token/.env`:
   - change `DEPLOYER_KEY` to the real Deployer wallet;
   - add `LEGAL_OK=yes` and `CONFIRM_MAINNET=yes`.

   The deploy script refuses the real network without both.
2. Put real BNB in the Deployer wallet for fees.
3. Run `npm run deploy:mainnet`, then run both `npx hardhat verify ...` commands. The contracts are now readable on bscscan.com.
4. **Check on BscScan before anything else:**
   - total supply is 1,000,000,000;
   - the Team wallet holds 50 lakh and the TeamVesting contract holds 49.5 crore;
   - the Liquidity wallet holds 30%;
   - the burn reserve holds 20%.
5. **Empty the Deployer wallet.** It should hold no RBT. Send any leftover BNB to the Liquidity wallet.

## Step 6: add the PancakeSwap pool (you, from the Liquidity wallet)

1. Open pancakeswap.finance and connect the **Liquidity** wallet (BNB Smart Chain).
2. Go to Liquidity → Add liquidity. Choose **BNB** and paste the **RBT token address**. Don't pick RBT by name: fake copies with the same name exist.
3. Enter how much RBT and how much BNB to add.
   - **Starting price = BNB added ÷ RBT added.** Example: 30 crore RBT with 10 BNB gives about 0.000000033 BNB per RBT.

   **How much of the 30% should go in? (worked examples)**

   The 30% (30 crore RBT) does **not** enter the pool by itself. It sits in the Liquidity wallet until *you* add it. You choose two numbers: RBT and BNB. Everything else follows from them.
   The BNB amounts below are made up, to show the idea. They are not advice and not a promise of any price.

   | | RBT added | BNB added | Starting price (BNB per RBT) | Value of all 100 crore RBT at that price | A 1 BNB buy moves the price by about |
   |---|---|---|---|---|---|
   | A | 30 crore (all) | 10 BNB | 0.0000000333 | 33 BNB | +21% |
   | B | 30 crore (all) | 50 BNB | 0.000000167 | 167 BNB | +4% |
   | C | 10 crore (a third) | 10 BNB | 0.000000100 | 100 BNB | +21% |
   | D | 15 crore (half) | 5 BNB | 0.0000000333 | 33 BNB | +44% |

   How to read it:
   - **Price = BNB added ÷ RBT added.** A and D start at the same price, but D has half the depth, so one buyer moves the price twice as much.
   - **More BNB next to the RBT = a steadier price.** B is the steadiest: a 1 BNB buy moves it about 4%. A and C move about 21%.
   - **The "value of all 100 crore RBT" column** (price × total supply) is what the coin would be worth on paper at that price. Don't quote it as a promise; it is only arithmetic.
   - **Whatever you don't add stays in the Liquidity wallet** (C keeps 20 crore back). Tell the community plainly what it is for and when it may be added. Unexplained unsold tokens look like a future sell-off.
   - **Money at risk:** the BNB you add is yours. If you take liquidity out later the price can fall sharply, which is why the LP tokens must be locked (step 5).
   - The pool charges buyers a small fee (about 0.25% on PancakeSwap); that goes to liquidity providers, which is you, until you withdraw.
   - Ask your CA how adding liquidity (and later removing it) is treated for tax before you do it.

4. Confirm. You receive "LP tokens", which are your share of the pool.
5. **Lock the LP tokens** with a well-known, public liquidity-locker service. Check its reputation first. Publish the lock link, so buyers can see you can't pull the pool out.
6. Find the pool (pair) address on BscScan and type it into **Admin → Token → Token settings → PancakeSwap pool address**. The Token page then shows the pool.

## Step 7: switch the app to the real network (you, in the Admin → Token page)

1. In **Admin → Token → Token settings**, change:
   - **Network** to **BNB Smart Chain (real money)**. The page asks you to type `REAL NETWORK` to confirm;
   - **Token contract**, **Team lock contract**, **Liquidity wallet**, **Burn reserve wallet** and **PancakeSwap pool** to the real addresses;
   - **First burn day** to the launch day (it must be after your last test burn).

   If burns were already recorded, changing the token address also asks you to type `CHANGE TOKEN`.
2. In Vercel, replace the secret `TOKEN_BURN_WALLET_KEY` with the real hot burn wallet's key, then redeploy once.
3. In **Admin → Token → Switches**:
   - keep **"Owners told"** on;
   - turn on **"Lawyer & CA approved"** (type APPROVED), only with their written OK.

   Both switches are recorded with your email and the time.
4. Fund the hot burn wallet:
   - send 1–2 months of burns from the reserve (example: 5,000 ratings a day × 10 × 60 days = 30,00,000 RBT);
   - send a little BNB for fees.
5. **Admin → Token** shows "BNB Smart Chain (real money)" and should list no problems.

## Every week / month

- **Admin → Token:**
  - if the burn wallet shows fewer than 14 days of burns, top it up from the reserve;
  - if the gas shows "Low", add a little BNB.
- To stop burning at any moment, use **Admin → Token → "Pause daily burns"**. Days missed while paused are burned afterwards: **7 days burned per night, automatically up to 60 days back. Older days need a manual burn**: they show in Admin → Token as “Day X was missed and is outside the automatic window”, with **Burn this day now** and **Skip** buttons. Nothing is ever dropped silently.
- A day marked **"Check BscScan"** means a crash happened mid-burn. Open the burn wallet on BscScan and confirm the burn for that day happened once. The app never sends a second burn for the same day.
- **Team tokens:**
  - after the cliff, open the TeamVesting contract on BscScan → Write Contract → `release(token)`, and the unlocked part goes to the Team wallet;
  - sell slowly and in small amounts, as you planned;
  - keep records for your CA (TDS and tax).
- Download the app's database backup weekly (Admin → Services). Burn records are in it.

## Never

- Never put the Team, Deployer or Reserve keys on a server, in GitHub, or in a chat.
- Never promise anyone that RBT's price will rise.
- Never mention RBT on the rating page or link any reward to ratings or reviews. Google would treat it as a paid review and block the shop's reviews.
