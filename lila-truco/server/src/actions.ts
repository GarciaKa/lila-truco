// LILA TRUCO — ações do servidor (Etapa 1).
// O servidor é a fonte oficial: distribui cartas, valida turno/truco e
// só devolve a mão do próprio jogador. Identidade de convidado = token
// secreto guardado no aparelho (nunca compartilhado), o que permite
// reconexão ao mesmo assento/cartas/placar.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, eq } from "drizzle-orm";
import * as schema from "./schema";
import {
  advance as engineAdvance,
  callRaise as engineCallRaise,
  decideMao11,
  emptyState,
  forfeit,
  playCard as enginePlayCard,
  respondRaise as engineRespondRaise,
  shuffle,
  startMatch,
  type GameState,
  type Mode,
  type Team,
} from "./engine";
import { BOT_POOL, botDecide, botReaction } from "./bot";

type Room = typeof schema.rooms.$inferSelect;
type Player = typeof schema.players.$inferSelect;

const tokenSchema = z.string().min(8).max(80);
const nicknameSchema = z.string().trim().min(1, "Escolha um apelido.").max(24);
const characterSchema = z.string().min(1).max(40);
const codeSchema = z.string().trim().min(4).max(12);

const cardSchema = z.object({ rank: z.string(), suit: z.string() });
const teamSchema = z.union([z.literal(0), z.literal(1)]);

const playerViewSchema = z.object({
  id: z.number(),
  nickname: z.string(),
  character: z.string(),
  team: z.number().nullable(),
  seat: z.number().nullable(),
  ready: z.boolean(),
  online: z.boolean(),
  cardsLeft: z.number(),
  isHost: z.boolean(),
  isBot: z.boolean(),
});

const gameViewSchema = z.object({
  phase: z.string(),
  scores: z.array(z.number()),
  seats: z.array(z.number()),
  seatTeams: z.array(z.number()),
  dealerSeat: z.number(),
  handNumber: z.number(),
  vira: cardSchema.nullable(),
  currentTrick: z.array(
    z.object({
      playerId: z.number(),
      seat: z.number(),
      team: z.number(),
      card: cardSchema,
    }),
  ),
  trickNumber: z.number(),
  trickResults: z.array(z.union([z.number(), z.literal("tie")])),
  leaderSeat: z.number(),
  turnSeat: z.number(),
  handValue: z.number(),
  pendingRaise: z
    .object({
      byTeam: z.number(),
      byPlayerId: z.number(),
      proposedValue: z.number(),
      previousValue: z.number(),
    })
    .nullable(),
  lastRaiseByTeam: z.number().nullable(),
  raisesLocked: z.boolean(),
  mao11: z
    .object({ team: z.number(), valueIfPlay: z.number(), valueIfRun: z.number() })
    .nullable(),
  trickWinner: z.object({ team: z.union([z.number(), z.literal("tie")]), seat: z.number() }).nullable(),
  handResult: z
    .object({ winnerTeam: z.number().nullable(), points: z.number(), reason: z.string() })
    .nullable(),
  winnerTeam: z.number().nullable(),
  phaseSince: z.number(),
  countdownEndsAt: z.number(),
  reactions: z.array(z.object({ playerId: z.number(), kind: z.string(), at: z.number() })),
  lastEvent: z
    .object({
      type: z.string(),
      text: z.string(),
      at: z.number(),
      playerId: z.number().optional(),
      team: z.number().optional(),
    })
    .nullable(),
  startedAt: z.number(),
  finishedAt: z.number().nullable(),
  forfeitByTeam: z.number().nullable(),
});

const roomViewSchema = z.object({
  code: z.string(),
  mode: z.enum(["paulista", "mineiro"]),
  teamSize: z.number(),
  target: z.number(),
  status: z.enum(["lobby", "playing", "finished"]),
  version: z.number(),
  capacity: z.number(),
  hostPlayerId: z.number().nullable(),
  you: z.object({
    playerId: z.number(),
    nickname: z.string(),
    character: z.string(),
    team: z.number().nullable(),
    seat: z.number().nullable(),
    ready: z.boolean(),
    isHost: z.boolean(),
    hand: z.array(cardSchema),
    teamHands: z.array(z.object({ playerId: z.number(), cards: z.array(cardSchema) })),
  }),
  players: z.array(playerViewSchema),
  game: gameViewSchema,
});

