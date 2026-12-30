// LILA TRUCO — cérebro do robô.
// O robô decide usando SOMENTE a própria mão e o estado público da mesa
// (cartas já jogadas na rodada, placar, vira e valor da mão). Ele nunca
// lê a mão de outro jogador — a única exceção é a mão de onze/dez, em que
// as regras permitem à própria equipe ver as cartas uma da outra.

import {
  cardId,
  cardStrength,
  nextRaiseValue,
  seatOf,
  teamOfSeat,
  type Card,
  type GameState,
  type Mode,
  type Team,
} from "./engine";

export interface BotIdentity {
  nickname: string;
  character: string;
}

/** Robôs identificados como robôs, com personagens variados da galeria. */
export const BOT_POOL: BotIdentity[] = [
  { nickname: "Robô Bolt", character: "robo" },
  { nickname: "Robô Nina", character: "raposa" },
  { nickname: "Robô Zé Viola", character: "sapo" },
  { nickname: "Robô Olívia", character: "coruja" },
  { nickname: "Robô Teco", character: "gato" },
  { nickname: "Robô Capi", character: "capivara" },
  { nickname: "Robô Faísca", character: "dragao" },
  { nickname: "Robô Jaci", character: "onca" },
  { nickname: "Robô Otto", character: "pinguim" },
  { nickname: "Robô Teca", character: "tartaruga" },
  { nickname: "Robô Beto", character: "macaco" },
  { nickname: "Robô Violeta", character: "arara" },
];

export type BotDecision =
  | { kind: "play"; cardId: string }
  | { kind: "raise" }
  | { kind: "respond"; response: "accept" | "run" | "raise" }
  | { kind: "mao11"; play: boolean };

/** Valor prático de uma carta pela força (manilha vale muito mais). */
function cardValue(strength: number): number {
  if (strength >= 21) return 10; // manilha
  switch (strength) {
    case 10: return 6; // 3
    case 9: return 5; // 2
    case 8: return 4; // Ás
    case 7: return 2.5; // Rei
    case 6: return 1.5; // Valete
    case 5: return 1; // Dama
    case 4: return 0.6; // 7
    case 3: return 0.3; // 6
    case 2: return 0.15; // 5
    default: return 0; // 4
  }
}

interface ScoredCard {
  card: Card;
  strength: number;
}

function scored(mode: Mode, hand: Card[], vira: Card | null): ScoredCard[] {
  return hand
    .map((card) => ({ card, strength: cardStrength(mode, card, vira) }))
    .sort((a, b) => a.strength - b.strength);
}

/** Qualidade da mão entre 0 e ~1, a partir das cartas restantes. */
function handQuality(mode: Mode, hand: Card[], vira: Card | null): number {
  if (hand.length === 0) return 0;
  const sum = hand.reduce((acc, c) => acc + cardValue(cardStrength(mode, c, vira)), 0);
  const denom = 16 * (0.55 + 0.15 * hand.length);
  return Math.min(0.97, sum / denom);
}

/** Ajusta a qualidade pelo andamento da mão (rodadas já decididas). */
function contextualQuality(state: GameState, team: Team, base: number): number {
  let q = base;
  const [r0, r1] = state.trickResults;
  const opp = (1 - team) as Team;
  if (r0 === team) q += 0.14; // fez a primeira: qualquer empate a mais fecha
  if (r0 === opp) q -= 0.1; // perdeu a primeira: precisa das duas
  if (r1 === team && r0 !== team) q += 0.08;
  if (r1 === opp && r0 !== opp) q -= 0.06;
  return Math.max(0, Math.min(0.99, q));
}

