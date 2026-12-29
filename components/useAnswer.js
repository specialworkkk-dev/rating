"use client";

import { useEffect, useState } from "react";

/**
 * Asks the server for `url` (null: nothing to ask) after the typing has paused, and keeps only the answer for the latest `url`:
 * a slow answer to an earlier word never replaces a newer one.
 * @returns {{ data: object | null, loading: boolean, error: string, retry: () => void }}  `data` stays the last answer while the next one is on its way
 */
export default function useAnswer(url, wait = 250) {
  const [got, setGot] = useState({ url: null, data: null, error: "" });
  const [turn, setTurn] = useState(0); // "Try again"
  useEffect(() => {
    if (!url) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(url, { signal: stop.signal, cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || "Couldn’t load the list.");
        if (!stop.signal.aborted) setGot({ url, data: json, error: "" });
      } catch (e) {
        if (!stop.signal.aborted) setGot({ url, data: null, error: e instanceof TypeError ? "No connection." : e.message });
      }
    }, wait);
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [url, wait, turn]);
  const retry = () => {
    setGot({ url: null, data: null, error: "" });
    setTurn((n) => n + 1);
  };
  return { data: url ? got.data : null, loading: Boolean(url) && got.url !== url, error: url && got.url === url ? got.error : "", retry };
}
