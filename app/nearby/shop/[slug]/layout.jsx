import LkEarly from "@/components/look/LkEarly";
import { getLook } from "@/lib/nearbyOpts";

const PATIENCE = 400; // a slow database must not hold back the loading screen: then it is drawn in neither look

/** A shop opened from a shared link or a notification: the look is known before its loading screen is drawn. */
export default async function ShopLayout({ children }) {
  const opts = await Promise.race([getLook(), new Promise((r) => setTimeout(r, PATIENCE, null))]);
  return (
    <>
      <LkEarly on={opts && !opts.blind ? opts.lookCustomer : null} />
      {children}
    </>
  );
}
