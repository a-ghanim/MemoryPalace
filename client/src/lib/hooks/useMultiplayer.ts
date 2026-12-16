import { create } from "zustand";
import type { PalaceData } from "@shared/schema";
import { useMemoryPalace } from "@/lib/stores/useMemoryPalace";

export interface RemotePlayer {
  id: string;
  name: string;
  position: [number, number, number];
  rotation: number;
  color: string;
}

type ServerMessage =
  | { type: "room_joined"; roomId: string; you: RemotePlayer; others: RemotePlayer[]; palace: PalaceData }
  | { type: "player_joined"; player: RemotePlayer }
  | { type: "player_left"; playerId: string }
  | { type: "player_moved"; playerId: string; position: RemotePlayer["position"]; rotation: number }
  | { type: "error"; message: string };

interface MultiplayerState {
  status: "idle" | "connecting" | "in-room";
  roomId: string | null;
  you: RemotePlayer | null;
  remotePlayers: RemotePlayer[];
  error: string | null;

  /** Opens a room around the palace on screen. */
  share: (playerName: string) => void;
  /** Enters somebody else's room and opens their palace. */
  join: (roomId: string, playerName: string) => void;
  leave: () => void;
  sendPosition: (position: [number, number, number], rotation: number) => void;
}

export const invitedRoom = () => new URLSearchParams(window.location.search).get("visit");
export const inviteLink = (roomId: string) => `${window.location.origin}/?visit=${roomId}`;

const showInviteInAddress = (roomId: string | null) =>
  window.history.replaceState(null, "", roomId ? inviteLink(roomId) : "/");

const ALONE = { status: "idle", roomId: null, you: null, remotePlayers: [] } as const;

let socket: WebSocket | null = null;

export const useMultiplayer = create<MultiplayerState>((set, get) => {
  const enter = (firstMessage: object) => {
    socket?.close();
    const ws = new WebSocket(`${window.location.origin.replace(/^http/, "ws")}/ws/multiplayer`);
    socket = ws;
    set({ ...ALONE, remotePlayers: [], status: "connecting", error: null });

    ws.onopen = () => ws.send(JSON.stringify(firstMessage));
    ws.onmessage = (event) => {
      if (ws === socket) receive(JSON.parse(event.data));
    };
    ws.onclose = () => {
      if (ws !== socket) return;
      socket = null;
      const { status, error } = get();
      const reason = status === "in-room" ? "The connection closed. You're walking alone now." : "Couldn't connect. Try again in a minute.";
      if (status === "in-room") showInviteInAddress(null);
      set({ ...ALONE, remotePlayers: [], error: status === "idle" ? error : reason });
    };
  };

  const receive = (message: ServerMessage) => {
    const { remotePlayers } = get();
    switch (message.type) {
      case "room_joined":
        // The host already has this palace open, with its own saved state.
        if (useMemoryPalace.getState().phase === "input") useMemoryPalace.getState().visitPalace(message.palace);
        showInviteInAddress(message.roomId);
        return set({ status: "in-room", roomId: message.roomId, you: message.you, remotePlayers: message.others });
      case "player_joined":
        return set({ remotePlayers: [...remotePlayers, message.player] });
      case "player_left":
        return set({ remotePlayers: remotePlayers.filter((player) => player.id !== message.playerId) });
      case "player_moved":
        return set({
          remotePlayers: remotePlayers.map((player) =>
            player.id === message.playerId
              ? { ...player, position: message.position, rotation: message.rotation }
              : player,
          ),
        });
      case "error":
        set({ ...ALONE, remotePlayers: [], error: message.message });
        socket?.close();
    }
  };

  return {
    ...ALONE,
    remotePlayers: [],
    error: null,

    share: (playerName) =>
      enter({ type: "create_room", playerName, palace: useMemoryPalace.getState().palaceData() }),
    join: (roomId, playerName) => enter({ type: "join_room", roomId, playerName }),
    leave: () => {
      const ws = socket;
      socket = null;
      ws?.close();
      showInviteInAddress(null);
      set({ ...ALONE, remotePlayers: [], error: null });
    },
    sendPosition: (position, rotation) => {
      if (socket?.readyState === WebSocket.OPEN && get().status === "in-room") {
        socket.send(JSON.stringify({ type: "move", position, rotation }));
      }
    },
  };
});
