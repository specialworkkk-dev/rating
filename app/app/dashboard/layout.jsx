import AppHeader from "@/components/AppHeader";
import PwaRegister from "@/components/PwaRegister";
import { appMetadata, appViewport } from "@/lib/appMeta";
import { getOwnerContext } from "@/lib/ownerContext";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { ownerLinks } from "@/lib/ownerNav";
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

  return (
    <>
      <PwaRegister />
      <AppHeader user={user} shop={shop} badge={unread} links={live ? ownerLinks(unread, { shopPage: Boolean(shop.shopPageEnabled) }, lang) : []} showBell={Boolean(live)} bottomNav lang={lang} />
      {children}
    </>
  );
}
