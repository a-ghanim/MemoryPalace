import { useCallback, useEffect, useRef, useState } from "react";

// The Web Speech API is not in TypeScript's DOM types, so the little of it we use is written here.
interface Heard { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Listener {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: Heard) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type Maker = new () => Listener;

const maker = (): Maker | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const canListen = () => maker() !== null;

const REASONS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or type the answer.",
  "service-not-allowed": "This browser won't take speech here. Type the answer instead.",
  "no-speech": "Heard nothing. Try again.",
  "audio-capture": "No microphone found.",
  network: "Speech needs a connection. Type the answer instead.",
  "language-not-supported": "This browser can't hear that language. Type the answer instead.",
};

/**
 * One utterance at a time. The microphone is asked for only when start() is called.
 * onText gets the words so far, interim ones included, then the final ones.
 * lang is empty to use the browser's own language.
 */
export function useListen(lang: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const live = useRef<Listener | null>(null);
  const text = useRef(onText);
  text.current = onText;

  const stop = useCallback(() => live.current?.stop(), []);
  const start = useCallback(() => {
    const Listening = maker();
    if (!Listening || live.current) return;
    setProblem("");
    const heard = new Listening();
    if (lang) heard.lang = lang;
    heard.continuous = false;
    heard.interimResults = true;
    heard.onresult = (event) => {
      const said = Array.from(event.results as ArrayLike<ArrayLike<{ transcript: string }>>)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (said) text.current(said);
    };
    heard.onerror = (event) => {
      if (event.error !== "aborted") setProblem(REASONS[event.error] ?? "Couldn't hear that. Try again, or type it.");
    };
    heard.onend = () => {
      live.current = null;
      setListening(false);
    };
    live.current = heard;
    try {
      heard.start();
      setListening(true);
    } catch {
      live.current = null;
      setProblem("Couldn't start the microphone. Type the answer instead.");
    }
  }, [lang]);

  useEffect(() => () => live.current?.abort(), []);
  return { listening, problem, start, stop, clear: () => setProblem("") };
}
