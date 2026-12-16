import { create } from "zustand";

interface Ride {
  /** The station being travelled to, or waited at. */
  stop: number;
  arrived: boolean;
  /** Where the visitor has turned their head, in radians. */
  look: { yaw: number; pitch: number };
  go: (stop: number) => void;
  setArrived: (arrived: boolean) => void;
}

export const useRide = create<Ride>((set) => ({
  stop: 0,
  arrived: false,
  look: { yaw: 0, pitch: 0 },
  go: (stop) => set({ stop, arrived: false }),
  setArrived: (arrived) => set({ arrived }),
}));
