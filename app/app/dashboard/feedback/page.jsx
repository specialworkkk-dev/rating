import FeedbackList from "@/components/FeedbackList";
import PausedNotice from "@/components/PausedNotice";
import PageHead from "@/components/PageHead";
import { card, ownerMain } from "@/components/ui";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { tr } from "@/lib/ownerLang";
import { BRAND } from "@/lib/brand";
import { getOwnerContext } from "@/lib/ownerContext";
import { getFeedbackPage } from "@/lib/stats";

export const metadata = { title: `Messages · ${BRAND.name}` };

/** Page 2 for owners: the private complaints inbox. */
export default async function FeedbackPage() {
  const { shop, paused } = await getOwnerContext();
  if (!shop) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <p className={card}>Your account isn’t linked to a shop yet. Please contact support.</p>
      </main>
    );
  }
  if (paused) {
    return (
      <main className="px-4 py-10 sm:py-16">
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} />
      </main>
    );
  }

  const [feedback, lang] = await Promise.all([getFeedbackPage(shop._id), getOwnerLang()]);
  const t = tr(lang);
  return (
    <main className={ownerMain}>
      <PageHead icon="💬" title={t.feedback} sub={t.feedbackSub} />
      <FeedbackList initial={feedback} />
    </main>
  );
}
