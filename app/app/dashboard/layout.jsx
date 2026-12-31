import AppHeader from "@/components/AppHeader";
import PlanEndingPopup from "@/components/PlanEndingPopup";
import ErrorWatch from "@/components/ErrorWatch";
import PwaRegister from "@/components/PwaRegister";
import { appMetadata, appViewport } from "@/lib/appMeta";
import { getOwnerContext } from "@/lib/ownerContext";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { ownerLinks } from "@/lib/ownerNav";
import { planEnding } from "@/lib/planEnding";
import { getSupportPhone } from "@/lib/supportPhone";
import { unreadFeedback } from "@/lib/unreadCount";

export const metadata = appMetadata;
export const viewport = appViewport;

/**
 * Shared by Dashboard and Feedback: the header stays on screen while only the
 * page below changes (with an instant loading skeleton).
 */
export default async function OwnerLayout({ children }) {
  const { user, shop, paused } = await getOwnerContext();
  const live = shop && !paused;
  const lang = await getOwnerLang();
  const unread = live ? await unreadFeedback(String(shop._id)) : 0;
  const ending = live ? planEnding(shop) : null; // the plan or free trial ends within a week
  const supportPhone = ending ? await getSupportPhone() : "";

  return (
    <>
      <ErrorWatch />
      <PwaRegister />
      <AppHeader user={user} shop={shop} badge={unread} links={live ? ownerLinks(unread, { shopPage: Boolean(shop.shopPageEnabled) }, lang) : []} showBell={Boolean(live)} bottomNav lang={lang} />
      {children}
      {ending && <PlanEndingPopup ending={ending} phone={supportPhone} shopName={shop.name} shopKey={String(shop._id)} lang={lang} />}
    </>
  );
}
