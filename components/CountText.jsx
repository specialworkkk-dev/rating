"use client";

import { useEffect, useRef, useState } from "react";

const NUM = /\d[\d,]*/;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const reduced = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/**
 * A line of text whose first number counts up (or down) to its new value in under half a second when it changes.
 * The page's first draw shows the real number at once (so what the server drew is what the phone draws); only a change
 * later, or a number that appears after the page is already open (`fromZero`), animates. Screen readers get the final text only.
 */
export default function CountText({ text, fromZero = false, duration = 450 }) {
  const m = NUM.exec(text);
  const target = m ? Number(m[0].replace(/,/g, "")) : null;
  const [shown, setShown] = useState(fromZero && target ? 0 : target);
  const at = useRef(fromZero && target ? 0 : target);

  useEffect(() => {
    if (target == null) return;
    const from = at.current;
    if (from === target) return;
    if (reduced()) {
      at.current = target;
      return setShown(target);
    }
    let raf;
    let t0;
    const tick = (now) => {
      t0 ??= now;
      const k = Math.min(1, (now - t0) / duration);
      const v = Math.round(from + (target - from) * ease(k));
      at.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  if (!m) return text;
  const grouped = m[0].includes(",");
  const num = shown == null ? m[0] : grouped ? shown.toLocaleString("en-IN") : String(shown);
  return (
    <>
      <span aria-hidden="true">
        {text.slice(0, m.index)}
        <span className="tabular-nums">{num}</span>
        {text.slice(m.index + m[0].length)}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}