type RoomView = z.infer<typeof roomViewSchema>;

function normalizeCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const digits = cleaned.replace(/^LILA/, "");
  if (/^\d{4}$/.test(digits)) return `LILA-${digits}`;
  return cleaned;
}

function parseState(room: Room): GameState {
  try {
    const parsed = JSON.parse(room.stateJson) as Partial<GameState>;
    return { ...emptyState(), ...parsed };
  } catch {
    return emptyState();
  }
}

async function loadRoom(ctx: Ctx, rawCode: string): Promise<Room> {
  const code = normalizeCode(rawCode);
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.rooms).where(eq(schema.rooms.code, code)).limit(1);
  const room = rows[0];
  if (!room) throw new Error("Sala não encontrada. Confira o código e tente de novo.");
  return room;
}

async function loadPlayers(ctx: Ctx, roomId: number): Promise<Player[]> {
  const db = ctx.db<typeof schema>();
  return db
    .select()
    .from(schema.players)
    .where(eq(schema.players.roomId, roomId))
    .orderBy(asc(schema.players.id));
}

function memberOf(players: Player[], token: string): Player {
  const me = players.find((p) => p.token === token);
  if (!me) throw new Error("Você não está nesta sala.");
  return me;
}

/** Salva o estado com controle de concorrência pela versão da sala. */
async function saveState(
  ctx: Ctx,
  room: Room,
  state: GameState,
  opts?: { status?: Room["status"]; bump?: boolean },
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const bump = opts?.bump !== false;
  const nextVersion = bump ? room.version + 1 : room.version;
  const updated = await db
    .update(schema.rooms)
    .set({
      stateJson: JSON.stringify(state),
      version: nextVersion,
      status: opts?.status ?? room.status,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.rooms.id, room.id), eq(schema.rooms.version, room.version)))
    .returning({ id: schema.rooms.id });
  if (updated.length === 0) {
    throw new Error("A sala mudou agora mesmo. Aguarde um instante e tente de novo.");
  }
  return nextVersion;
}

async function bumpRoom(ctx: Ctx, room: Room): Promise<void> {
  const db = ctx.db<typeof schema>();
  const updated = await db
    .update(schema.rooms)
    .set({ version: room.version + 1, updatedAt: new Date() })
    .where(and(eq(schema.rooms.id, room.id), eq(schema.rooms.version, room.version)))
    .returning({ id: schema.rooms.id });
  if (updated.length === 0) {
    throw new Error("A sala mudou agora mesmo. Aguarde um instante e tente de novo.");
  }
}

function buildView(room: Room, players: Player[], me: Player, state: GameState): RoomView {
  const now = Date.now();
  const showTeamHands =
    state.phase === "mao11" && state.mao11 !== null && me.team === state.mao11.team;
  return {
    code: room.code,
    mode: room.mode,
    teamSize: room.teamSize,
    target: room.target,
    status: room.status,
    version: room.version,
    capacity: room.teamSize * 2,
    hostPlayerId: room.hostPlayerId,
    you: {
      playerId: me.id,
      nickname: me.nickname,
      character: me.character,
      team: me.team,
      seat: me.seat,
      ready: me.ready,
      isHost: room.hostPlayerId === me.id,
      hand: state.hands[String(me.id)] ?? [],
      teamHands: showTeamHands
        ? players
            .filter((p) => p.team === me.team && p.id !== me.id)
            .map((p) => ({ playerId: p.id, cards: state.hands[String(p.id)] ?? [] }))
        : [],
    },
    players: players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      character: p.character,
      team: p.team,
      seat: p.seat,
      ready: p.ready,
      online: p.isBot || now - p.lastSeenAt < 12000,
      cardsLeft: (state.hands[String(p.id)] ?? []).length,
      isHost: room.hostPlayerId === p.id,
      isBot: p.isBot,
    })),
    game: {
      phase: state.phase,
      scores: [...state.scores],
      seats: state.seats,
      seatTeams: state.seatTeams,
      dealerSeat: state.dealerSeat,
      handNumber: state.handNumber,
      vira: state.vira,
      currentTrick: state.currentTrick,
      trickNumber: state.trickNumber,
      trickResults: state.trickResults,
      leaderSeat: state.leaderSeat,
      turnSeat: state.turnSeat,
      handValue: state.handValue,
      pendingRaise: state.pendingRaise,
      lastRaiseByTeam: state.lastRaiseByTeam,
      raisesLocked: state.raisesLocked,
      mao11: state.mao11,
      trickWinner: state.trickWinner,
      handResult: state.handResult,
      winnerTeam: state.winnerTeam,
      phaseSince: state.phaseSince,
      countdownEndsAt: state.countdownEndsAt,
      reactions: state.reactions.slice(-16),
      lastEvent: state.lastEvent,
      startedAt: state.startedAt,
      finishedAt: state.finishedAt,
      forfeitByTeam: state.forfeitByTeam,
    },
  };
}

