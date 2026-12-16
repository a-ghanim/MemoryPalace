import { create } from "zustand";
import type { PalaceData } from "@shared/schema";
import type { Chunk, Sample } from "@/data/samples";
import { getSequentialRoomAssignments, layoutAlgorithms, roomPosition } from "../layout";
import { splitText } from "../splitText";
import { useAuth } from "../hooks/useAuth";

export type PalaceTemplate = "mansion" | "museum" | "garden" | "library";

export interface TemplateConfig {
  id: PalaceTemplate;
  name: string;
  description: string;
  roomNames: string[];
  colors: {
    floor: string;
    walls: string;
    accent: string;
    ambient: string;
    nodeColors: string[];
  };
  style: {
    hasColumns: boolean;
    hasDome: boolean;
    hasTorches: boolean;
    centralFeature: "crystal" | "fountain" | "tree" | "globe";
  };
}

export const PALACE_TEMPLATES: Record<PalaceTemplate, TemplateConfig> = {
  mansion: {
    id: "mansion",
    name: "Grand Mansion",
    description: "Elegant rooms with marble floors and crystal chandeliers",
    roomNames: ["Entrance Hall", "Ballroom", "Dining Room", "Drawing Room", "Master Suite", "Gallery", "Study", "Conservatory"],
    colors: {
      floor: "#c9b896",
      walls: "#f0ebe5",
      accent: "#b8860b",
      ambient: "#ffeedd",
      nodeColors: ["#4F46E5", "#7C3AED", "#EC4899", "#F59E0B", "#10B981", "#06B6D4", "#8B5CF6", "#EF4444"],
    },
    style: {
      hasColumns: true,
      hasDome: true,
      hasTorches: true,
      centralFeature: "crystal",
    },
  },
  museum: {
    id: "museum",
    name: "Ancient Museum",
    description: "Classical galleries with artifacts and statues",
    roomNames: ["Great Hall", "Egyptian Wing", "Greek Gallery", "Roman Court", "Medieval Hall", "Renaissance Room", "Modern Wing", "Archives"],
    colors: {
      floor: "#d4ccc4",
      walls: "#e8e4e0",
      accent: "#8b7355",
      ambient: "#fff8f0",
      nodeColors: ["#8B4513", "#CD853F", "#DEB887", "#D2691E", "#A0522D", "#BC8F8F", "#F4A460", "#DAA520"],
    },
    style: {
      hasColumns: true,
      hasDome: true,
      hasTorches: false,
      centralFeature: "globe",
    },
  },
  garden: {
    id: "garden",
    name: "Enchanted Garden",
    description: "Outdoor spaces with fountains and flowering paths",
    roomNames: ["Rose Garden", "Zen Grove", "Lily Pond", "Hedge Maze", "Greenhouse", "Orchard", "Meadow", "Secret Garden"],
    colors: {
      floor: "#90a868",
      walls: "#a8c090",
      accent: "#6b8e23",
      ambient: "#fffef5",
      nodeColors: ["#228B22", "#32CD32", "#00FA9A", "#7CFC00", "#ADFF2F", "#9ACD32", "#6B8E23", "#556B2F"],
    },
    style: {
      hasColumns: false,
      hasDome: false,
      hasTorches: false,
      centralFeature: "fountain",
    },
  },
  library: {
    id: "library",
    name: "Ancient Library",
    description: "Towering bookshelves and cozy reading nooks",
    roomNames: ["Main Reading Room", "Rare Books", "Map Room", "Periodicals", "Reference Hall", "Quiet Study", "Special Collections", "Archives"],
    colors: {
      floor: "#8b7355",
      walls: "#d4c4a8",
      accent: "#654321",
      ambient: "#fff5e6",
      nodeColors: ["#8B0000", "#A52A2A", "#B22222", "#DC143C", "#CD5C5C", "#F08080", "#E9967A", "#FA8072"],
    },
    style: {
      hasColumns: true,
      hasDome: true,
      hasTorches: true,
      centralFeature: "globe",
    },
  },
};

