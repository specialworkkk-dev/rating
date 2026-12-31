# Issues found: time limits, data deletion and screens

Found on 31 Dec 2026 on a local test database (not the live site). **All 13 are settled.**

## All issues

| # | Level | Area | Issue | Now |
|---|---|---|---|---|
| 1 | High | Money | A shop that is paused was still charged per product per day | Fixed: days the shop was off (paused, plan ended, Nearby Deals switched off for it) are not charged |
| 2 | High | Delete shop | Deleting a shop with a running paid boost gave no warning and no refund amount | Fixed: the delete screen shows the money to settle, and a running paid boost must be confirmed first. The closing report lists all boosts. Amounts stay in your totals, without the shop's name |
| 3 | High | Boost | A boost could be started for a shop whose plan had already ended | Fixed: it can't start until the plan is renewed. The same for a plan that ends before the boost begins, or a shop with no location |
| 4 | High | Privacy | Closed shops are not deleted automatically, although the Privacy and Terms pages promise 90 days | Fixed as a list: Admin > Shops shows every shop to delete, the late ones in red, and monthly-price shops unpaid for over 75 days. You still press delete yourself |
| 5 | Medium | Products | Likes, shares and clicks of an extended product were deleted too early | Fixed, and a nightly check rescues older ones |
| 6 | Medium | Customer app | "Remind me" could be lost when the owner extends the product | Fixed: the reminder moves to the new last day |
| 7 | Medium | Delete shop | The shop's logo file was never deleted | Fixed: deleted with the shop or when replaced, unless another shop uses the same picture |
| 8 | Medium | Money | A shop with an unpaid monthly fee stays in the app for ever | Decided: never hidden automatically. You press "Stop showing" in Deals > Overdue or Billing, and "Show again" when they pay |
| 9 | Medium | Nightly job | With thousands of shops it could not finish all of them in one night | Fixed: all 5,000 test shops done in one run |
| 10 | Low | Boost | "Keep them" on the Boost page stopped at the shop's day limit | Fixed: allowed up to the boost's last day |
| 11 | Low | Boost | Plan ends or shop is paused during a boost: no refund amount was shown | Fixed: the booking shows the lost days and what they are worth |
| 12 | Low | Banner | Days a banner was paused counted as used in the money-back calculator | Fixed: they are given back, also when all banners were switched off |
| 13 | Low | Delete shop | Banner view counts of a deleted shop stayed in the database | Fixed |

## Details as they were found (before the fixes)

### 1. Paused shop is still charged
- **Example:** a per-product shop was paused 4 days ago. The billing page shows 6 product-days (₹12), including the 4 paused days, when customers could not see the product.
- **Why:** billing counts the product's days only. It does not look at whether the shop was paused or its plan had ended. Only products hidden by the admin are left out.
- **Where:** `lib/dealsBilling.js`
- **Who it affects:** shops that pay per product per day. Monthly-price shops are not affected.
- **Suggested fix:** do not charge days when the shop is off. (Your decision first.)

### 2. Deleting a shop that has a paid boost
- **Example:** in the test, the boost money total went from ₹400 to ₹200 after deleting one shop. The boost record was gone.
- No warning, no money-back amount. The shop's product bill is removed too.
- The closing report does not list boost or banner payments, so no record is left.
- **Where:** `lib/deleteShop.js`, `lib/shopReport.js`, `components/DeleteShopPanel.jsx`
- **Suggested fix:** before deleting, show running boosts with the money to give back and any unpaid bill; keep the payment figures; add them to the closing report.

### 3. Boost starts for a shop that is off
- **Example:** plan ended 3 days ago. "Money received · Start it" still worked.
- The admin page shows a warning, but does not stop you. The shop is not shown, so it paid for nothing.
- **Where:** `lib/boost.js` (`adminAction`)
- **Suggested fix:** block "Start" until the plan is renewed.

