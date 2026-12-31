import Link from "next/link";
import { DealsInstallChip } from "@/components/DealsInstall";
import DealsSignOut from "@/components/DealsSignOut";
import LkIcon from "@/components/look/LkIcon";
import LkLang from "@/components/look/LkLang";
import LkMark from "@/components/look/LkMark";
import { NbLangProvider } from "@/components/NbLang";
import TabPending from "@/components/TabPending";

/**
 * The frame of every lari owner page in the new look: the shop's name, language and sign-out on top, and the pages the admin switched on
 * for this shop as a bar at the bottom, where the thumb is. With only the products page there is no bar.
 * `qr` / `poster` / `boost`: the tab's label, or null when that page is off.
 */
export default function LkFrame({ slug, name, lang, t, active = null, qr = null, poster = null, boost = null, signedIn = true, install = false, children }) {
  const tabs = [
    ["products", "tag", t.dlTabProducts, ""],
    qr && ["qr", "star", qr, "/qr"],
    poster && ["poster", "poster", poster, "/poster"],
    boost && ["boost", "rocket", boost, "/boost"],
  ].filter(Boolean);
  return (
    <NbLangProvider lang={lang} look>
      <LkMark on watch={false} />
      <div lang={lang} className="lk lk-lari">
        <header className="lk-head">
          <div className="lk-head-in !max-w-2xl">
            <h1 className="lk-two flex-1 text-lg leading-tight font-extrabold">{name}</h1>
            <LkLang lang={lang} label={t.language} />
          </div>
        </header>
        <main className="lk-main">
          {children}
          {signedIn && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {install && <DealsInstallChip lang={lang} />}
              <DealsSignOut slug={slug} label={t.dlSignOut} className="lk-btn" />
            </div>
          )}
        </main>
        {tabs.length > 1 && active && (
          <nav aria-label={t.dlTabProducts} className="lk-nav">
            <div>
              {tabs.map(([id, icon, label, path]) => (
                <Link key={id} href={`/deals/${slug}${path}`} replace aria-current={active === id ? "page" : undefined} className="lk-tab" data-testid={`tab-${id}`}>
                  <span className="lk-pip"><LkIcon name={icon} /></span>{label}<TabPending />
                </Link>
              ))}
            </div>
          </nav>
        )}
      </div>
    </NbLangProvider>
  );
}
