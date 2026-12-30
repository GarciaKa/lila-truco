// LILA TRUCO — motores de regras (Truco Paulista e Truco Mineiro).
// Lógica pura e autoritativa: só o servidor distribui cartas, compara
// força, decide rodadas/mãos e valida truco. O cliente apenas exibe o
// estado filtrado que recebe (a própria mão, nunca a dos adversários).

export type Mode = "paulista" | "mineiro";
export type Suit = "paus" | "copas" | "espadas" | "ouros";
export type Rank = "4" | "5" | "6" | "7" | "Q" | "J" | "K" | "A" | "2" | "3";
export type Team = 0 | 1; // 0 = Time Roxo, 1 = Time Rosa

export interface Card {
  rank: Rank;
  suit: Suit;
}

export const cardId = (c: Card): string => `${c.rank}-${c.suit}`;

export const RANKS: Rank[] = ["4", "5", "6", "7", "Q", "J", "K", "A", "2", "3"];
export const SUITS: Suit[] = ["paus", "copas", "espadas", "ouros"];

// Força das cartas comuns: 3 > 2 > A > K > J > Q > 7 > 6 > 5 > 4.
const COMMON_STRENGTH: Record<Rank, number> = {
  "4": 1, "5": 2, "6": 3, "7": 4, Q: 5, J: 6, K: 7, A: 8, "2": 9, "3": 10,
};

// Ordem de naipes das manilhas: Paus > Copas > Espadas > Ouros.
const SUIT_POWER: Record<Suit, number> = { ouros: 1, espadas: 2, copas: 3, paus: 4 };

// Manilhas fixas do Mineiro: 4♣ > 7♥ > A♠ > 7♦.
const MINEIRO_MANILHAS: Record<string, number> = {
  "4-paus": 24,
  "7-copas": 23,
  "A-espadas": 22,
  "7-ouros": 21,
};

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  return deck;
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = arr[i] as T;
    arr[i] = arr[j] as T;
    arr[j] = a;
  }
  return arr;
}

/** Rank da manilha paulista: a carta seguinte à vira (3 → 4). */
export function paulistaManilhaRank(vira: Card): Rank {
  const idx = RANKS.indexOf(vira.rank);
  return RANKS[(idx + 1) % RANKS.length] as Rank;
}

export function isManilha(mode: Mode, card: Card, vira: Card | null): boolean {
  if (mode === "mineiro") return cardId(card) in MINEIRO_MANILHAS;
  return vira !== null && card.rank === paulistaManilhaRank(vira);
}

/** Força comparável da carta no modo. Maior vence; igual empata. */
export function cardStrength(mode: Mode, card: Card, vira: Card | null): number {
  if (mode === "mineiro") {
    const fixed = MINEIRO_MANILHAS[cardId(card)];
    if (fixed !== undefined) return fixed;
    return COMMON_STRENGTH[card.rank];
  }
  if (vira && card.rank === paulistaManilhaRank(vira)) {
    return 20 + SUIT_POWER[card.suit];
  }
  return COMMON_STRENGTH[card.rank];
}

// Escada de valores da mão. Paulista: 1 → truco 3 → seis 6 → nove 9 → doze 12.
// Mineiro (tradicional): 2 → truco 4 → seis 6 → dez 10 → doze 12.
export const LADDER: Record<Mode, number[]> = {
  paulista: [1, 3, 6, 9, 12],
  mineiro: [2, 4, 6, 10, 12],
};

export const RAISE_LABEL: Record<number, string> = {
  3: "TRUCO",
  4: "TRUCO",
  6: "SEIS",
  9: "NOVE",
  10: "DEZ",
  12: "DOZE",
};

export function nextRaiseValue(mode: Mode, current: number): number | null {
  const ladder = LADDER[mode];
  const idx = ladder.indexOf(current);
  if (idx < 0 || idx >= ladder.length - 1) return null;
  return ladder[idx + 1] as number;
}

export function baseHandValue(mode: Mode): number {
  return LADDER[mode][0] as number;
}

