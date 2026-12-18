import { create } from "zustand";
import { useAuth } from "@/lib/hooks/useAuth";
import { makeId, type Palace } from "./model";
import { offRetiredRooms } from "./starters";
import { usePalaces } from "./store";

/**
 * The browser keeps every palace. This copies changes to the server, as a guest until you sign
 * in, so they survive a cleared browser and follow you to another device.
 *
 * `sent` is what the server is known to hold, palace id to the edit date it has. It is kept in
 * this browser too, so that a palace missing from the server on the next visit can be told apart:
 * one that was in `sent` was deleted on another device, one that was not is new here.
 */
const KEY = "memory-palace:loci:synced";
let sent = new Map<string, number>();
try {
  sent = new Map(JSON.parse(localStorage.getItem(KEY) ?? "[]") as [string, number][]);
} catch {
  /* An unreadable list is the same as an empty one. */
}
const remember = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify([...sent]));
  } catch {
    /* Storage full or off: the next visit just treats every palace as new. */
  }
};

/** Palaces the server refused, by the edit date refused, so the same copy isn't sent again. */
const refused = new Map<string, number>();
/** After the server says this browser is no longer signed in, nothing is sent until it is again. */
let paused = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;
let pulledAt = 0;

/** Why some palaces are not on the server, in words for the person. Empty when all are. */
export const useSyncNote = create<{ note: string }>(() => ({ note: "" }));
const say = (note: string) => useSyncNote.setState({ note });

const lostSession = () => {
  const was = useAuth.getState().user;
  useAuth.setState({ user: null });
  if (was?.username) {
    paused = true;
    say("You were signed out. Sign in again to keep saving across devices.");
  }
};

const named = () => Boolean(useAuth.getState().user?.username);

/** Takes the server's copy of a palace when it is newer than the one here. */
function take(saved: Palace) {
  const palace = offRetiredRooms(saved); // a moved palace has a newer date, so it is sent back
  sent.set(saved.id, saved.updatedAt);
  usePalaces.setState((state) => {
    const here = state.palaces.find((p) => p.id === saved.id);
    if (here && here.updatedAt >= palace.updatedAt) return state;
    const rest = state.palaces.filter((p) => p.id !== saved.id);
    return { palaces: [palace, ...rest].sort((a, b) => b.updatedAt - a.updatedAt) };
  });
}

async function pull() {
  if (paused) return;
  const reply = await fetch("/api/loci/palaces").catch(() => null);
  if (reply?.status === 401) return lostSession();
  if (!reply?.ok) return;
  const theirs = (await reply.json()) as Palace[];
  pulledAt = Date.now();

  // On a signed-in account, a palace this browser sent before that is no longer there was deleted
  // on another device. One edited here since then stays, and goes back up.
  if (named()) {
    const there = new Set(theirs.map((p) => p.id));
    const mine = usePalaces.getState().palaces;
    const dropped = new Set<string>();
    for (const [id, at] of sent) {
      if (there.has(id)) continue;
      sent.delete(id);
      if (mine.find((p) => p.id === id)?.updatedAt === at) dropped.add(id);
    }
    if (dropped.size) usePalaces.setState((state) => ({ palaces: state.palaces.filter((p) => !dropped.has(p.id)) }));
  }

  for (const saved of theirs) take(saved);
  remember();
}

let pushing = false;
let again = false;

async function push() {
  if (pushing) {
    again = true;
    return;
  }
  pushing = true;
  try {
    do {
      again = false;
      await pushOnce();
    } while (again);
  } finally {
    pushing = false;
  }
}

async function pushOnce() {
  if (paused) return;
  const palaces = usePalaces.getState().palaces;
  const changed = palaces.filter((p) => p.memories.length && sent.get(p.id) !== p.updatedAt && refused.get(p.id) !== p.updatedAt);
  const gone = [...sent.keys()].filter((id) => !palaces.some((p) => p.id === id));
  if (!changed.length && !gone.length) return;
  try {
    await useAuth.getState().ensureUser();
  } catch {
    return; // Offline, or guests are closed for today: the browser copy still holds.
  }
  let problem = "";
  for (const palace of changed) {
    const reply = await fetch(`/api/loci/palaces/${palace.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(palace) }).catch(() => null);
    if (!reply) return;
    if (reply.ok) {
      const body = (await reply.json().catch(() => ({}))) as { kept?: Palace };
      if (body.kept) take(body.kept); // another device saved a newer edit first
      else sent.set(palace.id, palace.updatedAt);
    } else if (reply.status === 409) {
      // The id is under another account, left over from one that used this browser. Keep the palace under a new one.
      usePalaces.setState((state) => ({
        palaces: state.palaces.map((p) => (p.id === palace.id ? { ...p, id: makeId() } : p)),
        openId: state.openId === palace.id ? null : state.openId,
      }));
      again = true;
    } else if (reply.status === 401) {
      return lostSession();
    } else if (reply.status === 429) {
      return;
    } else {
      refused.set(palace.id, palace.updatedAt);
      problem = ((await reply.json().catch(() => null)) as { error?: string } | null)?.error ?? "Some palaces could not be saved.";
    }
    remember();
  }
  for (const id of gone) {
    const reply = await fetch(`/api/loci/palaces/${id}`, { method: "DELETE" }).catch(() => null);
    if (reply?.status === 401) return lostSession();
    if (reply?.ok) sent.delete(id);
  }
  remember();
  say(problem);
}

export function startSync() {
  if (started) return;
  started = true;
  void (async () => {
    await useAuth.getState().checkAuth();
    if (useAuth.getState().user) await pull();
    await push();
  })();
  usePalaces.subscribe((state, before) => {
    if (state.palaces === before.palaces) return;
    clearTimeout(timer);
    timer = setTimeout(() => void push(), 1500);
  });
  // Coming back to the tab picks up what was saved or deleted on another device meanwhile.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !named() || Date.now() - pulledAt < 30_000) return;
    void pull().then(push);
  });
}

/** After signing in, the account's palaces join the ones here. */
export async function afterSignIn() {
  paused = false;
  refused.clear();
  say("");
  await pull();
  await push();
}

/** The palaces were this person's, so they leave this browser with them. */
export function forgetPalaces() {
  clearTimeout(timer);
  sent = new Map();
  refused.clear();
  remember();
  say("");
  usePalaces.setState({ palaces: [], openId: null, screen: "home", stop: 0, session: null });
}

/**
 * Signs out, after the last changes have reached the account, and clears this browser's palaces
 * so the next person here doesn't inherit them. Returns why it didn't, in plain words.
 */
export async function signOut(): Promise<string | null> {
  await push();
  const waiting = usePalaces.getState().palaces.filter((p) => p.memories.length && sent.get(p.id) !== p.updatedAt).length;
  if (waiting) {
    return `${waiting === 1 ? "One palace isn't" : `${waiting} palaces aren't`} saved to your account yet, and signing out would lose ${waiting === 1 ? "it" : "them"}. Check your connection and try again.`;
  }
  try {
    await useAuth.getState().logout();
  } catch (e) {
    return (e as Error).message;
  }
  forgetPalaces();
  return null;
}
