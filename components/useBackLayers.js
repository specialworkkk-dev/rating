"use client";

import { useEffect, useRef } from "react";

/**
 * Makes the phone's Back button step back inside a screen instead of leaving it.
 * `depth` is how many "layers" are open on top of the base view (a later step,
 * an open preview...). Each new layer adds one browser history entry; pressing
 * Back calls `onBack()` (which should close the top layer). When a layer is
 * closed by a button instead, the extra entry is removed again.
 */
export function useBackLayers(depth, onBack) {
  const pushed = useRef(0);
  const ignore = useRef(0);
  const back = useRef(onBack);
  back.current = onBack;

  useEffect(() => {
    const onPop = () => {
      if (ignore.current > 0) {
        ignore.current -= 1; // we caused this one ourselves
        return;
      }
      if (pushed.current > 0) {
        pushed.current -= 1;
        back.current();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (depth > pushed.current) {
      while (pushed.current < depth) {
        pushed.current += 1;
        window.history.pushState(null, "");
      }
    } else if (depth < pushed.current) {
      const n = pushed.current - depth;
      pushed.current = depth;
      ignore.current += 1; // one popstate comes from this jump
      window.history.go(-n);
    }
  }, [depth]);
}