function decideRespond(
  state: GameState,
  mode: Mode,
  target: number,
  team: Team,
  hand: Card[],
): BotDecision {
  const pending = state.pendingRaise as NonNullable<GameState["pendingRaise"]>;
  const q = contextualQuality(state, team, handQuality(mode, hand, state.vira));
  const jitter = Math.random() * 0.12 - 0.06;
  const opp = (1 - team) as Team;

  // Correr entrega a partida? Então aceita com quase qualquer mão.
  const runLosesMatch = state.scores[opp] + pending.previousValue >= target;
  // Mão muito forte: aumenta por cima (se ainda houver para onde subir).
  if (q + jitter > 0.84 && nextRaiseValue(mode, pending.proposedValue) !== null) {
    if (Math.random() < 0.8) return { kind: "respond", response: "raise" };
  }
  const threshold =
    pending.proposedValue <= 4 ? 0.33 :
    pending.proposedValue === 6 ? 0.5 :
    pending.proposedValue <= 10 ? 0.58 : 0.65;
  // Correr perdendo a partida nunca compensa: aceita e tenta a sorte.
  if (runLosesMatch || q + jitter >= threshold) {
    return { kind: "respond", response: "accept" };
  }
  return { kind: "respond", response: "run" };
}

function decideMao11(
  state: GameState,
  mode: Mode,
  target: number,
  team: Team,
  ownHand: Card[],
): BotDecision {
  const mao = state.mao11 as NonNullable<GameState["mao11"]>;
  // Na mão especial a equipe pode ver as cartas uma da outra: avalia as
  // melhores cartas do time (as próprias + as dos parceiros robôs/humanos
  // do mesmo time, como qualquer jogador da equipe faria).
  const teamCards: Card[] = [...ownHand];
  for (let seat = 0; seat < state.seats.length; seat++) {
    if (teamOfSeat(state, seat) !== team) continue;
    const pid = state.seats[seat] as number;
    for (const c of state.hands[String(pid)] ?? []) {
      if (!teamCards.includes(c)) teamCards.push(c);
    }
  }
  const best = [...teamCards]
    .sort((a, b) => cardStrength(mode, b, state.vira) - cardStrength(mode, a, state.vira))
    .slice(0, 3);
  const q = handQuality(mode, best, state.vira);
  const opp = (1 - team) as Team;
  const runLosesMatch = state.scores[opp] + mao.valueIfRun >= target;
  const play = runLosesMatch || q + (Math.random() * 0.1 - 0.05) >= 0.4;
  return { kind: "mao11", play };
}

function chooseCard(
  state: GameState,
  mode: Mode,
  team: Team,
  hand: Card[],
): string {
  const cards = scored(mode, hand, state.vira); // crescente
  const weakest = cards[0] as ScoredCard;
  const strongest = cards[cards.length - 1] as ScoredCard;
  const trick = state.currentTrick;
  const opp = (1 - team) as Team;
  const [r0] = state.trickResults;
  const mustNotLose = r0 === opp && state.trickNumber === 2;

  if (trick.length === 0) {
    // Saindo na rodada.
    const q = handQuality(mode, hand, state.vira);
    const commons = cards.filter((c) => c.strength <= 10);
    const bestCommon = commons[commons.length - 1];
    if (state.trickNumber === 1) {
      if (q < 0.32) return cardId(weakest.card); // mão fraca: guarda a melhor
      if (bestCommon && bestCommon.strength >= 8) return cardId(bestCommon.card);
      if (strongest.strength >= 21 && q > 0.6) return cardId(strongest.card);
      // Mão mediana: sai com a do meio, às vezes blefa com a fraca.
      const mid = cards[Math.floor(cards.length / 2)] as ScoredCard;
      return cardId(Math.random() < 0.25 ? weakest.card : mid.card);
    }
    // Rodadas seguintes saindo: tenta fechar com a forte comum,
    // guardando a manilha para a última se houver alternativa.
    if (state.trickNumber === 2 && bestCommon && bestCommon.strength >= 7) {
      return cardId(bestCommon.card);
    }
    return cardId(strongest.card);
  }

  const bestOpp = Math.max(
    -1,
    ...trick.filter((p) => p.team === opp).map((p) => cardStrength(mode, p.card, state.vira)),
  );
  const bestPartner = Math.max(
    -1,
    ...trick.filter((p) => p.team === team).map((p) => cardStrength(mode, p.card, state.vira)),
  );
  const isLast = trick.length === state.seats.length - 1;

  if (bestPartner > bestOpp) {
    // Parceiro ganhando a rodada: joga a mais fraca, a menos que ainda
    // venha adversário depois e dê para "cobrir" o parceiro barato.
    if (!isLast && bestPartner < 8) {
      const cover = cards.find((c) => c.strength > bestPartner && c.strength <= 10);
      if (cover && cover.strength >= 8) return cardId(cover.card);
    }
    return cardId(weakest.card);
  }

  // Adversário ganhando (ou empatado no topo): tenta ganhar gastando o mínimo.
  const winners = cards.filter((c) => c.strength > bestOpp);
  const cheapestWinner = winners[0];
  const tieCard = cards.find((c) => c.strength === bestOpp && c.strength <= 10);

  if (cheapestWinner) {
    // Não queima manilha na primeira rodada se dá para empatar com carta comum.
    if (
      state.trickNumber === 1 &&
      cheapestWinner.strength >= 21 &&
      tieCard &&
      cards.length === 3
    ) {
      return cardId(tieCard.card);
    }
    return cardId(cheapestWinner.card);
  }
  if (tieCard) {
    // Empatar salva a rodada quando perder custa a mão; na primeira,
    // só empata barato para não gastar carta forte à toa.
    if (mustNotLose || state.trickNumber === 3 || tieCard.strength <= 6) {
      return cardId(tieCard.card);
    }
  }
  return cardId(weakest.card);
}

