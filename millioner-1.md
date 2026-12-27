# millioner-1.md: how to set up a new domain (without hurting the customers who already installed the app)

Tick the boxes as you go: change `[ ]` to `[x]`.

**Never put in this file:** passwords, private keys, recovery phrases, GitHub tokens.

---

## 0. The short answer

- You can buy a domain **any time**, even a month after launch. Customers who installed the app before keep getting every update.
- The trick: **add** the new domain to the same Vercel project. **Do not** redirect or delete the old address (`rating-flax-delta.vercel.app`).
- Best of all: buy the domain **before** you print QR posters or ask customers to install. Then everyone starts on your own brand address. It costs about ₹800–1,000 a year.

---

## 1. Why old customers keep getting updates (the 1,000 who installed already)

- The installed app is **not a frozen copy**. Every time a customer opens it, it loads the latest version from your server. When you deploy, the next time they open it they see the new version.
- The small helper program on their phone only keeps a fallback "you are offline" page and receives notifications. It does not store old app code.
- Adding a domain just gives the **same project a second address**. Both addresses show the same app. Your old customers keep opening the old address, and they get the same updates as everyone else.
- Notifications keep working too. The server sends to every saved phone, and those phones stay registered with the old address.
- Printed QR codes for rating pages (`/r/shop-name`) keep working on the old address too.

After a month with the domain you will have two kinds of customers:

| Customers | Address they use | What happens |
|---|---|---|
| Old installs (for example the first 1,000) | the long `vercel.app` address | Everything works as normal, with all updates |
| New customers after the domain | your new domain | They install from it and see your brand |

---

## 2. The one thing you must NOT do

**Do not make the old address redirect to the new domain, and do not delete it.**

Phones remember saved products, hearts, language, alert settings and the notification registration **separately for each address**. If the old address redirects, those customers land on the new address with none of that. They would have to reinstall and turn alerts on again.

Also: **do not rename the Vercel project** (the `vercel.app` address is built from its name).

---

## 3. Before buying: the name

- [ ] Choose a name that is short, easy to say in Hindi and Gujarati, and easy to spell.
- [ ] Check the name is free as a **trademark** (IP India public search) and not already a well-known brand. "Review Booster" is a common phrase, so a more unique name is safer. Ask a trademark lawyer for a quick check; it is cheap compared with reprinting posters.
- [ ] File the trademark application. After filing you may write ™ next to the name (not ®; that is only after it is registered).
- [ ] Prefer a `.com` or `.in`. About ₹600–1,100 a year.
- [ ] Buy it in **your own account** (not a friend's or a freelancer's), with your own email and phone, and turn on auto-renew and the lock.

---

## 4. Add the domain in Vercel

1. [ ] Open Vercel → your project → **Settings → Domains → Add**.
2. [ ] Type your domain (for example `yourname.com`). Vercel will also offer `www.yourname.com`. Add both.
3. [ ] Vercel shows the DNS records to create. Use **exactly the values Vercel shows** (usually an `A` record for the bare domain and a `CNAME` for `www`).
4. [ ] Open your domain registrar's **DNS settings** and add those records. Remove any old parking-page records for the same names.
5. [ ] Wait. It can take a few minutes up to a few hours. Vercel shows a green tick and creates the lock (HTTPS) automatically.
6. [ ] In Vercel Domains, choose which one is the main address (usually the bare domain). Let `www` redirect to it. **Leave `rating-flax-delta.vercel.app` as it is, with no redirect.**

---

## 5. Settings to change after the domain works

In Vercel → Settings → Environment Variables:

- [ ] `NEXT_PUBLIC_SITE_URL` = `https://yourname.com` (no slash at the end). This decides the address inside **new** QR codes, posters and links. Old printed QRs keep working.
- [ ] **Redeploy** after changing it (this setting is read when the app is built).
- [ ] **Keep the same `VAPID` keys.** Changing them would cut off every customer's notifications.
- [ ] `R2_PUBLIC_URL` stays as it is (photos come from their own address). Nothing to change.
- [ ] No `AUTH_URL` is needed: the app trusts the address it is opened on.

Other places to update:

- [ ] **cron-job.org:** the jobs can keep using the old address (it still works). Change them to the new domain later when convenient; if you do, edit all 6 jobs and test one.
- [ ] **Coin site and Telegram page:** update the links that point to the app (change them in the `coin` repo and the Telegram channel description).
- [ ] **Business pages:** Google Business profile, visiting card, WhatsApp status, posters: put the new address on all new material.

---

## 6. Test it (10 minutes)

On a real phone, using the **new** domain:

- [ ] The Nearby Deals app opens and shows shops.
- [ ] Install it to the home screen and open it again.
- [ ] Turn on alerts once and see that the "alerts are on" card does not ask again.
- [ ] Admin login and owner login both work (everyone must log in once again on the new address; logins are per address).
- [ ] Open a shop's rating page; the QR from Admin → Shops shows the **new** address.
- [ ] Run one cron job's "Test run" and check it returns 200.

On a phone that installed the app **before** the domain:

- [ ] The old app still opens, loads new updates, shows its saved products, and still gets a notification.

---

## 7. What to say to shops and customers

- Shops: "Your old printed QR keeps working. New QR posters will carry our new address."
- Customers: nothing. Old installs keep working.
- Optional later (months on): a small "We have a new address" notice inside the old app for people who want to move. It is optional because moving makes them reinstall and lose saved items, so most people should stay where they are.

---

## 8. Quick do / don't

| Do | Don't |
|---|---|
| Add the new domain to the same project | Redirect or delete the old address |
| Keep the same VAPID keys | Change notification keys |
| Update `NEXT_PUBLIC_SITE_URL` and redeploy | Print posters before the domain is chosen |
| Buy the domain in your own account | Let someone else own it |
| File the trademark | Use ® before it is registered |

---

## 9. Money and rules reminder

- The free Vercel plan (Hobby) is for **non-commercial** use. Move to Pro (about ₹1,700 a month) **before** your first paying shop.
- Domain renewal date: write it here once you buy it: `__________`
