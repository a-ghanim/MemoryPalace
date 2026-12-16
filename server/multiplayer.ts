import { randomBytes } from "node:crypto";
import { z } from "zod";
import { palaceSchema, type PalaceData } from "@shared/schema";

/**
 * Visiting a palace together. The host's palace is copied to everyone who opens the invite
 * link, and everyone sees where the others stand. Rooms live in memory, are never listed
 * anywhere, and disappear when the last person leaves.
 */
const MAX = {
  connections: 60,
  connectionsPerVisitor: 12,
  rooms: 20,
  playersPerRoom: 8,
  messageLength: 100_000,
  messagesPerSecond: 25,
};
const IDLE_LIMIT = 10 * 60 * 1000;
const COLORS = ["#E4572E", "#17BEBB", "#4C6FFF", "#E0A100", "#B5179E", "#2A9D4A", "#8B5CF6", "#D6336C"];

interface Player {
  id: string;
  name: string;
  position: [number, number, number];
  rotation: number;
  color: string;
}

interface Room {
  id: string;
  palace: PalaceData;
  members: Set<Connection>;
}

interface Connection {
  socket: WebSocket;
  visitor: string;
  player: Player;
  room?: Room;
  windowStart: number;
  messages: number;
  idleTimer?: ReturnType<typeof setTimeout>;
}

const connections = new Set<Connection>();
const rooms = new Map<string, Room>();

const playerName = z.string().trim().min(1).max(30);
const coordinate = z.number().min(-200).max(200);
const messageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create_room"), playerName, palace: palaceSchema }),
  z.object({ type: z.literal("join_room"), playerName, roomId: z.string().max(40) }),
  z.object({ type: z.literal("leave_room") }),
  z.object({
    type: z.literal("move"),
    position: z.tuple([coordinate, coordinate, coordinate]),
    rotation: z.number().min(-10).max(10),
  }),
]);

const send = (connection: Connection, message: object) => {
  try {
    connection.socket.send(JSON.stringify(message));
  } catch {
    // The socket closed between our check and the send; its close handler cleans up.
  }
};

function sendToOthers(from: Connection, message: object) {
  from.room?.members.forEach((member) => member !== from && send(member, message));
}

function leaveRoom(connection: Connection) {
  const { room } = connection;
  if (!room) return;
  sendToOthers(connection, { type: "player_left", playerId: connection.player.id });
  room.members.delete(connection);
  connection.room = undefined;
  if (room.members.size === 0) rooms.delete(room.id);
}

function enterRoom(connection: Connection, room: Room, name: string) {
  leaveRoom(connection);
  connection.player.name = name;
  const taken = new Set([...room.members].map((member) => member.player.color));
  connection.player.color = COLORS.find((color) => !taken.has(color)) ?? COLORS[0];
  connection.room = room;
  sendToOthers(connection, { type: "player_joined", player: connection.player });
  send(connection, {
    type: "room_joined",
    roomId: room.id,
    you: connection.player,
    others: [...room.members].map((member) => member.player),
    palace: room.palace,
  });
  room.members.add(connection);
}

function handle(connection: Connection, data: unknown) {
  const { player } = connection;
  let parsed;
  try {
    parsed = messageSchema.safeParse(JSON.parse(String(data)));
  } catch {
    return;
  }
  if (!parsed.success) return;
  const message = parsed.data;

  switch (message.type) {
    case "create_room": {
      if (rooms.size >= MAX.rooms) {
        return send(connection, { type: "error", message: "All shared rooms are in use. Try again in a while." });
      }
      const room: Room = { id: randomBytes(9).toString("base64url"), palace: message.palace, members: new Set() };
      rooms.set(room.id, room);
      return enterRoom(connection, room, message.playerName);
    }
    case "join_room": {
      const room = rooms.get(message.roomId);
      if (!room) return send(connection, { type: "error", message: "This room has closed. Ask for a new invite link." });
      if (room.members.has(connection)) return;
      if (room.members.size >= MAX.playersPerRoom) {
        return send(connection, { type: "error", message: "This room is full." });
      }
      return enterRoom(connection, room, message.playerName);
    }
    case "leave_room":
      return leaveRoom(connection);
    case "move":
      player.position = message.position;
      player.rotation = message.rotation;
      return sendToOthers(connection, {
        type: "player_moved",
        playerId: player.id,
        position: player.position,
        rotation: player.rotation,
      });
  }
}

/** Takes over an accepted socket, or returns false when there is no room for another. */
export function connectPlayer(socket: WebSocket, visitor: string): boolean {
  const fromVisitor = [...connections].filter((connection) => connection.visitor === visitor).length;
  if (connections.size >= MAX.connections || fromVisitor >= MAX.connectionsPerVisitor) return false;

  const connection: Connection = {
    socket,
    visitor,
    player: { id: randomBytes(6).toString("base64url"), name: "Guest", position: [0, 2, 10], rotation: 0, color: COLORS[0] },
    windowStart: Date.now(),
    messages: 0,
  };
  connections.add(connection);

  const forget = () => {
    clearTimeout(connection.idleTimer);
    leaveRoom(connection);
    connections.delete(connection);
  };
  const close = (code: number, reason: string) => {
    forget();
    socket.close(code, reason);
  };
  const waitForNext = () => {
    clearTimeout(connection.idleTimer);
    connection.idleTimer = setTimeout(() => close(1000, "idle"), IDLE_LIMIT);
  };

  socket.addEventListener("message", (event) => {
    const now = Date.now();
    if (now - connection.windowStart > 1000) {
      connection.windowStart = now;
      connection.messages = 0;
    }
    connection.messages += 1;
    if (connection.messages > MAX.messagesPerSecond) return close(1008, "too many messages");
    if (typeof event.data !== "string" || event.data.length > MAX.messageLength) return close(1009, "message too big");
    waitForNext();
    handle(connection, event.data);
  });
  socket.addEventListener("close", forget);
  socket.addEventListener("error", forget);
  waitForNext();
  return true;
}
