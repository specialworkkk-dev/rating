"use client";

import { useEffect, useRef, useState } from "react";
import { heardText, listenerOf, listensIn, QUICK_MS, RETRY_MS, spokenQuery, voiceLangs, voiceNext, voiceProblem } from "@/lib/voiceCore";

const LISTEN_MS = 12_000; // never listens longer than this
const SAY_MS = 10_000; // how long a message stays (in the new look the search box stays on top of the screen, and the message with it)
const LAST_WORDS_MS = 2000; // after stopping, how long the browser may take for the last words
const BEGIN_MS = 5000; // allowed to use the microphone, but not listening after this long: it hangs

const cant = new Set(); // languages this phone said it can't listen in: not tried again until the page is opened anew

/** May this site use the microphone already? (Otherwise the phone may be showing its question, and nothing may hurry that.) */
const mayListen = async () => {
  try {
    return (await navigator.permissions.query({ name: "microphone" })).state === "granted";
  } catch {
    return false;
  }
};

/**
 * Listening to the customer (the search box) or to a lari owner (components/SpeakProduct.jsx), with the phone's own browser (nothing is sent to us). `on`: the admin's switch; `q`: what is in the search box;
 * `onText(words)`: what was said, at most `max` letters of it. Gives { ready, state: "" | "ask" (waiting for the microphone) | "wait" (it was busy: trying again) | "hear", heard, as (the language it listens in, when it is not the app's), problem (a text key), toggle, cancel }.
 */
export function useVoice({ on, lang, q, onText, max }) {
  const [ready, setReady] = useState(false); // known only on the phone, so the server and the first drawing have no button
  const [state, setState] = useState("");
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  const [as, setAs] = useState("");
  const now = useRef(null); // the listening that is going on: { stop, cancel }
  const say = useRef(onText);
  say.current = onText;

  useEffect(() => setReady(Boolean(on && listenerOf(window))), [on]);

  const cancel = () => now.current?.cancel();

  function start() {
    const SR = listenerOf(window);
    if (!SR) return setReady(false);
    let rec = null; // the browser's listener now; a try that failed is followed by a new one
    let text = "";
    let hearing = false;
    let timer = 0;
    let allowed = false;
    const all = voiceLangs(lang);
    const langs = all.some((l) => !cant.has(l)) ? all.filter((l) => !cant.has(l)) : all;
    let at = 0;
    let same = 0;
    const drop = () => {
      const old = rec;
      rec = null; // from here on its events are not listened to
      try {
        old?.abort(); // the microphone is let go, whatever the browser thinks
      } catch {}
    };
    const end = (use, why) => {
      if (now.current !== me) return; // over already
      now.current = null;
      clearTimeout(timer);
      setState("");
      setHeard("");
      drop();
      if (!use) return;
      const words = spokenQuery(text, max);
      if (words) say.current(words);
      else setProblem(voiceProblem(why));
    };
    const me = {
      busy: () => hearing || rec === null, // not while the phone asks for the microphone: its question hides the page on some phones
      hearing: () => hearing,
      cancel: () => end(false),
      stop: () => {
        clearTimeout(timer);
        timer = setTimeout(() => end(true, "quiet"), LAST_WORDS_MS);
        me.stopping = true;
        try {
          rec.stop();
        } catch {
          end(true, "quiet");
        }
      },
    };
    const over = (error) => {
      if (now.current !== me) return;
      const go = text || me.stopping ? "" : voiceNext({ error, same, left: langs.length - 1 - at, allowed, online: navigator.onLine !== false });
      if (!go) return end(true, error);
      if (error === "language-not-supported") cant.add(langs[at]);
      const wait = go === "same" ? RETRY_MS[same] : error === "language-not-supported" ? 0 : RETRY_MS[0];
      if (go === "same") same++;
      else at++;
      clearTimeout(timer);
      hearing = false;
      drop();
      setState("wait");
      timer = setTimeout(listen, wait);
    };
    const listen = () => {
      const r = (rec = new SR());
      const mine = () => now.current === me && rec === r;
      let since = 0;
      clearTimeout(timer);
      setAs(listensIn(langs[at], lang));
      r.lang = langs[at];
      r.interimResults = true;
      r.continuous = false;
      r.maxAlternatives = 1;
      r.onstart = () => {
        if (!mine()) return;
        clearTimeout(timer);
        hearing = true;
        since = Date.now();
        setState("hear");
        timer = setTimeout(me.stop, LISTEN_MS);
      };
      r.onresult = (e) => {
        if (!mine()) return;
        text = heardText(e.results) || text; // (some phones end with an empty answer after the words)
        setHeard(text);
        if (text && e.results[e.results.length - 1]?.isFinal) end(true);
      };
      r.onerror = (e) => mine() && over(e.error);
      r.onend = () => mine() && over(since && Date.now() - since > QUICK_MS ? "quiet" : "ended");
      try {
        r.start();
      } catch {
        return over("aborted");
      }
      mayListen().then((yes) => {
        if (!mine()) return;
        allowed = yes;
        if (yes && !since) timer = setTimeout(() => mine() && !since && over("stuck"), BEGIN_MS);
      });
    };
    now.current = me;
    setProblem("");
    setHeard("");
    setState("ask");
    listen();
  }

  // Typing, another language, the switch going off, or leaving the app: it stops listening.
  useEffect(() => {
    cancel();
    setProblem("");
  }, [q, lang, on]);
  useEffect(() => {
    const away = () => document.hidden && now.current?.busy() && cancel();
    document.addEventListener("visibilitychange", away);
    window.addEventListener("pagehide", cancel); // another language opens the page anew: the microphone must be free for it
    return () => {
      document.removeEventListener("visibilitychange", away);
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, []);

  useEffect(() => {
    if (!problem) return;
    const id = setTimeout(() => setProblem(""), SAY_MS);
    return () => clearTimeout(id);
  }, [problem]);

  // A second tap: what was heard so far is searched for. Before it listens there is nothing yet, so it is simply off.
  const toggle = () => {
    const me = now.current;
    if (!me) start();
    else if (me.hearing()) me.stop();
    else me.cancel();
  };

  return { ready, state, heard, as, problem, cancel, toggle };
}
