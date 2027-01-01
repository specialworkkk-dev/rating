"use client";

import { useState } from "react";
import { card } from "@/components/ui";

const GROUPS = [
  {
    title: "Lari wala screen (the password link only; never a shop owner’s own page)",
    items: [
      ["lariFirst", "Products first", "Add product and Your products come first; the one-time setup cards (photo, place, phone, hours) fold into one box below. A new vendor still sees the cards that block adding a product (shop photo, location) on top until they are done."],
      ["lariKeepAll", "“Keep all for tomorrow” button", "One button that carries every product ending today over to tomorrow with the same prices. Today it is one tap per product."],
      ["lariCat", "Default category and name suggestion", "The category you set for the shop (Deals tab) is already chosen when the vendor adds a product, and typing a name like “tamatar” or “chappal” offers the right category in one tap."],
      ["lariHere", "“I am here today” button", "One tap when the vendor arrives. The phone’s GPS moves the pin to where they stand, and customers see “Location updated today, 9:10 AM” until midnight. At a new place the vendor is asked to check the area name and address. For all lari vendors at once, because customers see it too."],
      ["soldOut", "“Sold out today” button", "One tap on a product. It stays in the customers’ list, marked “Sold out today”, and is normal again the next day by itself. Notifications and “Today’s pick” skip it meanwhile. Price, last day and bill don’t change. For all lari vendors at once, because customers see it too."],
      ["lariVoice", "Add a product by speaking", "The vendor taps the microphone in “Add a product” and says “tomato 1 kilo 30 rupees”, in the language of their page. The name and price boxes fill in; they check them and press Add product themselves. The phone’s own browser turns the speech into words: it costs nothing, uses no AI, and we never get the sound. The button shows only on phones that can do it."],
      ["lariLoc", "Help when the phone refuses its location", "Plain step-by-step help in Gujarati, Hindi or English, and an “Ask us to set it for you” button that opens WhatsApp to your support number."],
    ],
  },
  {
    title: "Customer app",
    items: [
      ["newChips", "New category chips: Footwear, Bags, Jewellery", "Owners can pick them, and customers get a chip for each one that has products. “Fashion” stays. Products already in Fashion stay there until the owner changes them."],
      ["feed", "Products feed that learns what each customer likes", "The home screen shows products two by two and scrolls down, mixing all shops fairly, with a Products / Shops switch. The order learns from what a customer looks at, on their own phone only. It also turns on the anonymous counts behind Customers → Behaviour. Turn it off and the app is exactly as before."],
      ["suggest", "Suggestions while typing", "As soon as two letters are typed in the search box, up to five names appear under it: products, shops and areas that are really in the app. One tap searches for it."],
      ["voice", "Search by voice (microphone in the search box)", "Customers tap the microphone and say what they look for, in the language they chose. Their phone’s own browser turns it into words: it costs nothing, and we never get the sound. The button shows only on phones that can do it (best in Chrome on Android). Turn it on and try it on an Android phone and an iPhone."],
      ["openNow", "“Open now” button", "One tap leaves only the shops that are open at this moment. The screen says how many closed shops are hidden and brings them back in one tap. A shop without opening hours always stays in the list. Customers see the button only when at least one shop in their list has its opening hours filled in."],
      ["report", "“Something is wrong” button", "On every product and every shop page a customer can tell you: wrong price, wrong place, shop closed, or product not there. You see them in Customers → Customer reports. Nobody’s name, number or position is kept."],
      ["lightPage", "Lighter first page (first shops now, the rest right after)", "The page carries only the first shops and the rest arrive a moment later, so the first shop shows sooner on a slow network. Turn it on, look at the app on your phone, and turn it off if anything looks different."],
    ],
  },
];

/** The optional new parts, each on its own switch. All are off until you turn them on here. To try the lari screen on one vendor first, use that vendor’s own switch (Deals tab). */
export default function AdminNearbyOptions({ initial }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  async function flip(key, value) {
    setBusy(key);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/options", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, on: value }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setOn(json.opts);
      setMsg({ ok: true, text: "Saved. Vendors and customers see the change within a few minutes." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <details className={`${card} space-y-3`} data-testid="nearby-options">
      <summary className="cursor-pointer text-base font-bold">New options (all off until you turn them on)</summary>
      <div className="mt-3 space-y-4">
        {GROUPS.map((g) => (
          <div key={g.title} className="space-y-2">
            <h2 className="text-sm font-semibold text-stone-700">{g.title}</h2>
            {g.items.map(([key, title, text]) => (
              <label key={key} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={Boolean(on[key])} disabled={busy === key} onChange={(e) => flip(key, e.target.checked)} data-testid={`opt-${key}`} />
                <span><b>{title}.</b> {text}</span>
              </label>
            ))}
          </div>
        ))}
        {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
      </div>
    </details>
  );
}