// Mão de onze (Paulista) / mão de dez (Mineiro), adaptada ao alvo:
// Paulista decide a 1 ponto do alvo (joga por 3, corre e dá 1);
// Mineiro decide a 2 pontos do alvo (joga por 4, corre e dá 2).
export function maoEspecial(
  mode: Mode,
  target: number,
  scores: [number, number],
): { team: Team; valueIfPlay: number; valueIfRun: number } | null {
  const threshold = mode === "paulista" ? target - 1 : target - 2;
  const at = scores.map((s) => s === threshold);
  if (at[0] && at[1]) return null; // os dois no limite: mão normal sem truco
  if (!at[0] && !at[1]) return null;
  return {
    team: (at[0] ? 0 : 1) as Team,
    valueIfPlay: mode === "paulista" ? 3 : 4,
    valueIfRun: mode === "paulista" ? 1 : 2,
  };
}

export function bothAtThreshold(mode: Mode, target: number, scores: [number, number]): boolean {
  const threshold = mode === "paulista" ? target - 1 : target - 2;
  return scores[0] === threshold && scores[1] === threshold;
}

export type Phase =
  | "lobby"
  | "countdown"
  | "mao11"
  | "playing"
  | "trickEnd"
  | "handEnd"
  | "finished";

export interface PlayedCard {
  playerId: number;
  seat: number;
  team: Team;
  card: Card;
}

export interface Reaction {
  playerId: number;
  kind: string;
  at: number;
}

export interface GameEvent {
  type: string;
  text: string;
  at: number;
  playerId?: number;
  team?: Team;
}

export interface GameState {
  phase: Phase;
  scores: [number, number];
  seats: number[]; // playerIds em ordem ao redor da mesa (times alternados)
  seatTeams: Team[];
  dealerSeat: number;
  handNumber: number;
  vira: Card | null;
  hands: Record<string, Card[]>; // privado: nunca sai inteiro do servidor
  currentTrick: PlayedCard[];
  trickNumber: number; // 1..3
  trickResults: (Team | "tie")[];
  leaderSeat: number;
  turnSeat: number;
  handValue: number;
  pendingRaise: {
    byTeam: Team;
    byPlayerId: number;
    proposedValue: number;
    previousValue: number;
  } | null;
  lastRaiseByTeam: Team | null;
  raisesLocked: boolean; // mão de onze/dez ou os dois no limite
  mao11: { team: Team; valueIfPlay: number; valueIfRun: number } | null;
  trickWinner: { team: Team | "tie"; seat: number } | null;
  handResult: { winnerTeam: Team | null; points: number; reason: string } | null;
  winnerTeam: Team | null;
  phaseSince: number;
  countdownEndsAt: number;
  reactions: Reaction[];
  lastEvent: GameEvent | null;
  startedAt: number;
  finishedAt: number | null;
  forfeitByTeam: Team | null;
}

export function emptyState(): GameState {
  return {
    phase: "lobby",
    scores: [0, 0],
    seats: [],
    seatTeams: [],
    dealerSeat: 0,
    handNumber: 0,
    vira: null,
    hands: {},
    currentTrick: [],
    trickNumber: 1,
    trickResults: [],
    leaderSeat: 0,
    turnSeat: 0,
    handValue: 1,
    pendingRaise: null,
    lastRaiseByTeam: null,
    raisesLocked: false,
    mao11: null,
    trickWinner: null,
    handResult: null,
    winnerTeam: null,
    phaseSince: Date.now(),
    countdownEndsAt: 0,
    reactions: [],
    lastEvent: null,
    startedAt: 0,
    finishedAt: null,
    forfeitByTeam: null,
  };
}

function event(state: GameState, type: string, text: string, extra?: Partial<GameEvent>): void {
  state.lastEvent = { type, text, at: Date.now(), ...extra };
}

