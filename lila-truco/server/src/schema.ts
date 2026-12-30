// LILA TRUCO — Etapa 1 schema.
// rooms: one row per game room; the authoritative match state (including
// private hands) lives in state_json and is only ever returned filtered
// per-player by the actions. players: one row per seat in a room, keyed by
// the guest's secret device token.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const rooms = sqliteTable("rooms", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  mode: text("mode", { enum: ["paulista", "mineiro"] }).notNull(),
  teamSize: integer("team_size").notNull(),
  target: integer("target").notNull(),
  status: text("status", { enum: ["lobby", "playing", "finished"] })
    .notNull()
    .default("lobby"),
  hostPlayerId: integer("host_player_id"),
  stateJson: text("state_json").notNull().default("{}"),
  version: integer("version").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const players = sqliteTable("players", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  roomId: integer("room_id").notNull(),
  token: text("token").notNull(),
  nickname: text("nickname").notNull(),
  character: text("character").notNull().default("lila-feliz"),
  team: integer("team"), // 0 = Time Roxo, 1 = Time Rosa, null = sem time
  seat: integer("seat"),
  ready: integer("ready", { mode: "boolean" }).notNull().default(false),
  isBot: integer("is_bot", { mode: "boolean" }).notNull().default(false),
  lastSeenAt: integer("last_seen_at").notNull().default(0),
  joinedAt: integer("joined_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
