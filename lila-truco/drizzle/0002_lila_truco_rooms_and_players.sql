DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL,
  team_size INTEGER NOT NULL,
  target INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'lobby',
  host_player_id INTEGER,
  state_json TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL,
  token TEXT NOT NULL,
  nickname TEXT NOT NULL,
  character TEXT NOT NULL DEFAULT 'lila-feliz',
  team INTEGER,
  seat INTEGER,
  ready INTEGER NOT NULL DEFAULT 0,
  last_seen_at INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX players_room_idx ON players (room_id);
--> statement-breakpoint
CREATE UNIQUE INDEX players_room_token_idx ON players (room_id, token);