export interface SpacedRepetitionData {
  lastReviewed: number | null;
  nextReview: number;
  interval: number;
  easeFactor: number;
  repetitions: number;
  streak: number;
}

export interface MemoryNode {
  id: string;
  content: string;
  title: string;
  mnemonic?: string;
  keywords?: string[];
  category?: string;
  position: [number, number, number];
  roomIndex: number;
  localIndex?: number;
  color: string;
  srs?: SpacedRepetitionData;
}

export interface Room {
  id: string;
  name: string;
  position: [number, number, number];
  nodes: string[];
}

export type AppPhase = "input" | "exploring" | "review";

export type ReviewQuality = "again" | "hard" | "good" | "easy";

export interface SavedPalace {
  id: string;
  name: string;
  template: PalaceTemplate;
  updatedAt: string;
}

export type LayoutAlgorithm = "circular" | "linear" | "spiral" | "grid" | "random";

interface MemoryPalaceState {
  phase: AppPhase;
  nodes: MemoryNode[];
  rooms: Room[];
  selectedNodeId: string | null;
  inputContent: string;
  selectedTemplate: PalaceTemplate;
  layoutAlgorithm: LayoutAlgorithm;
  currentPalaceId: string | null;
  palaceName: string;
  savedPalaces: SavedPalace[];
  isLoading: boolean;
  /** Something the visitor should know, shown until they dismiss it. */
  notice: string;
  reviewQueue: string[];
  currentReviewIndex: number;
  showAnswer: boolean;

  setPhase: (phase: AppPhase) => void;
  setInputContent: (content: string) => void;
  setTemplate: (template: PalaceTemplate) => void;
  setLayoutAlgorithm: (algorithm: LayoutAlgorithm) => void;
  setPalaceName: (name: string) => void;
  setNotice: (notice: string) => void;
  openSample: (sample: Sample) => void;
  generatePalace: () => Promise<void>;
  /** Opens a palace somebody else is sharing. */
  visitPalace: (palace: PalaceData) => void;
  palaceData: () => PalaceData;
  selectNode: (id: string | null) => void;
  updateNodeContent: (id: string, content: string) => void;
  reset: () => void;
  savePalace: () => Promise<boolean>;
  loadPalace: (id: string) => Promise<void>;
  deletePalace: (id: string) => Promise<void>;
  fetchSavedPalaces: () => Promise<void>;

  startReviewSession: () => void;
  submitReview: (quality: ReviewQuality) => void;
  toggleShowAnswer: () => void;
  getNodesNeedingReview: () => MemoryNode[];
  getDueCount: () => number;
}

const generateId = () => Math.random().toString(36).substring(2, 11);

export function createInitialSRS(): SpacedRepetitionData {
  return {
    lastReviewed: null,
    nextReview: Date.now(),
    interval: 1,
    easeFactor: 2.5,
    repetitions: 0,
    streak: 0,
  };
}

const FIRST_INTERVAL = { hard: 1, good: 7, easy: 14 };

/** Days until the next review grow with every success. "Again" makes it due right away. */
export function calculateNextReview(srs: SpacedRepetitionData, quality: ReviewQuality): SpacedRepetitionData {
  const now = Date.now();
  if (quality === "again") {
    return { ...srs, lastReviewed: now, nextReview: now, interval: 0, repetitions: 0, streak: 0 };
  }

  const easeFactor = Math.max(1.3, srs.easeFactor + { hard: -0.15, good: 0, easy: 0.15 }[quality]);
  const growth = { hard: 1.2, good: easeFactor, easy: easeFactor * 1.3 }[quality];
  const interval =
    srs.repetitions === 0 ? FIRST_INTERVAL[quality] : Math.max(srs.interval + 1, Math.round(srs.interval * growth));
  return {
    lastReviewed: now,
    nextReview: now + interval * 24 * 60 * 60 * 1000,
    interval,
    easeFactor,
    repetitions: srs.repetitions + 1,
    streak: srs.streak + 1,
  };
}