### 4. 90-day deletion is manual
- The Privacy and Terms pages say data is deleted within 90 days of closing.
- The app only shows a red "delete by" reminder to the admin (from day 75). Nothing deletes by itself.
- A shop with no end date (for example a monthly-fee shop that stopped paying) is never counted as closed, so there is no reminder at all.
- **Where:** `lib/deleteShop.js`, `lib/adminHome.js`, `app/privacy`, `app/terms`
- **Suggested fix:** keep deletion manual but add a clear list of overdue ones, and include stopped-paying shops. Automatic deletion is risky and needs your approval.

### 5. Likes deleted early
- **Example:** a product ending today was liked, then kept for 25 more days. The product will be removed on 24 Feb, but its like on 30 Jan, about a month earlier.
- After that the likes, shares and clicks drop although the product is still there (if it is kept long enough).
- Starting a boost also extends products, so it is affected too.
- **Where:** `app/api/dashboard/deals/[id]/route.js`, `lib/boostHold.js`
- **Suggested fix:** move the reaction delete date when the product's last day moves.

### 6. "Remind me" lost
- The reminder record is set to delete 3 days after the product's old last day.
- If the owner extends the product by more than that, the record can be deleted before the new reminder time.
- **Where:** `app/api/nearby/push/remind/route.js`
- **Suggested fix:** update the reminder's dates when the product is extended.

### 7. Logo not deleted
- Deleting a shop removes its product and shop photos, but not its logo. A replaced logo also stays.
- The nightly photo clean-up does not look at logos.
- **Where:** `lib/deleteShop.js`, `app/api/admin/shops/[id]/route.js`
- **Suggested fix:** delete the logo with the shop and when it is replaced.

### 8. Unpaid fee has no effect
- **Example:** fee 120 days overdue, shop still listed.
- This may be on purpose (you collect by hand, and the Overdue page lists them). Please confirm.
- **Suggested fix (only if you want it):** hide the shop after a number of days you choose.

### 9. Nightly job and many shops
- **Test:** 5,006 shops, 3,934 done in 37 seconds on this computer. The live server and database are farther apart, so expect fewer per night.
- The rest wait for a later night, so old records stay longer than your setting. Nothing is lost.
- Not a problem with a few hundred shops.
- **Where:** `lib/cleanup.js`, `app/api/cron/cleanup/route.js`

### 10. "Keep them" and day limit
- If you set a short day limit for a shop, the button on the **Boost** page keeps products only up to that limit. The **Products** page allows the boost's last day.
- **Where:** `lib/boost.js` (`ownerBoostView`)

### 11. Shop goes off during a boost
- The boost days keep counting. The admin sees a warning, but no money-back amount unless you press "Remove from boost".

### 12. Paused banner days
- The calculator counts paused days as used. Add them back yourself when you paused it.

### 13. Leftover counts
- Only view and tap numbers, no personal data.

## What worked correctly

| Checked | Result |
|---|---|
| Product reaches its end time | Left the app at once |
| Shop plan reaches its end time | Shop left the app; owner could not add products |
| Ended or paused shop | Not listed |
| Lucky wheel and offers after their end date | Not offered (code) |
| Delete shop | Rating page and password link show "not found", old sign-in refused, not listed |
| 49 screens on a 320px phone (admin, owner, lari owner, customer) | No crashes, no sideways scrolling |
| 5-star and 2-star rating | Both saved |

## Not checked

| Item | Why |
|---|---|
| Morning/lunch/dinner notifications, reminders, usage alert | They need an outside scheduler. Only the nightly clean-up is set in `vercel.json`. Please confirm the scheduler is set up. |
| Real push notifications, Telegram, RBT burn | No keys on this computer |
| Photo upload and photo deletion | No photo storage on this computer |
| Live site data | No access, and testing must not change it |
| Every button on every screen | Screens were opened; only the flows above were clicked through |
| Hindi and Gujarati wording | Needs a person who reads them |
