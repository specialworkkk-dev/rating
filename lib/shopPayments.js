// The list of payments (ShopPayment) of shops on a fixed monthly price. The shop keeps its last payment itself, so none is lost when the list can't be written.
import ShopPayment from "@/models/ShopPayment";

/** Writes a payment to the list. The shop itself already has it (dealsLastPay), so one that fails here is written later by healPayments. */
export async function record(shop, pay, kind = "month") {
  const { id, ...rest } = pay;
  try {
    await ShopPayment.updateOne({ _id: id }, { $setOnInsert: { shopId: shop._id, shopName: shop.name, kind, ...rest } }, { upsert: true });
  } catch (err) {
    console.error("[payments] could not write a payment to the list, it is written when the Payments page is opened:", err?.message);
  }
}

/** Payments the shops know about but the list doesn't (the database failed just then). */
export async function healPayments(shops) {
  const known = shops.filter((s) => s.dealsLastPay?.id);
  if (!known.length) return;
  const have = new Set((await ShopPayment.distinct("_id", { _id: { $in: known.map((s) => s.dealsLastPay.id) } })).map(String));
  for (const s of known) if (!have.has(String(s.dealsLastPay.id))) await record(s, s.dealsLastPay);
}

/** The shop is being deleted: what it paid stays in the totals, without saying whose it was. */
export async function keepPaymentsOnly(shop) {
  await healPayments([shop]);
  await ShopPayment.updateMany({ shopId: shop._id }, { $set: { shopGone: true, shopName: "(deleted shop)", before: shop.dealsPaidBefore || 0 }, $unset: { by: "" } });
}
