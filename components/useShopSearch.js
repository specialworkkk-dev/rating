"use client";

import { useMemo, useState } from "react";
import useAnswer from "@/components/useAnswer";
import { cleanWord, searchRows } from "@/lib/shopSearchCore";

/**
 * The typed text of a shop search box and the shops that fit it. `first`: { rows, total } as the server sent them with the page.
 * When those are all the shops there are, the search is done right here; otherwise the server is asked (lib/shopSearch.js).
 */
export default function useShopSearch(screen, first) {
  const [q, setQ] = useState("");
  const word = cleanWord(q);
  const whole = first.rows.length >= first.total;
  const { data, loading, error, retry } = useAnswer(word && !whole ? `/api/admin/deals/shop-search?${new URLSearchParams({ for: screen, q: word })}` : null);
  const here = useMemo(() => (whole ? searchRows(screen, first.rows, word) : null), [whole, screen, first, word]);
  const found = !word ? first : here ? { rows: here, total: here.length } : data || { rows: [], total: 0 };
  return { q, setQ, rows: found.rows, total: found.total, loading, error, retry };
}
