"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { suggest, suggestable } from "@/lib/suggestCore";

const ID = "nb-suggest";

/**
 * Suggestions while a search is typed. `on`: the admin's switch; `lists`: the shops the phone has (several lists); `onPick(text)`.
 * Gives { items, at (the one chosen with the arrow keys), input (props for the search box), list (props for the list), pick, typed }.
 */
export function useSuggest({ on, q, lists, category, under, onPick }) {
  const [open, setOpen] = useState(false); // only while the customer is in the box: what is put there by voice or a tap asks for nothing
  const [at, setAt] = useState(-1);
  const box = useRef(null);
  const show = Boolean(on && open);
  const names = useMemo(() => (show ? suggestable(lists.flatMap((l) => l || []), { category, under }) : []), [show, category, under, ...lists]);
  const items = useMemo(() => (show ? suggest(names, q) : []), [show, names, q]);
  useEffect(() => setAt(-1), [q, show]);
  const now = at < items.length ? at : -1;

  const close = () => setOpen(false);
  const pick = (text) => {
    close();
    box.current?.blur(); // the phone's keyboard goes, and the results are in sight
    onPick(text);
  };
  const input = on
    ? {
        role: "combobox",
        "aria-autocomplete": "list",
        "aria-expanded": items.length > 0,
        "aria-controls": items.length ? ID : undefined,
        "aria-activedescendant": now >= 0 ? `${ID}-${now}` : undefined,
        onFocus: (e) => {
          box.current = e.currentTarget;
          setOpen(true);
        },
        onBlur: close,
      }
    : {};
  /** True when the key was for the suggestions (the box then does nothing with it). */
  const key = (e) => {
    if (e.key === "Enter") {
      if (now < 0 || e.nativeEvent.isComposing) {
        close();
        return false;
      }
      e.preventDefault();
      pick(items[now].text);
      return true;
    }
    if (!items.length) return false;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown") setAt(now + 1 >= items.length ? 0 : now + 1);
    else if (e.key === "ArrowUp") setAt(now <= 0 ? items.length - 1 : now - 1);
    else return false;
    e.preventDefault();
    return true;
  };
  return { on: Boolean(on), items, at: now, input, key, pick, typed: () => on && setOpen(true), id: ID };
}
