import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { refreshAllDiscounts } from "@/lib/holdDiscount";
import { requireApiRole } from "@/lib/session";
import { changedFields, cleanTokenCfg } from "@/lib/tokenCfgCore";
import { NETWORKS, tokenConfig } from "@/lib/token";
import { getTokenSettings, saveTokenCfg } from "@/lib/tokenSettings";
import TokenBurn from "@/models/TokenBurn";

const CONFIRM_REAL = "REAL NETWORK";
const CONFIRM_CHANGE = "CHANGE TOKEN";

/**
 * Admin: save the public token settings (Admin → Token → Token settings).
 * Body: { cfg: {...}, confirm? }. Empty fields mean "use the Vercel setting instead".
 * The burn wallet's private key is never accepted here: it lives only in Vercel.
 */
export async function PUT(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  const { value, error: problem } = cleanTokenCfg(body.cfg);
  if (problem) return bad(problem);

  const before = await tokenConfig();
  const saved = (await getTokenSettings()).cfg;
  const changed = changedFields(saved, value);
  if (!changed.length) return Response.json({ ok: true, changes: [] });

  // What the app would use after this save (the admin value wins, else the Vercel setting).
  const env = process.env;
  const afterNetwork = value.network ?? (NETWORKS[env.TOKEN_NETWORK] ? env.TOKEN_NETWORK : null);
  const afterToken = (value.token ?? env.TOKEN_ADDRESS ?? "").toLowerCase();
  const beforeToken = (before.token || "").toLowerCase();

  const goesReal = Boolean(NETWORKS[afterNetwork]?.real) && !before.network?.real;
  if (goesReal && body.confirm !== CONFIRM_REAL) {
    return Response.json(
      { error: "This switches the app to the real BNB Smart Chain (real money). Set the first burn day to a day after your last test burn. Type REAL NETWORK to confirm.", needConfirm: CONFIRM_REAL },
      { status: 409 }
    );
  }

  const identityChanges = afterNetwork !== before.networkKey || (afterToken && afterToken !== beforeToken);
  if (identityChanges) {
    await connectDB();
    const hadBurns = await TokenBurn.exists({ status: { $in: ["confirmed", "sent"] } });
    if (hadBurns && body.confirm !== CONFIRM_CHANGE && !(goesReal && body.confirm === CONFIRM_REAL)) {
      return Response.json(
        { error: "Burns have already been recorded for the current token. Changing the network or token address means future burns are for a different coin. Type CHANGE TOKEN to confirm.", needConfirm: CONFIRM_CHANGE },
        { status: 409 }
      );
    }
  }

  const changes = await saveTokenCfg(value, user.email);
  // The owner discount depends on the token, the network and the levels: update every shop now.
  if (changed.some((k) => ["network", "rpc", "token", "tiers"].includes(k))) {
    await refreshAllDiscounts().catch((err) => console.error("[hold-discount] refresh failed:", err?.message));
  }
  return Response.json({ ok: true, changes });
}