async function viewFor(ctx: Ctx, rawCode: string, token: string): Promise<RoomView> {
  const room = await loadRoom(ctx, rawCode);
  const players = await loadPlayers(ctx, room.id);
  const me = memberOf(players, token);
  return buildView(room, players, me, parseState(room));
}

function checkVersion(room: Room, version: number | undefined): void {
  if (version !== undefined && version !== room.version) {
    throw new Error("A mesa mudou agora mesmo. Veja o estado atual e tente de novo.");
  }
}

/**
 * Se a mesa está cheia, equilibrada e todos prontos, começa a partida
 * (contagem + distribuição pelo motor). Retorna true se começou.
 */
async function maybeStart(
  ctx: Ctx,
  room: Room,
  players: Player[],
  stateOverride?: GameState,
): Promise<boolean> {
  const capacity = room.teamSize * 2;
  const roxo = players.filter((p) => p.team === 0);
  const dourado = players.filter((p) => p.team === 1);
  const canStart =
    players.length === capacity &&
    roxo.length === room.teamSize &&
    dourado.length === room.teamSize &&
    players.every((p) => p.ready);
  if (!canStart) return false;
  const db = ctx.db<typeof schema>();
  const state = stateOverride ?? parseState(room);
  startMatch(state, roxo.map((p) => p.id), dourado.map((p) => p.id));
  for (let seat = 0; seat < state.seats.length; seat++) {
    await db
      .update(schema.players)
      .set({ seat })
      .where(eq(schema.players.id, state.seats[seat] as number));
  }
  await saveState(ctx, room, state, { status: "playing" });
  return true;
}