/** Começa a partida: assentos alternando os times, placar zerado. */
export function startMatch(
  state: GameState,
  roxoIds: number[],
  douradoIds: number[],
): void {
  const seats: number[] = [];
  const seatTeams: Team[] = [];
  const n = Math.max(roxoIds.length, douradoIds.length);
  for (let i = 0; i < n; i++) {
    const r = roxoIds[i];
    const d = douradoIds[i];
    if (r !== undefined) { seats.push(r); seatTeams.push(0); }
    if (d !== undefined) { seats.push(d); seatTeams.push(1); }
  }
  state.seats = seats;
  state.seatTeams = seatTeams;
  state.scores = [0, 0];
  state.handNumber = 0;
  state.dealerSeat = Math.floor(Math.random() * seats.length);
  state.winnerTeam = null;
  state.forfeitByTeam = null;
  state.startedAt = Date.now();
  state.finishedAt = null;
  state.reactions = [];
  state.phase = "countdown";
  state.countdownEndsAt = Date.now() + 3000;
  state.phaseSince = Date.now();
  event(state, "start", "A partida vai começar!");
}

/** Distribui uma nova mão (3 cartas por jogador + vira no Paulista). */
export function dealHand(state: GameState, mode: Mode, target: number): void {
  const deck = shuffle(buildDeck());
  state.handNumber += 1;
  state.dealerSeat = (state.dealerSeat + 1) % state.seats.length;
  state.hands = {};
  let cursor = 0;
  for (const playerId of state.seats) {
    state.hands[String(playerId)] = deck.slice(cursor, cursor + 3);
    cursor += 3;
  }
  state.vira = mode === "paulista" ? (deck[cursor] as Card) : null;
  state.currentTrick = [];
  state.trickNumber = 1;
  state.trickResults = [];
  state.trickWinner = null;
  state.handResult = null;
  state.pendingRaise = null;
  state.lastRaiseByTeam = null;
  const mao = (state.leaderSeat = (state.dealerSeat + 1) % state.seats.length);
  state.turnSeat = mao;
  const especial = maoEspecial(mode, target, state.scores);
  state.mao11 = especial;
  state.raisesLocked = especial !== null || bothAtThreshold(mode, target, state.scores);
  state.handValue = especial ? especial.valueIfPlay : baseHandValue(mode);
  state.phase = especial ? "mao11" : "playing";
  state.phaseSince = Date.now();
  if (especial) {
    event(
      state,
      "mao11",
      mode === "paulista" ? "Mão de onze!" : "Mão de dez!",
      { team: especial.team },
    );
  } else {
    event(state, "deal", `Mão ${state.handNumber} — cartas na mesa!`);
  }
}

export type EngineResult = { ok: true } | { ok: false; error: string };
const ok: EngineResult = { ok: true };
const fail = (error: string): EngineResult => ({ ok: false, error });

export function seatOf(state: GameState, playerId: number): number {
  return state.seats.indexOf(playerId);
}

export function teamOfSeat(state: GameState, seat: number): Team {
  return state.seatTeams[seat] as Team;
}

/** Decisão da mão de onze/dez: jogar (vale mais) ou correr (adversário pontua). */
export function decideMao11(
  state: GameState,
  mode: Mode,
  target: number,
  playerId: number,
  play: boolean,
): EngineResult {
  if (state.phase !== "mao11" || !state.mao11) return fail("Não há decisão pendente.");
  const seat = seatOf(state, playerId);
  if (seat < 0 || teamOfSeat(state, seat) !== state.mao11.team) {
    return fail("Só a equipe da mão de onze/dez decide.");
  }
  if (play) {
    state.phase = "playing";
    state.phaseSince = Date.now();
    event(state, "mao11-play", "Vamos jogar essa mão!", { playerId, team: state.mao11.team });
    return ok;
  }
  const winner = (1 - state.mao11.team) as Team;
  finishHand(state, target, winner, state.mao11.valueIfRun, "correu da mão especial");
  void mode;
  return ok;
}

/** Pedido de truco/seis/nove/doze por quem está na vez de jogar. */
export function callRaise(state: GameState, mode: Mode, playerId: number): EngineResult {
  if (state.phase !== "playing") return fail("Agora não dá para pedir truco.");
  if (state.pendingRaise) return fail("Já há um pedido aguardando resposta.");
  if (state.raisesLocked) return fail("Nesta mão não pode pedir truco.");
  const seat = seatOf(state, playerId);
  if (seat !== state.turnSeat) return fail("Só quem está na vez pode pedir truco.");
  const team = teamOfSeat(state, seat);
  if (state.lastRaiseByTeam === team) {
    return fail("Sua equipe fez o último aumento; a vez de aumentar é do adversário.");
  }
  const proposed = nextRaiseValue(mode, state.handValue);
  if (proposed === null) return fail("A mão já está no valor máximo.");
  state.pendingRaise = {
    byTeam: team,
    byPlayerId: playerId,
    proposedValue: proposed,
    previousValue: state.handValue,
  };
  event(state, "raise", `${RAISE_LABEL[proposed]}!`, { playerId, team });
  return ok;
}

