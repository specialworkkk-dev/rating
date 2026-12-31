"use client";

import { useEffect } from "react";

const KEY = "lk"; // remembered on the phone: the "not found" page is built once and can't know which look is on

/** Marks the page as drawn in the new look (or not), so a page still loading shows the right shapes. */
export default function LkMark({ on }) {
  useEffect(() => {
    if (on == null) return; // not known yet
    if (on) document.documentElement.dataset.lk = "1";
    else delete document.documentElement.dataset.lk;
    try {
      if (on) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch {}
  }, [on]);
  return null;
}

export const lastLook = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
