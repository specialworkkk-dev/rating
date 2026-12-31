import RenewButtons from "./RenewButtons";
import UnavailableIcon from "./UnavailableIcon";
import { fmtDate } from "./ui";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { getSupportPhone } from "@/lib/supportPhone";

const COPY = {
  paused: {
    title: "Your account is paused",
    body: "Your rating page isn’t collecting ratings or complaints right now.",
  },
  trial_ended: {
    title: "Your free trial has ended",
    body: "Your rating page stopped collecting ratings when the trial ended.",
  },
  payment_due: {
    title: "Your plan has expired",
    body: "Your rating page stopped collecting ratings when your plan ended.",
  },
};

/** Owner dashboard state when the shop is paused, its trial ended, or payment is due. */
export default async function PausedNotice({ reason, shopName, endedAt, deals = false }) {
  const [lang, phone] = await Promise.all([getOwnerLang(), getSupportPhone()]);
  const t = tr(lang);
  // The products screens are read in the owner's language; the rating screens keep their English words.
  const copy = deals ? { title: { trial_ended: t.dlTrialT, payment_due: t.dlDueT }[reason] || t.dlPauseT, body: t.dlHiddenNow } : COPY[reason] || COPY.paused;
  return (
    <section className="mx-auto flex max-w-lg flex-col items-center rounded-3xl bg-white px-6 py-12 text-center shadow-sm ring-1 ring-stone-200">
      <UnavailableIcon tone="red" />
      <p className="mt-6 text-sm font-medium text-muted">{shopName}</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight">{copy.title}</h1>
      <p className="mt-3 text-muted">
        {copy.body}
        {reason !== "paused" && endedAt ? ` (${fmtDate(endedAt)})` : ""}
      </p>
      <ul className="mt-6 w-full space-y-2 rounded-2xl bg-stone-50 p-4 text-left text-sm">
        <li className="flex gap-2">
          <span className="text-emerald-600">✓</span> {deals ? t.dlSafe : "Your ratings, complaints and settings are safe. Nothing is deleted."}
        </li>
        {!deals && (
          <li className="flex gap-2">
            <span className="text-emerald-600">✓</span> Your QR posters keep working as soon as the account is active again.
          </li>
        )}
      </ul>
      {reason === "paused" ? (
        <div className="mt-6 w-full space-y-3">
          <p className="text-sm text-muted">{t.peContact}</p>
          {deals && phone && <RenewButtons phone={phone} shopName={shopName} t={{ ...t, peCall: t.peBackCall, peWaText: t.peBackWaText }} />}
        </div>
      ) : (
        <div className="mt-6 w-full space-y-3">
          <p className="text-sm text-muted">{t.peContact}</p>
          <RenewButtons phone={phone} shopName={shopName} t={t} />
        </div>
      )}
    </section>
  );
}