/** Puts each memory on its own object, three or four to a room. */
function placeChunks(chunks: Chunk[], roomNames: string[], template: PalaceTemplate, layout: LayoutAlgorithm) {
  const config = PALACE_TEMPLATES[template];
  const roomCount = Math.max(1, Math.min(Math.ceil(chunks.length / 3), 4));
  const rooms: Room[] = Array.from({ length: roomCount }, (_, i) => ({
    id: generateId(),
    name: roomNames[i] || config.roomNames[i],
    position: roomPosition(layout, i, roomCount),
    nodes: [],
  }));

  const positions = layoutAlgorithms[layout](chunks.length, roomCount, rooms);
  const assignments = getSequentialRoomAssignments(chunks.length, roomCount);
  const nodes = chunks.map((chunk, i): MemoryNode => {
    const { roomIndex, localIndex } = assignments[i];
    const id = generateId();
    rooms[roomIndex].nodes.push(id);
    return {
      id,
      title: chunk.title,
      content: chunk.content,
      mnemonic: chunk.mnemonic || undefined,
      keywords: chunk.keywords,
      category: chunk.category || undefined,
      position: positions[i],
      roomIndex,
      localIndex,
      color: config.colors.nodeColors[i % config.colors.nodeColors.length],
      srs: createInitialSRS(),
    };
  });
  return { rooms, nodes };
}

async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error("Can't reach the server. Check your connection and try again.");
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data as T;
}

const messageOf = (error: unknown) => (error as Error).message;

