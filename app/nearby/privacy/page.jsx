import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Privacy · Nearby Deals" };

export default function NearbyPrivacy() {
  return (
    <article className="space-y-4 leading-relaxed text-stone-700">
      <Link href="/nearby" className="inline-block rounded-full bg-stone-200/70 px-3 py-1.5 text-sm font-medium">‹ Back</Link>
      <h1 className="text-2xl font-extrabold text-ink">Privacy</h1>
      <p>Nearby Deals shows which shops around you have products on discount. You don’t need an account, and we never ask for your name, phone number or email.</p>
      <h2 className="text-lg font-bold text-ink">Your location</h2>
      <p>If you tap “Show shops near me”, your phone shares its position with this app so the shops can be sorted by distance. The distances are worked out <b>on your phone</b>: your position is never sent to us and never stored on our servers. A rounded copy is kept on your own phone for up to a week so you don’t have to ask again; tap “Stop” to remove it. You can also skip location and search by area instead.</p>
      <h2 className="text-lg font-bold text-ink">What we count</h2>
      <p>When you open a shop, ask for directions or call it, we add one to that shop’s count for the day. To count each person once a day, the app keeps a random number on your phone and we store a scrambled form of it. It is not linked to your name or your location.</p>
      <h2 className="text-lg font-bold text-ink">Other things to know</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Directions open in Google Maps, and calls use your phone. Their own privacy rules apply there.</li>
        <li>Products, prices and dates are entered by each shop.</li>
      </ul>
      <p>Questions or requests: {LEGAL.contactEmail ? <a className="font-medium text-sky-700 underline" href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a> : "contact the team that gave you this link"}. See also the <Link href="/privacy" className="font-medium text-sky-700 underline">Review Booster privacy policy</Link>.</p>
    </article>
  );
}
