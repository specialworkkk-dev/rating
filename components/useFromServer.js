"use client";

import { useState } from "react";

/**
 * A form keeps what it started with. When the server's values change under it (a saved copy of the page was shown first, or
 * another admin changed something), `take` puts the new ones into the boxes, so an old value can't be saved back.
 */
export function useFromServer(value, take) {
  const now = JSON.stringify(value);
  const [seen, setSeen] = useState(now);
  if (now !== seen) {
    setSeen(now);
    take();
  }
}
