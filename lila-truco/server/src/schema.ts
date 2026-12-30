import { boolean, integer, pgTable, serial, text, timestamp, bigint } from "drizzle-orm/pg-core";
export const rooms = pgTable("rooms", {
 id: serial("id").primaryKey(), code: text("code").notNull().unique(), mode: text("mode").$type<"paulista" | "mineiro">().notNull(),
 teamSize: integer("team_size").notNull(), target: integer("target").notNull(), status: text("status").$type<"lobby" | "playing" | "finished">().notNull().default("lobby"),
 hostPlayerId: integer("host_player_id"), stateJson: text("state_json").notNull().default("{}"), version: integer("version").notNull().default(1),
 createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at",{withTimezone:true}).notNull().defaultNow(),
});
export const players = pgTable("players", {
 id: serial("id").primaryKey(), roomId: integer("room_id").notNull(), token: text("token").notNull(), nickname: text("nickname").notNull(),
 character: text("character").notNull().default("lila-feliz"), team: integer("team"), seat: integer("seat"), ready: boolean("ready").notNull().default(false),
 isBot: boolean("is_bot").notNull().default(false), lastSeenAt: bigint("last_seen_at",{mode:"number"}).notNull().default(0),
 joinedAt: timestamp("joined_at",{withTimezone:true}).notNull().defaultNow(),
});
