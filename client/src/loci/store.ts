import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isDue, makeId, newReview, placed, schedule, type Mark, type Memory, type Palace } from "./model";
import { offRetiredRooms, restand, starter, type Starter } from "./starters";

export type Screen = "home" | "make" | "place" | "walk" | "recall" | "done";

interface Session {
  /** Ids still to recall this session, in walk order; a miss goes to the back. */
  queue: string[];
  got: number;
  missed: number;
}

interface State {
  palaces: Palace[];
  openId: string | null;
  screen: Screen;
  stop: number;
  session: Session | null;
  open: (id: string, screen: Screen) => void;
  home: () => void;
  addStarter: (which: Starter) => string;
  create: (name: string, memories: Pick<Memory, "answer" | "fact">[], by: number | null, place: string) => string;
  update: (id: string, change: (palace: Palace) => Palace) => void;
  remove: (id: string) => void;
  setStop: (stop: number) => void;
  startRecall: (all?: boolean) => void;
  mark: (memoryId: string, mark: Mark) => void;
}

export const usePalaces = create<State>()(
  persist(
    (set, get) => ({
      palaces: [],
      openId: null,
      screen: "home",
      stop: 0,
      session: null,
      open: (id, screen) => set({ openId: id, screen, stop: 0, session: null }),
      home: () => set({ screen: "home", session: null }),
      addStarter: (which) => {
        const palace = starter(which);
        set({ palaces: [palace, ...get().palaces] });
        return palace.id;
      },
      create: (name, memories, by, place) => {
        const now = Date.now();
        const palace: Palace = {
          id: makeId(), name, place, by, createdAt: now, updatedAt: now,
          memories: memories.map((m) => ({ ...m, id: makeId(), image: "", spot: "", at: null, from: null, review: newReview() })),
        };
        set({ palaces: [palace, ...get().palaces] });
        return palace.id;
      },
      update: (id, change) =>
        set({ palaces: get().palaces.map((palace) => (palace.id === id ? { ...change(palace), updatedAt: Date.now() } : palace)) }),
      remove: (id) => set({ palaces: get().palaces.filter((palace) => palace.id !== id), openId: null, screen: "home" }),
      setStop: (stop) => set({ stop }),
      startRecall: (all = false) => {
        const palace = get().palaces.find((p) => p.id === get().openId);
        if (!palace) return;
        const ready = placed(palace);
        const due = all ? ready : ready.filter((memory) => isDue(memory));
        set({ screen: "recall", session: { queue: (due.length ? due : ready).map((m) => m.id), got: 0, missed: 0 } });
      },
      mark: (memoryId, mark) => {
        const { openId, session } = get();
        if (!session) return;
        get().update(openId!, (palace) => ({
          ...palace,
          memories: palace.memories.map((m) => (m.id === memoryId ? { ...m, review: schedule(m.review, mark, palace.by) } : m)),
        }));
        const [, ...rest] = session.queue;
        const queue = mark === "again" ? [...rest, memoryId] : rest;
        const next = { queue, got: session.got + (mark === "again" ? 0 : 1), missed: session.missed + (mark === "again" ? 1 : 0) };
        set({ session: next, screen: queue.length ? "recall" : "done" });
      },
    }),
    {
      name: "memory-palace:loci",
      version: 4,
      partialize: (state) => ({ palaces: state.palaces }),
      // Version 2 retired the painted bedroom for the sunny flat; version 3 moved the flat's stops further in, and version 4 onto its walkable floor.
      migrate: (saved) => {
        const state = saved as { palaces?: Palace[] };
        return { ...state, palaces: (state.palaces ?? []).map((palace) => restand(offRetiredRooms(palace))) } as State;
      },
    },
  ),
);

export const useOpenPalace = () => usePalaces((state) => state.palaces.find((palace) => palace.id === state.openId) ?? null);
