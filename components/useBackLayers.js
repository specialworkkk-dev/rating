"use client";

import { useEffect, useRef } from "react";

// Every open layer on the screen, the newest last, shared by all who use the hook: one press of Back closes only the top one.
const layers = [];
let ignore = 0; // popstates we caused ourselves
let listening = false;

function onPop() {
  if (ignore > 0) {
    ignore -= 1;
    return;
  }
  layers.pop()?.close();
}

/**
 * Makes the phone's Back button step back inside a screen instead of leaving it.
 * `depth` is how many "layers" are open on top of the base view (a later step,
 * an open preview...). Each new layer adds one browser history entry; pressing
 * Back calls `onBack()` (which should close the top layer). When a layer is
 * closed by a button instead, the extra entry is removed again.
 */
export function useBackLayers(depth, onBack) {
  const me = useRef({ pushed: 0, back: onBack });
  me.current.back = onBack;

  useEffect(() => {
    if (!listening) {
      window.addEventListener("popstate", onPop);
      listening = true;
    }
    const mine = me.current;
    // Gone from the screen with a layer still open: nothing is left to close.
    return () => {
      for (let i = layers.length - 1; i >= 0; i--) if (layers[i].owner === mine) layers.splice(i, 1);
      mine.pushed = 0;
    };
  }, []);

  useEffect(() => {
    const mine = me.current;
    if (depth > mine.pushed) {
      while (mine.pushed < depth) {
        mine.pushed += 1;
        // A layer's step is still on the same product (if one is open): going back onto it must not close that product.
        const sheet = window.history.state?.nbSheet;
        window.history.pushState(sheet ? { nbSheet: sheet } : null, "");
        layers.push({
          owner: mine,
          close: () => {
            mine.pushed -= 1;
            mine.back();
          },
        });
      }
    } else if (depth < mine.pushed) {
      const n = mine.pushed - depth;
      mine.pushed = depth;
      let left = n;
      for (let i = layers.length - 1; i >= 0 && left > 0; i--) {
        if (layers[i].owner !== mine) continue;
        layers.splice(i, 1);
        left -= 1;
      }
      ignore += 1; // one popstate comes from this jump
      window.history.go(-n);
    }
  }, [depth]);
}
