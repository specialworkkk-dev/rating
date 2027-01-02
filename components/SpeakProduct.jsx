"use client";

import { useEffect, useState } from "react";
import LkIcon from "@/components/look/LkIcon";
import { useVoice } from "@/components/useVoice";
import { voiceSays } from "@/lib/voiceCore";
import { spokenProduct } from "@/lib/spokenProduct";

const MAX = 200; // letters: a name, a quantity and two prices
const BOXES = ["name", "oldPrice", "newPrice", "percent"];
const OLD = { box: "space-y-2 rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-200", btn: "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-base font-bold text-white disabled:opacity-60", go: "bg-sky-700", on: "bg-red-700", hint: "text-sm text-sky-950", stop: "min-h-11 shrink-0 rounded-lg px-3 text-sm font-bold text-stone-700", bad: "text-sm font-medium text-red-800", heard: "text-sm text-stone-700 break-words", next: "text-sm font-semibold text-sky-950" };
const NEW = { box: "lk-note !bg-white shadow-[0_0_0_1px_var(--lk-line)] space-y-2", btn: "lk-btn lk-wide", go: "lk-yellow", on: "!bg-[#b3261e] !text-white", hint: "lk-small", stop: "lk-text shrink-0", bad: "font-semibold text-[#7d1610]", heard: "lk-small break-words", next: "font-semibold" };

/**
 * "Add by speaking" (lari wala only, while the admin has it on): what the owner says fills the boxes of "Add a product". It never adds the product
 * itself. `f`: the boxes now; `fill(boxes)`: puts these in; `busy`: the product is being added, and the boxes are emptied after it. Draws nothing on a phone whose browser can't listen.
 */
export default function SpeakProduct({ w, lang, f, fill, busy = false, look = false }) {
  const s = look ? NEW : OLD;
  const [said, setSaid] = useState(""); // the last sentence, shown until the form is empty again
  const voice = useVoice({
    on: true,
    lang,
    max: MAX,
    q: [...BOXES.map((k) => f[k]), busy].join("|"), // typing stops it, and so does "Add product": words that come after it would be lost
    onText: (text) => {
      const p = spokenProduct(text);
      const priced = p.oldPrice || p.newPrice || p.percent;
      // Only what was said is filled in: "30 rupees" alone keeps the name. The three price boxes belong together, so they change together.
      if (p.name || priced) fill({ ...(p.name ? { name: p.name } : {}), ...(priced ? { oldPrice: p.oldPrice, newPrice: p.newPrice, percent: p.percent } : {}) });
      setSaid(text);
    },
  });
  const named = f.name.trim() !== "";
  const priced = String(f.newPrice).trim() !== "" || String(f.percent).trim() !== "";
  const empty = BOXES.every((k) => String(f[k]).trim() === "");
  useEffect(() => {
    if (empty) setSaid("");
  }, [empty]);
  if (!voice.ready) return null;
  return (
    <div className={s.box} data-testid="speak">
      <button type="button" onClick={voice.toggle} disabled={busy} aria-pressed={Boolean(voice.state)} className={`${s.btn} ${voice.state ? s.on : s.go}`} data-testid="speak-btn"><LkIcon name="mic" />{w.dlSpBtn}</button>
      {voice.state ? (
        <div className="flex items-center gap-3" data-testid="speak-on">
          <p role="status" className="min-w-0 flex-1 text-sm font-semibold break-words">{voice.heard || voiceSays(voice, w.dlSpAsk, w.dlSpWait, w.dlSpHear, w.dlSpHearAs)}</p>
          <button type="button" onClick={voice.cancel} className={s.stop}>{w.cancel}</button>
        </div>
      ) : voice.problem ? (
        <p role="alert" className={s.bad} data-testid="speak-problem">{w[`dlSp_${voice.problem}`]}</p>
      ) : said ? (
        <div role="status" data-testid="speak-said">
          <p className={s.heard}>{w.dlSpHeard.replace("{x}", () => said)}</p>
          <p className={s.next}>{!named ? w.dlSpNoName : !priced ? w.dlSpNoPrice : w.dlSpOk}</p>
        </div>
      ) : (
        <p className={s.hint}>{w.dlSpEx}</p>
      )}
    </div>
  );
}