function botToken(roomId: number): string {
  return `bot-${roomId}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

/** Identidade de robô ainda não usada na sala (nome + personagem variados). */
function pickBotIdentity(players: Player[]): { nickname: string; character: string } {
  const used = new Set(players.map((p) => p.nickname));
  const free = BOT_POOL.filter((b) => !used.has(b.nickname));
  const pool = free.length > 0 ? free : BOT_POOL;
  return pool[Math.floor(Math.random() * pool.length)] as (typeof BOT_POOL)[number];
}

/** Time com vaga e menos jogadores (para equilibrar ao adicionar robô). */
function teamWithVacancy(room: Room, players: Player[]): Team | null {
  const roxo = players.filter((p) => p.team === 0).length;
  const dourado = players.filter((p) => p.team === 1).length;
  if (roxo <= dourado && roxo < room.teamSize) return 0;
  if (dourado < room.teamSize) return 1;
  if (roxo < room.teamSize) return 0;
  return null;
}

const REACTIONS = [
  "😂", "👀", "😎", "🤡", "🔥", "😭", "👏", "😱", "💜",
  "Boa jogada!", "Quero ver!", "Essa é minha!", "Não acredito!", "Bora!", "Foi por pouco!",
];

export const Actions = {
  createRoom: defineAction({
    description: "Cria uma sala de truco (Paulista ou Mineiro, 1x1/2x2/3x3) e entra nela como anfitrião.",
    request: z.object({
      token: tokenSchema,
      nickname: nicknameSchema,
      character: characterSchema,
      mode: z.enum(["paulista", "mineiro"]),
      teamSize: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      target: z.union([z.literal(12), z.literal(15)]),
    }),
    response: z.object({ code: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let room: Room | undefined;
      for (let attempt = 0; attempt < 12 && !room; attempt++) {
        const code = `LILA-${1000 + Math.floor(Math.random() * 9000)}`;
        const existing = await db
          .select({ id: schema.rooms.id })
          .from(schema.rooms)
          .where(eq(schema.rooms.code, code))
          .limit(1);
        if (existing.length > 0) continue;
        const inserted = await db
          .insert(schema.rooms)
          .values({
            code,
            mode: args.mode,
            teamSize: args.teamSize,
            target: args.target,
            status: "lobby",
            stateJson: JSON.stringify(emptyState()),
          })
          .returning();
        room = inserted[0];
      }
      if (!room) throw new Error("Não consegui criar a sala agora. Tente de novo.");
      const insertedPlayer = await db
        .insert(schema.players)
        .values({
          roomId: room.id,
          token: args.token,
          nickname: args.nickname,
          character: args.character,
          team: 0,
          lastSeenAt: Date.now(),
        })
        .returning();
      const host = insertedPlayer[0];
      if (!host) throw new Error("Não consegui entrar na sala criada.");
      await db
        .update(schema.rooms)
        .set({ hostPlayerId: host.id })
        .where(eq(schema.rooms.id, room.id));
      ctx.invalidateQueries();
      return { code: room.code };
    },
  }),

  createBotMatch: defineAction({
    description: "Cria uma partida 1x1 contra o robô e já entra direto no jogo.",
    request: z.object({
      token: tokenSchema,
      nickname: nicknameSchema,
      character: characterSchema,
      mode: z.enum(["paulista", "mineiro"]),
      target: z.union([z.literal(12), z.literal(15)]),
    }),
    response: z.object({ code: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let room: Room | undefined;
      for (let attempt = 0; attempt < 12 && !room; attempt++) {
        const code = `LILA-${1000 + Math.floor(Math.random() * 9000)}`;
        const existing = await db
          .select({ id: schema.rooms.id })
          .from(schema.rooms)
          .where(eq(schema.rooms.code, code))
          .limit(1);
        if (existing.length > 0) continue;
        const inserted = await db
          .insert(schema.rooms)
          .values({
            code,
            mode: args.mode,
            teamSize: 1,
            target: args.target,
            status: "lobby",
            stateJson: JSON.stringify(emptyState()),
          })
          .returning();
        room = inserted[0];
      }
      if (!room) throw new Error("Não consegui criar a partida agora. Tente de novo.");
      const hostRows = await db
        .insert(schema.players)
        .values({
          roomId: room.id,
          token: args.token,
          nickname: args.nickname,
          character: args.character,
          team: 0,
          ready: true,
          lastSeenAt: Date.now(),
        })
        .returning();
      const host = hostRows[0];
      if (!host) throw new Error("Não consegui entrar na partida criada.");
      const botRows = await db
        .insert(schema.players)
        .values({
          roomId: room.id,
          token: botToken(room.id),
          nickname: "Robô Bolt",
          character: "robo",
          team: 1,
          ready: true,
          isBot: true,
          lastSeenAt: Date.now(),
        })
        .returning();
      const bot = botRows[0];
      if (!bot) throw new Error("O robô não conseguiu sentar à mesa.");
      await db
        .update(schema.rooms)
        .set({ hostPlayerId: host.id })
        .where(eq(schema.rooms.id, room.id));
      room.hostPlayerId = host.id;
      await maybeStart(ctx, room, [host, bot], emptyState());
      ctx.invalidateQueries();
      return { code: room.code };
    },
  }),

  previewRoom: defineAction({
    description: "Mostra um resumo público da sala (modo, vagas, status) antes de entrar.",
    request: z.object({ code: codeSchema }),
    response: z.object({
      exists: z.boolean(),
      code: z.string(),
      mode: z.enum(["paulista", "mineiro"]).nullable(),
      teamSize: z.number(),
      target: z.number(),
      status: z.enum(["lobby", "playing", "finished"]).nullable(),
      playerCount: z.number(),
      botCount: z.number(),
      capacity: z.number(),
    }),
    async handler(ctx, args) {
      const code = normalizeCode(args.code);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.rooms).where(eq(schema.rooms.code, code)).limit(1);
      const room = rows[0];
      if (!room) {
        return {
          exists: false, code, mode: null, teamSize: 0, target: 0,
          status: null, playerCount: 0, botCount: 0, capacity: 0,
        };
      }
      const players = await loadPlayers(ctx, room.id);
      return {
        exists: true,
        code: room.code,
        mode: room.mode,
        teamSize: room.teamSize,
        target: room.target,
        status: room.status,
        playerCount: players.length,
        botCount: players.filter((p) => p.isBot).length,
        capacity: room.teamSize * 2,
      };
    },
  }),

  joinRoom: defineAction({
    description: "Entra numa sala pelo código (ou reconecta ao mesmo assento se já era membro).",
    request: z.object({
      token: tokenSchema,
      nickname: nicknameSchema,
      character: characterSchema,
      code: codeSchema,
    }),
    response: z.object({ code: z.string(), reconnected: z.boolean() }),
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      const db = ctx.db<typeof schema>();
      const players = await loadPlayers(ctx, room.id);
      const existing = players.find((p) => p.token === args.token);
      if (existing) {
        await db
          .update(schema.players)
          .set({ nickname: args.nickname, character: args.character, lastSeenAt: Date.now() })
          .where(eq(schema.players.id, existing.id));
        ctx.invalidateQueries();
        return { code: room.code, reconnected: true };
      }
      if (room.status === "playing") {
        throw new Error("Essa partida já começou. Peça uma nova sala para a turma.");
      }
      if (room.status === "finished") {
        throw new Error("Essa partida já terminou. Peça o código de uma nova sala.");
      }
      const capacity = room.teamSize * 2;
      if (players.length >= capacity) {
        throw new Error("A sala está cheia.");
      }
      const roxo = players.filter((p) => p.team === 0).length;
      const dourado = players.filter((p) => p.team === 1).length;
      let team: Team | null = null;
      if (roxo <= dourado && roxo < room.teamSize) team = 0;
      else if (dourado < room.teamSize) team = 1;
      else if (roxo < room.teamSize) team = 0;
      await db.insert(schema.players).values({
        roomId: room.id,
        token: args.token,
        nickname: args.nickname,
        character: args.character,
        team,
        lastSeenAt: Date.now(),
      });
      await bumpRoom(ctx, room);
      ctx.invalidateQueries();
      return { code: room.code, reconnected: false };
    },
  }),

  getRoom: defineAction({
    description: "Estado atual da sala filtrado para o jogador (só a própria mão é revelada).",
    request: z.object({ token: tokenSchema, code: codeSchema }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const now = Date.now();
      if (now - me.lastSeenAt > 5000) {
        const db = ctx.db<typeof schema>();
        await db
          .update(schema.players)
          .set({ lastSeenAt: now })
          .where(eq(schema.players.id, me.id));
        me.lastSeenAt = now;
      }
      return buildView(room, players, me, parseState(room));
    },
  }),

  updateProfile: defineAction({
    description: "Atualiza apelido e personagem do jogador na sala de espera.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      nickname: nicknameSchema,
      character: characterSchema,
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.players)
        .set({ nickname: args.nickname, character: args.character, lastSeenAt: Date.now() })
        .where(eq(schema.players.id, me.id));
      await bumpRoom(ctx, room);
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  chooseTeam: defineAction({
    description: "Escolhe Time Roxo ou Time Rosa na sala de espera, respeitando as vagas.",
    request: z.object({ token: tokenSchema, code: codeSchema, team: teamSchema }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      if (room.status !== "lobby") throw new Error("Os times já estão fechados.");
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const inTeam = players.filter((p) => p.team === args.team && p.id !== me.id).length;
      if (inTeam >= room.teamSize) {
        throw new Error(args.team === 0 ? "O Time Roxo está cheio." : "O Time Rosa está cheio.");
      }
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.players)
        .set({ team: args.team, ready: false })
        .where(eq(schema.players.id, me.id));
      await bumpRoom(ctx, room);
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  sortTeams: defineAction({
    description: "Sorteia os times de forma equilibrada (só o anfitrião, na sala de espera).",
    request: z.object({ token: tokenSchema, code: codeSchema }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      if (room.status !== "lobby") throw new Error("Os times já estão fechados.");
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      if (room.hostPlayerId !== me.id) throw new Error("Só quem criou a sala sorteia os times.");
      const shuffled = shuffle(players);
      const db = ctx.db<typeof schema>();
      for (let i = 0; i < shuffled.length; i++) {
        const p = shuffled[i] as Player;
        const team: Team = i < Math.ceil(shuffled.length / 2) ? 0 : 1;
        await db
          .update(schema.players)
          .set({ team, ready: false })
          .where(eq(schema.players.id, p.id));
      }
      await bumpRoom(ctx, room);
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  setReady: defineAction({
    description: "Marca pronto; quando a sala está cheia, equilibrada e todos prontos, a partida começa.",
    request: z.object({ token: tokenSchema, code: codeSchema, ready: z.boolean() }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      if (room.status !== "lobby") throw new Error("A partida já começou.");
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      if (args.ready && me.team === null) throw new Error("Escolha um time antes de ficar pronto.");
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.players)
        .set({ ready: args.ready, lastSeenAt: Date.now() })
        .where(eq(schema.players.id, me.id));
      me.ready = args.ready;

      if (!(await maybeStart(ctx, room, players))) {
        await bumpRoom(ctx, room);
      }
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  addBot: defineAction({
    description: "Adiciona um robô numa vaga da sala de espera (só o anfitrião); com fill, completa a mesa.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      fill: z.boolean().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      if (room.status !== "lobby") throw new Error("A partida já começou.");
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      if (room.hostPlayerId !== me.id) {
        throw new Error("Só quem criou a sala adiciona robôs.");
      }
      const capacity = room.teamSize * 2;
      if (players.length >= capacity) throw new Error("A sala já está cheia.");
      const db = ctx.db<typeof schema>();
      const toAdd = args.fill ? capacity - players.length : 1;
      for (let i = 0; i < toAdd; i++) {
        const identity = pickBotIdentity(players);
        const inserted = await db
          .insert(schema.players)
          .values({
            roomId: room.id,
            token: botToken(room.id),
            nickname: identity.nickname,
            character: identity.character,
            team: teamWithVacancy(room, players),
            ready: true,
            isBot: true,
            lastSeenAt: Date.now(),
          })
          .returning();
        const bot = inserted[0];
        if (!bot) throw new Error("O robô não conseguiu sentar à mesa.");
        players.push(bot);
      }
      if (!(await maybeStart(ctx, room, players))) {
        await bumpRoom(ctx, room);
      }
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  removeBot: defineAction({
    description: "Remove um robô da sala de espera (só o anfitrião).",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      playerId: z.number().int(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      if (room.status !== "lobby") throw new Error("A partida já começou.");
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      if (room.hostPlayerId !== me.id) {
        throw new Error("Só quem criou a sala remove robôs.");
      }
      const target = players.find((p) => p.id === args.playerId);
      if (!target || !target.isBot) throw new Error("Esse jogador não é um robô.");
      const db = ctx.db<typeof schema>();
      await db.delete(schema.players).where(eq(schema.players.id, target.id));
      await bumpRoom(ctx, room);
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  botStep: defineAction({
    description: "Executa a próxima ação de um robô (jogar, pedir/responder truco ou decidir a mão especial), se for a vez dele.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      version: z.number().int().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const state = parseState(room);
      const current = () => buildView(room, players, me, state);
      // Outro aparelho já fez o robô agir (ou a mesa mudou): devolve o atual.
      if (args.version !== undefined && args.version !== room.version) return current();
      if (room.status !== "playing") return current();

      const byId = new Map(players.map((p) => [p.id, p]));
      let actor: Player | undefined;
      if (state.phase === "mao11" && state.mao11) {
        const teamPlayers = players.filter((p) => p.team === state.mao11?.team);
        if (teamPlayers.length > 0 && teamPlayers.every((p) => p.isBot)) {
          actor = teamPlayers[0];
        }
      } else if (state.phase === "playing" && state.pendingRaise) {
        const responding = players.filter((p) => p.team !== state.pendingRaise?.byTeam);
        if (responding.length > 0 && responding.every((p) => p.isBot)) {
          actor = responding[0];
        }
      } else if (state.phase === "playing") {
        const turnId = state.seats[state.turnSeat];
        const turnPlayer = turnId !== undefined ? byId.get(turnId) : undefined;
        if (turnPlayer?.isBot) actor = turnPlayer;
      }
      if (!actor) return current();

      const mode = room.mode as Mode;
      const decision = botDecide(state, mode, room.target, actor.id);
      if (!decision) return current();
      const result =
        decision.kind === "play"
          ? enginePlayCard(state, mode, room.target, actor.id, decision.cardId)
          : decision.kind === "raise"
            ? engineCallRaise(state, mode, actor.id)
            : decision.kind === "respond"
              ? engineRespondRaise(state, mode, room.target, actor.id, decision.response)
              : decideMao11(state, mode, room.target, actor.id, decision.play);
      if (!result.ok) return current();

      const reaction = botReaction(decision);
      if (reaction) {
        state.reactions = [
          ...state.reactions.slice(-15),
          { playerId: actor.id, kind: reaction, at: Date.now() },
        ];
      }
      await saveState(ctx, room, state, {
        status: state.phase === "finished" ? "finished" : "playing",
      });
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  playCard: defineAction({
    description: "Joga uma carta da própria mão, validando vez e posse no servidor.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      cardId: z.string().min(3).max(12),
      version: z.number().int().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      checkVersion(room, args.version);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const state = parseState(room);
      const result = enginePlayCard(state, room.mode as Mode, room.target, me.id, args.cardId);
      if (!result.ok) throw new Error(result.error);
      await saveState(ctx, room, state, {
        status: state.phase === "finished" ? "finished" : "playing",
      });
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  callRaise: defineAction({
    description: "Pede truco/seis/nove/doze (ou dez no Mineiro) na sua vez de jogar.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      version: z.number().int().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      checkVersion(room, args.version);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const state = parseState(room);
      const result = engineCallRaise(state, room.mode as Mode, me.id);
      if (!result.ok) throw new Error(result.error);
      await saveState(ctx, room, state);
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  respondRaise: defineAction({
    description: "Responde a um pedido de truco: aceitar, correr ou aumentar.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      response: z.enum(["accept", "run", "raise"]),
      version: z.number().int().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      checkVersion(room, args.version);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const state = parseState(room);
      const result = engineRespondRaise(
        state, room.mode as Mode, room.target, me.id, args.response,
      );
      if (!result.ok) throw new Error(result.error);
      await saveState(ctx, room, state, {
        status: state.phase === "finished" ? "finished" : "playing",
      });
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  mao11Decision: defineAction({
    description: "Decide a mão de onze/dez: jogar valendo mais ou correr.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      play: z.boolean(),
      version: z.number().int().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      checkVersion(room, args.version);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const state = parseState(room);
      const result = decideMao11(state, room.mode as Mode, room.target, me.id, args.play);
      if (!result.ok) throw new Error(result.error);
      await saveState(ctx, room, state, {
        status: state.phase === "finished" ? "finished" : "playing",
      });
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  advance: defineAction({
    description: "Avança contagem inicial, fim de rodada ou fim de mão após a pausa de exibição.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      version: z.number().int().optional(),
    }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      const players = await loadPlayers(ctx, room.id);
      memberOf(players, args.token);
      const state = parseState(room);
      const result = engineAdvance(state, room.mode as Mode, room.target);
      if (!result.ok) {
        // Outro aparelho já avançou ou a pausa ainda não acabou: devolve o estado atual.
        return buildView(room, players, memberOf(players, args.token), state);
      }
      await saveState(ctx, room, state);
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),

  sendReaction: defineAction({
    description: "Envia uma reação rápida (emoji ou frase pronta) sincronizada para a mesa.",
    request: z.object({
      token: tokenSchema,
      code: codeSchema,
      kind: z.string().min(1).max(20),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      if (!REACTIONS.includes(args.kind)) throw new Error("Reação não permitida.");
      for (let attempt = 0; attempt < 3; attempt++) {
        const room = await loadRoom(ctx, args.code);
        const players = await loadPlayers(ctx, room.id);
        const me = memberOf(players, args.token);
        const state = parseState(room);
        state.reactions = [
          ...state.reactions.slice(-15),
          { playerId: me.id, kind: args.kind, at: Date.now() },
        ];
        try {
          await saveState(ctx, room, state, { bump: false });
          ctx.invalidateQueries();
          return { ok: true };
        } catch {
          // estado mudou ao mesmo tempo; tenta de novo com a versão nova
        }
      }
      throw new Error("Não consegui enviar a reação agora.");
    },
  }),

  leaveRoom: defineAction({
    description: "Sai da sala; durante a partida, sair é desistir e a equipe adversária vence.",
    request: z.object({ token: tokenSchema, code: codeSchema }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const room = await loadRoom(ctx, args.code);
      const players = await loadPlayers(ctx, room.id);
      const me = memberOf(players, args.token);
      const db = ctx.db<typeof schema>();
      if (room.status === "playing") {
        const state = parseState(room);
        const result = forfeit(state, me.id);
        if (!result.ok) throw new Error(result.error);
        await saveState(ctx, room, state, { status: "finished" });
        ctx.invalidateQueries();
        return { ok: true };
      }
      await db.delete(schema.players).where(eq(schema.players.id, me.id));
      const remaining = players.filter((p) => p.id !== me.id);
      const remainingHumans = remaining.filter((p) => !p.isBot);
      if (remainingHumans.length === 0) {
        // Só restaram robôs: a sala acaba junto.
        for (const p of remaining) {
          await db.delete(schema.players).where(eq(schema.players.id, p.id));
        }
        await db.delete(schema.rooms).where(eq(schema.rooms.id, room.id));
      } else {
        if (room.hostPlayerId === me.id) {
          await db
            .update(schema.rooms)
            .set({ hostPlayerId: (remainingHumans[0] as Player).id })
            .where(eq(schema.rooms.id, room.id));
        }
        await bumpRoom(ctx, room);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  rematch: defineAction({
    description: "Revanche: volta a sala para a espera com os mesmos jogadores e times.",
    request: z.object({ token: tokenSchema, code: codeSchema }),
    response: roomViewSchema,
    async handler(ctx, args) {
      const room = await loadRoom(ctx, args.code);
      if (room.status !== "finished") throw new Error("A partida ainda não terminou.");
      const players = await loadPlayers(ctx, room.id);
      memberOf(players, args.token);
      const db = ctx.db<typeof schema>();
      // Robôs já voltam prontos; se há uma só pessoa na mesa (ex.: solo
      // contra o robô), a revanche começa direto, sem passar pela espera.
      const humans = players.filter((p) => !p.isBot);
      for (const p of players) {
        p.ready = p.isBot || humans.length === 1;
        p.seat = null;
        await db
          .update(schema.players)
          .set({ ready: p.ready, seat: null })
          .where(eq(schema.players.id, p.id));
      }
      if (!(await maybeStart(ctx, room, players, emptyState()))) {
        await saveState(ctx, room, emptyState(), { status: "lobby" });
      }
      ctx.invalidateQueries();
      return viewFor(ctx, args.code, args.token);
    },
  }),
} satisfies ActionsModule;
