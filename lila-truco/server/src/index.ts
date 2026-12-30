import express from "express";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.js";
import { Actions } from "./actions.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não foi configurada.");
const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false }, max: 5 });
const db = drizzle(pool, { schema });
await pool.query(`CREATE TABLE IF NOT EXISTS rooms (
 id SERIAL PRIMARY KEY, code TEXT NOT NULL UNIQUE, mode TEXT NOT NULL, team_size INTEGER NOT NULL,
 target INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'lobby', host_player_id INTEGER,
 state_json TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 1,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS players (
 id SERIAL PRIMARY KEY, room_id INTEGER NOT NULL, token TEXT NOT NULL, nickname TEXT NOT NULL,
 character TEXT NOT NULL DEFAULT 'lila-feliz', team INTEGER, seat INTEGER, ready INTEGER NOT NULL DEFAULT 0,
 is_bot INTEGER NOT NULL DEFAULT 0, last_seen_at BIGINT NOT NULL DEFAULT 0, joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS players_room_id_idx ON players(room_id);`);
const app = express();
app.use(express.json({ limit: "1mb" }));
app.get("/health", (_req,res) => res.json({ ok: true }));
app.post("/actions", async (req,res) => {
 try {
  const name = req.body?.action as keyof typeof Actions;
  const action = Actions[name];
  if (!action) { res.status(404).json({ error: "Ação não encontrada." }); return; }
  const args = action.request.parse(req.body?.args ?? {});
  const ctx = { db: <T,>() => db as any, invalidateQueries: () => {} };
  const result = await action.handler(ctx, args as never);
  const data = action.response.parse(result);
  res.json({ data });
 } catch (error) {
  res.status(400).json({ error: error instanceof Error ? error.message : "Erro inesperado." });
 }
});
const clientDist = new URL("../../client/dist", import.meta.url).pathname;
app.use(express.static(clientDist));
app.get("*", (_req,res) => res.sendFile(clientDist + "/index.html"));
const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", () => console.log("Lila Truco online na porta " + port));
