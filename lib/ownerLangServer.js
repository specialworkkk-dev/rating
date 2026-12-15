import { cookies } from "next/headers";
import { cleanLang, LANG_COOKIE } from "@/lib/ownerLang";

/** The language the owner picked (a cookie), English until they choose. */
export async function getOwnerLang() {
  return cleanLang((await cookies()).get(LANG_COOKIE)?.value);
}
