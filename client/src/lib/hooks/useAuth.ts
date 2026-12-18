import { create } from "zustand";

interface User {
  id: string;
  /** Guests have no username. */
  username: string | null;
}

interface AuthState {
  user: User | null;
  /** Asks who is signed in. True if the server answered, so "nobody" can be told from "offline". */
  checkAuth: () => Promise<boolean>;
  /** Makes sure there is somebody to save for: a guest, if nobody has signed in. */
  ensureUser: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  /** Deletes the signed-in account and everything saved under it. `username` is typed to confirm. */
  deleteAccount: (username: string) => Promise<void>;
}

async function post<T = User>(path: string, body: object = {}): Promise<T> {
  const response = await fetch(`/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error("Can't reach the server. Check your connection and try again.");
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,

  checkAuth: async () => {
    const response = await fetch("/api/auth/me").catch(() => null);
    if (!response?.ok) return false;
    set({ user: await response.json() });
    return true;
  },
  ensureUser: async () => {
    if (!get().user) set({ user: await post("guest") });
  },
  login: async (username, password) => set({ user: await post("login", { username, password }) }),
  register: async (username, password) => set({ user: await post("register", { username, password }) }),
  logout: async () => {
    await post("logout");
    set({ user: null });
  },
  changePassword: async (current, next) => {
    await post("password", { current, next });
  },
  deleteAccount: async (username) => {
    await post("delete", { username });
    set({ user: null });
  },
}));