/** Resposta ao pedido: aceitar, correr ou aumentar. */
export function respondRaise(
  state: GameState,
  mode: Mode,
  target: number,
  playerId: number,
  response: "accept" | "run" | "raise",
): EngineResult {
  const pending = state.pendingRaise;
  if (state.phase !== "playing" || !pending) return fail("Não há pedido para responder.");
  const seat = seatOf(state, playerId);
  if (seat < 0) return fail("Você não está nesta partida.");
  const team = teamOfSeat(state, seat);
  if (team === pending.byTeam) return fail("Quem responde é a equipe adversária.");

  if (response === "accept") {
    state.handValue = pending.proposedValue;
    state.lastRaiseByTeam = pending.byTeam;
    state.pendingRaise = null;
    event(state, "accept", `Aceitou! A mão vale ${state.handValue}.`, { playerId, team });
    return ok;
  }
  if (response === "run") {
    const winner = pending.byTeam;
    const points = pending.previousValue;
    state.pendingRaise = null;
    finishHand(state, target, winner, points, "adversário correu");
    return ok;
  }
  // aumentar por cima
  const proposed = nextRaiseValue(mode, pending.proposedValue);
  if (proposed === null) return fail("Não dá para aumentar mais.");
  state.pendingRaise = {
    byTeam: team,
    byPlayerId: playerId,
    proposedValue: proposed,
    previousValue: pending.proposedValue,
  };
  event(state, "raise", `${RAISE_LABEL[proposed]}!`, { playerId, team });
  return ok;
}

/** Joga uma carta da mão do jogador (validado: vez, posse, fase). */
export function playCard(
  state: GameState,
  mode: Mode,
  target: number,
  playerId: number,
  id: string,
): EngineResult {
  if (state.phase !== "playing") return fail("Não é hora de jogar carta.");
  if (state.pendingRaise) return fail("Responda ao pedido de truco primeiro.");
  const seat = seatOf(state, playerId);
  if (seat !== state.turnSeat) return fail("Não é a sua vez.");
  const hand = state.hands[String(playerId)] ?? [];
  const idx = hand.findIndex((c) => cardId(c) === id);
  if (idx < 0) return fail("Essa carta não está na sua mão.");
  const card = hand[idx] as Card;
  hand.splice(idx, 1);
  state.hands[String(playerId)] = hand;
  const team = teamOfSeat(state, seat);
  state.currentTrick.push({ playerId, seat, team, card });
  event(state, "play", "", { playerId, team });

  if (state.currentTrick.length < state.seats.length) {
    state.turnSeat = (state.turnSeat + 1) % state.seats.length;
    return ok;
  }
  resolveTrick(state, mode, target);
  return ok;
}

function resolveTrick(state: GameState, mode: Mode, target: number): void {
  let bestStrength = -1;
  let bestPlays: PlayedCard[] = [];
  for (const play of state.currentTrick) {
    const s = cardStrength(mode, play.card, state.vira);
    if (s > bestStrength) {
      bestStrength = s;
      bestPlays = [play];
    } else if (s === bestStrength) {
      bestPlays.push(play);
    }
  }
  const teams = new Set(bestPlays.map((p) => p.team));
  let result: Team | "tie";
  let winnerSeat: number;
  if (teams.size > 1) {
    result = "tie";
    winnerSeat = state.leaderSeat; // em empate, quem era mão continua saindo
  } else {
    result = (bestPlays[0] as PlayedCard).team;
    winnerSeat = (bestPlays[0] as PlayedCard).seat;
  }
  state.trickResults.push(result);
  state.trickWinner = { team: result, seat: winnerSeat };

  const handWinner = decideHandWinner(state.trickResults);
  if (handWinner !== undefined) {
    finishHand(
      state,
      target,
      handWinner,
      handWinner === null ? 0 : state.handValue,
      handWinner === null ? "mão empatada" : "venceu a mão",
    );
    return;
  }
  state.phase = "trickEnd";
  state.phaseSince = Date.now();
  event(
    state,
    "trick",
    result === "tie" ? "Rodada empatada!" : "Rodada decidida!",
    result === "tie" ? {} : { team: result },
  );
}

