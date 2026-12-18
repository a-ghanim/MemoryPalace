import { useAuth } from "@/lib/hooks/useAuth";
import type { Palace } from "./model";
import { offRetiredRooms } from "./starters";
import { usePalaces } from "./store";

/**
 * The browser keeps every palace. This copies changes to the server, as a guest until you sign
 * in, so they survive a cleared browser and follow you to another device.
 */
let sent = new Map<string, number>();
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;

async function pull() {
  const reply = await fetch("/api/loci/palaces").catch(() => null);
  if (!reply?.ok) return;
  const theirs = (await reply.json()) as Palace[];
  const mine = new Map(usePalaces.getState().palaces.map((p) => [p.id, p]));
  for (const saved of theirs) {
    sent.set(saved.id, saved.updatedAt);
    const palace = offRetiredRooms(saved); // a moved palace has a newer date, so it is sent back
    const here = mine.get(palace.id);
    if (!here || here.updatedAt < palace.updatedAt) mine.set(palace.id, palace);
  }
  usePalaces.setState({ palaces: [...mine.values()].sort((a, b) => b.updatedAt - a.updatedAt) });
}

async function push() {
  const palaces = usePalaces.getState().palaces;
  const changed = palaces.filter((p) => sent.get(p.id) !== p.updatedAt && p.memories.length);
  const gone = [...sent.keys()].filter((id) => !palaces.some((p) => p.id === id));
  if (!changed.length && !gone.length) return;
  try {
    await useAuth.getState().ensureUser();
  } catch {
    return; // Offline, or guests are closed for today: the browser copy still holds.
  }
  for (const palace of changed) {
    const reply = await fetch(`/api/loci/palaces/${palace.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(palace) }).catch(() => null);
    if (reply?.ok) sent.set(palace.id, palace.updatedAt);
  }
  for (const id of gone) {
    const reply = await fetch(`/api/loci/palaces/${id}`, { method: "DELETE" }).catch(() => null);
    if (reply?.ok) sent.delete(id);
  }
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
}

/** After signing in, the account's palaces join the ones here. */
export async function afterSignIn() {
  sent = new Map();
  await pull();
  await push();
}
