import Link from "next/link";
import NearbyShell from "@/components/NearbyShell";
import ClearSuggestions from "@/components/ClearSuggestions";
import { getLook } from "@/lib/nearbyOpts";
import { LEGAL } from "@/lib/legal";
import { nbt } from "@/lib/nearbyLang";
import { langFromRequest } from "@/lib/nearbyLangServer";

export const metadata = { title: "Privacy · Nearby Deals" };

export default async function NearbyPrivacy() {
  const lang = await langFromRequest();
  const t = nbt(lang);
  const { feed, voice, report, lookCustomer, lookAt, at } = await getLook(); // the two lines below describe the products feed, so they show while it is on
  return (
    <NearbyShell lang={lang} look={lookCustomer} lookAt={lookAt} optsAt={at}>
      <article className="space-y-4 leading-relaxed text-stone-700">
        <Link prefetch={false} href="/nearby" className="inline-block rounded-full bg-stone-200/70 px-3 py-1.5 text-sm font-medium">{t.pvBack}</Link>
        <h1 className="text-2xl font-extrabold text-ink">{t.pvTitle}</h1>
        <p>{t.pv1}</p>
        <h2 className="text-lg font-bold text-ink">{t.pvH2}</h2>
        <p>{t.pv2}</p>
        <h2 className="text-lg font-bold text-ink">{t.pvH3}</h2>
        <p>{t.pv3}</p>
        {feed && (
          <>
            <p>{t.pv10}</p>
            <p>{t.pv11}</p>
          </>
        )}
        <ClearSuggestions label={t.clearSug} done={t.clearedSug} />
        <h2 className="text-lg font-bold text-ink">{t.pvH4}</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t.pv4}</li>
          <li>{t.pv5}</li>
          <li>{t.pv6}</li>
          <li>{t.pv7}</li>
          <li>{t.pv9}</li>
          {voice && <li>{t.pvVoice}</li>}
          {report && <li>{t.pvReport}</li>}
        </ul>
        <p>
          {t.pvQ} {LEGAL.contactEmail ? <a className="font-medium text-sky-700 underline" href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a> : t.pvNoMail}. {t.pvSee}{" "}
          <Link href="/privacy" className="font-medium text-sky-700 underline">{t.pvPolicy}</Link>.
        </p>
      </article>
    </NearbyShell>
  );
}