/**
 * Decide a mão a partir dos resultados das rodadas.
 * Retorna undefined se a mão continua, Team se venceu, null se empatou.
 * Regras de empate: 1ª empatada → 2ª decide; 1ª decidida + 2ª empatada →
 * quem fez a 1ª; 1ª e 2ª divididas + 3ª empatada → quem fez a 1ª;
 * três empates → ninguém pontua.
 */
export function decideHandWinner(results: (Team | "tie")[]): Team | null | undefined {
  const [r0, r1, r2] = results;
  if (r0 === undefined) return undefined;
  if (r1 === undefined) return undefined;
  if (r0 !== "tie" && r1 === "tie") return r0;
  if (r0 !== "tie" && r1 === r0) return r0;
  if (r0 === "tie" && r1 !== "tie") return r1;
  if (r2 === undefined) return undefined;
  if (r0 === "tie" && r1 === "tie") return r2 === "tie" ? null : r2;
  // r0 e r1 divididas entre as equipes
  if (r2 === "tie") return r0 as Team;
  return r2;
}

function finishHand(
  state: GameState,
  target: number,
  winnerTeam: Team | null,
  points: number,
  reason: string,
): void {
  if (winnerTeam !== null && points > 0) {
    state.scores[winnerTeam] += points;
  }
  state.handResult = { winnerTeam, points, reason };
  state.pendingRaise = null;
  state.phaseSince = Date.now();
  if (winnerTeam !== null && state.scores[winnerTeam] >= target) {
    state.winnerTeam = winnerTeam;
    state.phase = "finished";
    state.finishedAt = Date.now();
    event(state, "match-end", "Fim de partida!", { team: winnerTeam });
  } else {
    state.phase = "handEnd";
    event(
      state,
      "hand-end",
      winnerTeam === null ? "Mão empatada — ninguém pontua." : `+${points} ponto(s)!`,
      winnerTeam === null ? {} : { team: winnerTeam },
    );
  }
}

/** Avança fases com pausa (contagem, fim de rodada, fim de mão). */
export function advance(state: GameState, mode: Mode, target: number): EngineResult {
  const now = Date.now();
  if (state.phase === "countdown") {
    if (now < state.countdownEndsAt) return fail("Aguardando a contagem.");
    dealHand(state, mode, target);
    return ok;
  }
  if (state.phase === "trickEnd") {
    if (now - state.phaseSince < 1200) return fail("Aguardando a rodada fechar.");
    const winnerSeat = state.trickWinner?.seat ?? state.leaderSeat;
    state.leaderSeat = winnerSeat;
    state.turnSeat = winnerSeat;
    state.currentTrick = [];
    state.trickNumber += 1;
    state.trickWinner = null;
    state.phase = "playing";
    state.phaseSince = now;
    return ok;
  }
  if (state.phase === "handEnd") {
    if (now - state.phaseSince < 2500) return fail("Aguardando o placar.");
    dealHand(state, mode, target);
    return ok;
  }
  return fail("Nada para avançar agora.");
}

/** Desistência: a equipe adversária vence a partida. */
export function forfeit(state: GameState, playerId: number): EngineResult {
  const seat = seatOf(state, playerId);
  if (seat < 0) return fail("Você não está nesta partida.");
  const team = teamOfSeat(state, seat);
  state.forfeitByTeam = team;
  state.winnerTeam = (1 - team) as Team;
  state.phase = "finished";
  state.finishedAt = Date.now();
  state.phaseSince = Date.now();
  event(state, "forfeit", "Uma equipe desistiu da partida.", { playerId, team });
  return ok;
}