export const useMemoryPalace = create<MemoryPalaceState>()((set, get) => {
  const open = (chunks: Chunk[], roomNames: string[], palaceName: string, notice = "") => {
    const { selectedTemplate, layoutAlgorithm } = get();
    set({
      ...placeChunks(chunks, roomNames, selectedTemplate, layoutAlgorithm),
      palaceName,
      notice,
      phase: "exploring",
      selectedNodeId: null,
      currentPalaceId: null,
      isLoading: false,
    });
  };

  return {
    phase: "input",
    nodes: [],
    rooms: [],
    selectedNodeId: null,
    inputContent: "",
    selectedTemplate: "mansion",
    layoutAlgorithm: "circular",
    currentPalaceId: null,
    palaceName: "",
    savedPalaces: [],
    isLoading: false,
    notice: "",
    reviewQueue: [],
    currentReviewIndex: 0,
    showAnswer: false,

    setPhase: (phase) => set({ phase }),
    setInputContent: (inputContent) => set({ inputContent }),
    setTemplate: (selectedTemplate) => set({ selectedTemplate }),
    setLayoutAlgorithm: (layoutAlgorithm) => set({ layoutAlgorithm }),
    setPalaceName: (palaceName) => set({ palaceName }),
    setNotice: (notice) => set({ notice }),

    openSample: (sample) => {
      set({ inputContent: sample.chunks.map((chunk) => chunk.content).join("\n\n") });
      open(sample.chunks, sample.roomNames, sample.name);
    },

    generatePalace: async () => {
      const { inputContent } = get();
      if (!inputContent.trim()) return;
      set({ isLoading: true, notice: "" });
      try {
        const palace = await request<{ palaceName: string; roomNames: string[]; chunks: Chunk[] }>(
          "/api/parse-content",
          "POST",
          { content: inputContent },
        );
        open(palace.chunks, palace.roomNames, palace.palaceName || "My palace");
      } catch (error) {
        // No AI today, or no answer from it: the text itself still makes a palace.
        open(splitText(inputContent), [], "My palace", messageOf(error));
      }
    },

    visitPalace: (palace) =>
      set({
        nodes: palace.nodes,
        rooms: palace.rooms,
        inputContent: palace.inputContent,
        selectedTemplate: palace.template,
        layoutAlgorithm: palace.layout,
        palaceName: palace.name,
        currentPalaceId: null,
        phase: "exploring",
        selectedNodeId: null,
        notice: "",
      }),

    palaceData: () => {
      const { palaceName, selectedTemplate, layoutAlgorithm, inputContent, rooms, nodes } = get();
      return {
        name: palaceName.trim().slice(0, 80) || "My palace",
        template: selectedTemplate,
        layout: layoutAlgorithm,
        inputContent: inputContent.slice(0, 20_000),
        rooms,
        nodes,
      };
    },

    selectNode: (id) => set({ selectedNodeId: id }),

    updateNodeContent: (id, content) =>
      set({ nodes: get().nodes.map((node) => (node.id === id ? { ...node, content } : node)) }),

    reset: () =>
      set({
        phase: "input",
        nodes: [],
        rooms: [],
        selectedNodeId: null,
        inputContent: "",
        currentPalaceId: null,
        palaceName: "",
        notice: "",
      }),

    savePalace: async () => {
      const { currentPalaceId, palaceData } = get();
      set({ isLoading: true, notice: "" });
      try {
        await useAuth.getState().ensureUser();
        const saved = currentPalaceId
          ? await request<SavedPalace>(`/api/palaces/${currentPalaceId}`, "PUT", palaceData())
          : await request<SavedPalace>("/api/palaces", "POST", palaceData());
        set({ currentPalaceId: saved.id, palaceName: saved.name });
        return true;
      } catch (error) {
        set({ notice: messageOf(error) });
        return false;
      } finally {
        set({ isLoading: false });
      }
    },

    loadPalace: async (id) => {
      set({ isLoading: true, notice: "" });
      try {
        get().visitPalace(await request<PalaceData>(`/api/palaces/${id}`));
        set({ currentPalaceId: id });
      } catch (error) {
        set({ notice: messageOf(error) });
      } finally {
        set({ isLoading: false });
      }
    },

    deletePalace: async (id) => {
      try {
        await request(`/api/palaces/${id}`, "DELETE");
        set({ savedPalaces: get().savedPalaces.filter((palace) => palace.id !== id) });
      } catch (error) {
        set({ notice: messageOf(error) });
      }
    },

    fetchSavedPalaces: async () => {
      try {
        set({ savedPalaces: await request<SavedPalace[]>("/api/palaces") });
      } catch (error) {
        set({ notice: messageOf(error) });
      }
    },

    getNodesNeedingReview: () => {
      const now = Date.now();
      return get().nodes.filter((node) => !node.srs || node.srs.nextReview <= now);
    },

    getDueCount: () => get().getNodesNeedingReview().length,

    startReviewSession: () => {
      const due = get().getNodesNeedingReview();
      if (due.length === 0) return;
      set({
        reviewQueue: [...due].sort(() => Math.random() - 0.5).map((node) => node.id),
        currentReviewIndex: 0,
        showAnswer: false,
        phase: "review",
      });
    },

    toggleShowAnswer: () => set((state) => ({ showAnswer: !state.showAnswer })),

    submitReview: (quality) => {
      const { nodes, reviewQueue, currentReviewIndex, currentPalaceId, savePalace } = get();
      const reviewedId = reviewQueue[currentReviewIndex];
      if (!reviewedId) return;
      set({
        nodes: nodes.map((node) =>
          node.id === reviewedId ? { ...node, srs: calculateNextReview(node.srs ?? createInitialSRS(), quality) } : node,
        ),
        currentReviewIndex: currentReviewIndex + 1,
        showAnswer: false,
      });
      // Review dates are the point of a saved palace, so they are kept without asking.
      if (currentPalaceId && currentReviewIndex + 1 >= reviewQueue.length) void savePalace();
    },
  };
});