function decideTurn(
  state: GameState,
  mode: Mode,
  target: number,
  team: Team,
  hand: Card[],
): BotDecision {
  const next = nextRaiseValue(mode, state.handValue);
  const canRaise =
    next !== null && !state.raisesLocked && state.lastRaiseByTeam !== team;
  if (canRaise) {
    const q = contextualQuality(state, team, handQuality(mode, hand, state.vira));
    const alreadyEnough = state.scores[team] + state.handValue >= target;
    if (!alreadyEnough) {
      const isBase = state.handValue === (mode === "paulista" ? 1 : 2);
      const strongRaise = q > 0.8 && Math.random() < 0.85;
      const mediumRaise = isBase && q > 0.68 && Math.random() < 0.5;
      const bluff = isBase && state.trickNumber === 1 && q < 0.3 && Math.random() < 0.06;
      if (strongRaise || mediumRaise || bluff) return { kind: "raise" };
    }
  }
  return { kind: "play", cardId: chooseCard(state, mode, team, hand) };
}

/**
 * Decide a próxima ação do robô, se for a vez dele (jogar, responder a um
 * pedido ou decidir a mão de onze/dez). Retorna null se não é com ele.
 */
export function botDecide(
  state: GameState,
  mode: Mode,
  target: number,
  botPlayerId: number,
): BotDecision | null {
  const seat = seatOf(state, botPlayerId);
  if (seat < 0) return null;
  const team = teamOfSeat(state, seat);
  const hand = state.hands[String(botPlayerId)] ?? [];

  if (state.phase === "mao11" && state.mao11 && state.mao11.team === team) {
    return decideMao11(state, mode, target, team, hand);
  }
  if (state.phase !== "playing") return null;
  if (state.pendingRaise) {
    if (state.pendingRaise.byTeam === team) return null;
    return decideRespond(state, mode, target, team, hand);
  }
  if (state.turnSeat !== seat) return null;
  return decideTurn(state, mode, target, team, hand);
}

/** Reação ocasional do robô, para a mesa ter vida (frases/emoji permitidos). */
export function botReaction(decision: BotDecision): string | null {
  const roll = Math.random();
  switch (decision.kind) {
    case "raise":
      return roll < 0.45 ? (roll < 0.22 ? "🔥" : "Quero ver!") : null;
    case "respond":
      if (decision.response === "raise") return roll < 0.5 ? "🔥" : null;
      if (decision.response === "accept") return roll < 0.3 ? "Bora!" : null;
      return roll < 0.4 ? (roll < 0.2 ? "😭" : "Foi por pouco!") : null;
    case "mao11":
      return roll < 0.4 ? (decision.play ? "Bora!" : "😭") : null;
    case "play":
      return roll < 0.07 ? "👀" : null;
  }
}
