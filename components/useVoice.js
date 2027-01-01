"use client";

import { useEffect, useRef, useState } from "react";
import { heardText, listenerOf, spokenQuery, VOICE_LANG, voiceProblem } from "@/lib/voiceCore";

const LISTEN_MS = 12_000; // never listens longer than this
const SAY_MS = 10_000; // how long a message stays (in the new look the search box stays on top of the screen, and the message with it)
const LAST_WORDS_MS = 2000; // after stopping, how long the browser may take for the last words

/**
 * Listening to the customer (the search box) or to a lari owner (components/SpeakProduct.jsx), with the phone's own browser (nothing is sent to us). `on`: the admin's switch; `q`: what is in the search box;
 * `onText(words)`: what was said, at most `max` letters of it. Gives { ready, state: "" | "ask" (waiting for the microphone) | "hear", heard, problem (a text key), toggle, cancel }.
 */
export function useVoice({ on, lang, q, onText, max }) {
  const [ready, setReady] = useState(false); // known only on the phone, so the server and the first drawing have no button
  const [state, setState] = useState("");
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  const now = useRef(null); // the listening that is going on: { stop, cancel }
  const say = useRef(onText);
  say.current = onText;

  useEffect(() => setReady(Boolean(on && listenerOf(window))), [on]);

  const cancel = () => now.current?.cancel();

  function start() {
    const SR = listenerOf(window);
    if (!SR) return setReady(false);
    let text = "";
    let why = "vcNone";
    let hearing = false;
    let timer = 0;
    const rec = new SR();
    const end = (use) => {
      if (now.current !== me) return; // over already
      now.current = null;
      clearTimeout(timer);
      setState("");
      setHeard("");
      try {
        rec.abort(); // the microphone is let go, whatever the browser thinks
      } catch {}
      if (!use) return;
      const words = spokenQuery(text, max);
      if (words) say.current(words);
      else setProblem(why);
    };
    const me = {
      hearing: () => hearing,
      cancel: () => end(false),
      stop: () => {
        clearTimeout(timer);
        timer = setTimeout(() => end(true), LAST_WORDS_MS);
        try {
          rec.stop();
        } catch {
          end(true);
        }
      },
    };
    rec.lang = VOICE_LANG[lang] || VOICE_LANG.en;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => {
      if (now.current !== me) return;
      clearTimeout(timer);
      hearing = true;
      setState("hear");
      timer = setTimeout(me.stop, LISTEN_MS);
    };
    rec.onresult = (e) => {
      if (now.current !== me) return;
      text = heardText(e.results) || text; // (some phones end with an empty answer after the words)
      setHeard(text);
      if (text && e.results[e.results.length - 1]?.isFinal) end(true);
    };
    rec.onerror = (e) => {
      why = voiceProblem(e.error);
      end(true);
    };
    rec.onend = () => end(true);
    now.current = me;
    setProblem("");
    setHeard("");
    setState("ask");
    try {
      rec.start();
    } catch {
      why = "vcFail";
      end(true);
    }
  }

  // Typing, another language, the switch going off, or leaving the app: it stops listening.
  useEffect(() => {
    cancel();
    setProblem("");
  }, [q, lang, on]);
  useEffect(() => {
    const away = () => document.hidden && now.current?.hearing() && cancel();
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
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

  return { ready, state, heard, problem, cancel, toggle };
}
