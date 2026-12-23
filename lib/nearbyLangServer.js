import { cookies, headers } from "next/headers";
import { cleanNbLang, NB_COOKIE } from "@/lib/nearbyLang";

/**
 * The language for a page that is built for each visit: the one the customer chose (a cookie), else the phone's own language
 * (Hindi or Gujarati if that is what the browser asks for), else English. The home page does the same in next.config.mjs.
 */
export async function langFromRequest() {
  const chosen = (await cookies()).get(NB_COOKIE)?.value;
  if (chosen) return cleanNbLang(chosen);
  const asked = ((await headers()).get("accept-language") || "").trim().toLowerCase();
  return asked.startsWith("hi") ? "hi" : asked.startsWith("gu") ? "gu" : "en";
}
