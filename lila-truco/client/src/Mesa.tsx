// LILA TRUCO — sala de espera, mesa de jogo e tela de vitória.
// Tudo sincronizado pelo servidor: polling curto + invalidação push.

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import {
  Bot,
  Check,
  Copy,
  Crown,
  Dices,
  DoorOpen,
  Flame,
  Hand,
  Loader2,
  Plus,
  QrCode,
  RotateCcw,
  Share2,
  Smile,
  Trophy,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { buildInviteUrl, inviteText } from "./qr";
import {
  Avatar,
  CardBack,
  CardFace,
  LILA,
  Logo,
  SiteDecor,
  copyText,
  isManilhaVisual,
  playSound,
  vibrate,
  type Profile,
} from "./ui";

type RoomView = ApiResponse<typeof api, "getRoom">;
type PlayerView = RoomView["players"][number];

const LADDER: Record<string, number[]> = {
  paulista: [1, 3, 6, 9, 12],
  mineiro: [2, 4, 6, 10, 12],
};
const RAISE_LABEL: Record<number, string> = {
  3: "TRUCO", 4: "TRUCO", 6: "SEIS", 9: "NOVE", 10: "DEZ", 12: "DOZE",
};
const EMOJIS = ["😂", "👀", "😎", "🤡", "🔥", "😭", "👏", "😱", "💜"];
const PHRASES = ["Boa jogada!", "Quero ver!", "Essa é minha!", "Não acredito!", "Bora!", "Foi por pouco!"];

function teamName(team: number | null): string {
  return team === 0 ? "Time Roxo" : team === 1 ? "Time Rosa" : "Sem time";
}
function teamColor(team: number | null): string {
  return team === 0 ? "#b88be8" : team === 1 ? "#f6a8c9" : "#8f7bb5";
}

export function RoomScreen({
  profile,
  code,
  onExit,
}: {
  profile: Profile;
  code: string;
  onExit: () => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["room", code, profile.token] as const;
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(Date.now());
  const [showReactions, setShowReactions] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const lastEventAt = useRef(0);
  const wasMyTurn = useRef(false);

  const room = useQuery({
    queryKey,
    queryFn: () => api.getRoom({ token: profile.token, code }),
    refetchInterval: 1500,
    retry: 1,
  });
  const data = room.data;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(t);
  }, []);

  const act = useMutation({
    mutationFn: async (call: () => Promise<RoomView>) => call(),
    onSuccess: (view) => {
      queryClient.setQueryData(queryKey, view);
      setNotice("");
    },
    onError: (error) => {
      setNotice(error instanceof Error ? error.message : "Algo deu errado. Tente de novo.");
      void queryClient.invalidateQueries({ queryKey });
    },
  });
  const silentAct = useMutation({
    mutationFn: async (call: () => Promise<RoomView>) => call(),
    onSuccess: (view) => queryClient.setQueryData(queryKey, view),
    onError: () => {},
  });
  const leave = useMutation({
    mutationFn: () => api.leaveRoom({ token: profile.token, code }),
    onSuccess: onExit,
    onError: (error) =>
      setNotice(error instanceof Error ? error.message : "Não consegui sair da sala."),
  });

  const game = data?.game;
  const mySeat = data?.you.seat ?? null;
  const myTeam = data?.you.team ?? null;
  const myTurn =
    !!game && game.phase === "playing" && !game.pendingRaise && mySeat !== null &&
    game.turnSeat === mySeat;

  // Sons/vibração conforme os eventos do servidor.
  useEffect(() => {
    const ev = game?.lastEvent;
    if (!ev || ev.at === lastEventAt.current) return;
    lastEventAt.current = ev.at;
    if (Date.now() - ev.at > 4000) return;
    if (ev.type === "raise") { playSound("truco"); vibrate([80, 40, 120]); }
    else if (ev.type === "accept") playSound("accept");
    else if (ev.type === "deal") playSound("deal");
    else if (ev.type === "play" && ev.playerId !== data?.you.playerId) playSound("card");
    else if (ev.type === "match-end") {
      playSound(ev.team === myTeam ? "win" : "lose");
      vibrate(ev.team === myTeam ? [100, 60, 100, 60, 200] : 200);
    }
  }, [game?.lastEvent, data?.you.playerId, myTeam]);

  useEffect(() => {
    if (myTurn && !wasMyTurn.current) vibrate(60);
    wasMyTurn.current = myTurn;
  }, [myTurn]);

  // Avanço automático das pausas (contagem, rodada, mão). O servidor
  // valida o tempo; o cliente tenta de novo a cada 1,5s para não travar
  // se o relógio do aparelho estiver dessincronizado do servidor.
  useEffect(() => {
    if (!game || !data) return;
    let delay: number | null = null;
    if (game.phase === "countdown") delay = game.countdownEndsAt - Date.now() + 150;
    else if (game.phase === "trickEnd") delay = game.phaseSince + 1700 - Date.now();
    else if (game.phase === "handEnd") delay = game.phaseSince + 3600 - Date.now();
    if (delay === null) return;
    const advance = () =>
      silentAct.mutate(() => api.advance({ token: profile.token, code }));
    const t = setTimeout(advance, Math.min(Math.max(60, delay), 3800));
    const retry = setInterval(advance, 1500);
    return () => {
      clearTimeout(t);
      clearInterval(retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.phase, game?.phaseSince, game?.countdownEndsAt, code, profile.token]);

  // Vez do robô: agenda a ação dele com uma pausa natural. O servidor
  // valida se é mesmo a vez de um robô (e só um aparelho executa).
  const botToAct = (() => {
    if (!data || !game || data.status !== "playing") return false;
    if (game.phase === "mao11" && game.mao11) {
      const teamPlayers = data.players.filter((p) => p.team === game.mao11?.team);
      return teamPlayers.length > 0 && teamPlayers.every((p) => p.isBot);
    }
    if (game.phase !== "playing") return false;
    if (game.pendingRaise) {
      const responding = data.players.filter((p) => p.team !== game.pendingRaise?.byTeam);
      return responding.length > 0 && responding.every((p) => p.isBot);
    }
    const turnId = game.seats[game.turnSeat];
    return data.players.some((p) => p.id === turnId && p.isBot);
  })();
  useEffect(() => {
    if (!botToAct || !data) return;
    const responding = !!game?.pendingRaise;
    const delay = responding ? 1600 + Math.random() * 700 : 950 + Math.random() * 650;
    const version = data.version;
    const t = setTimeout(
      () =>
        silentAct.mutate(() =>
          api.botStep({ token: profile.token, code, version }),
        ),
      delay,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botToAct, data?.version, code, profile.token]);

  if (room.isPending) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <img src={LILA.andando} alt="Lila andando a caminho da mesa" className="anim-float w-44 drop-shadow-[0_16px_24px_rgba(46,16,96,0.45)]" />
        <p className="flex items-center gap-2 text-[var(--dim)]">
          <Loader2 className="animate-spin" size={18} /> Entrando na sala {code}…
        </p>
      </main>
    );
  }
  if (room.isError || !data || !game) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <img src={LILA.surpresa} alt="Lila surpresa" className="w-44 drop-shadow-[0_16px_24px_rgba(46,16,96,0.45)]" />
        <p className="max-w-sm text-[var(--lavanda)]">
          {room.error instanceof Error
            ? room.error.message
            : "Não consegui abrir essa sala."}
        </p>
        <button
          type="button"
          onClick={onExit}
          className="btn-creme rounded-full px-6 py-3 font-black"
        >
          Voltar ao início
        </button>
      </main>
    );
  }

  const version = data.version;
  const busy = act.isPending;

  if (data.status === "lobby") {
    return (
      <Lobby
        data={data}
        notice={notice}
        busy={busy}
        confirmLeave={confirmLeave}
        setConfirmLeave={setConfirmLeave}
        onChooseTeam={(team) =>
          act.mutate(() => api.chooseTeam({ token: profile.token, code, team }))
        }
        onSort={() => act.mutate(() => api.sortTeams({ token: profile.token, code }))}
        onReady={(ready) =>
          act.mutate(() => api.setReady({ token: profile.token, code, ready }))
        }
        onAddBot={(fill) =>
          act.mutate(() => api.addBot({ token: profile.token, code, fill }))
        }
        onRemoveBot={(playerId) =>
          act.mutate(() => api.removeBot({ token: profile.token, code, playerId }))
        }
        onLeave={() => leave.mutate()}
      />
    );
  }

  if (data.status === "finished" || game.phase === "finished") {
    return (
      <Finished
        data={data}
        notice={notice}
        busy={busy}
        onRematch={() => act.mutate(() => api.rematch({ token: profile.token, code }))}
        onExit={onExit}
      />
    );
  }

  const playersById = new Map(data.players.map((p) => [p.id, p]));
  const seatOrder = game.seats
    .map((playerId, seat) => ({ player: playersById.get(playerId), seat }))
    .filter((x): x is { player: PlayerView; seat: number } => !!x.player);
  const others = seatOrder.filter((x) => x.player.id !== data.you.playerId);
  const turnPlayer = seatOrder.find((x) => x.seat === game.turnSeat)?.player;
  const pending = game.pendingRaise;
  const iRespond = !!pending && myTeam !== null && pending.byTeam !== myTeam;
  const ladder = LADDER[data.mode] ?? [1, 3, 6, 9, 12];
  const nextValue = ladder[ladder.indexOf(game.handValue) + 1] as number | undefined;
  const canRaise =
    game.phase === "playing" && !pending && !game.raisesLocked && myTurn &&
    game.lastRaiseByTeam !== myTeam && nextValue !== undefined;
  const counterValue = pending
    ? (ladder[ladder.indexOf(pending.proposedValue) + 1] as number | undefined)
    : undefined;
  const recentReactions = game.reactions.filter((r) => now - r.at < 3200);
  const raiseEvent =
    game.lastEvent?.type === "raise" && now - game.lastEvent.at < 2600
      ? game.lastEvent
      : null;
  const countdown =
    game.phase === "countdown"
      ? Math.min(3, Math.max(1, Math.ceil((game.countdownEndsAt - now) / 1000)))
      : null;

  const lilaSpeech = raiseEvent
    ? `${game.lastEvent?.text ?? "TRUCO!"}`
    : game.phase === "mao11"
      ? data.mode === "paulista" ? "Mão de onze! Coragem?" : "Mão de dez! Coragem?"
      : game.phase === "handEnd" && game.handResult
        ? game.handResult.winnerTeam === myTeam
          ? "Isso aí! Ponto da equipe!"
          : game.handResult.winnerTeam === null
            ? "Empatou! Essa foi por pouco!"
            : "Essa foi por pouco…"
        : myTurn && data.you.hand.some((c) => isManilhaVisual(data.mode, c, game.vira))
          ? "É MANILHA! 👀"
          : myTurn
            ? "Sua vez! Será que você tem coragem?"
            : null;

  return (
    <main className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-3 pb-safe pt-3 sm:px-5">
      {/* Placar */}
      <header
        className="rounded-3xl px-4 py-3"
        style={{
          background: "linear-gradient(135deg, rgba(46,16,96,0.95), rgba(113,53,183,0.75))",
          border: "1px solid var(--border)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-center">
            <p className="text-[11px] font-black uppercase tracking-wider" style={{ color: teamColor(0) }}>
              💜 Time Roxo
            </p>
            <p className="font-display text-4xl leading-none text-[var(--creme)]">{game.scores[0] ?? 0}</p>
          </div>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-xs font-bold text-[var(--dim)]">
              {data.mode === "paulista" ? "Paulista" : "Mineiro"} · {data.teamSize}x{data.teamSize} · até {data.target}
            </p>
            <p className="mt-1 inline-block rounded-full bg-black/30 px-3 py-1 text-sm font-black text-[var(--rosa-claro)]">
              Mão {game.handNumber} vale {game.handValue}
              {pending ? ` → ${pending.proposedValue}?` : ""}
            </p>
            <div className="mt-1.5 flex items-center justify-center gap-1.5" aria-label="Rodadas da mão">
              {[0, 1, 2].map((i) => {
                const r = game.trickResults[i];
                return (
                  <span
                    key={i}
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{
                      background:
                        r === undefined ? "rgba(255,255,255,0.25)" : r === "tie" ? "#ffffff" : teamColor(r),
                    }}
                  />
                );
              })}
              <span className="ml-1 text-[11px] text-[var(--dim)]">rodada {game.trickNumber}/3</span>
            </div>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-black uppercase tracking-wider" style={{ color: teamColor(1) }}>
              Time Rosa 🌸
            </p>
            <p className="font-display text-4xl leading-none text-[var(--creme)]">{game.scores[1] ?? 0}</p>
          </div>
        </div>
        <div className="mt-2 flex gap-2" aria-hidden>
          {[0, 1].map((t) => (
            <div key={t} className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/40">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, ((game.scores[t] ?? 0) / data.target) * 100)}%`,
                  background: teamColor(t),
                }}
              />
            </div>
          ))}
        </div>
      </header>

      {notice && (
        <p role="alert" className="anim-pop mt-3 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center text-sm font-bold text-[#ffd7e2]">
          {notice}
        </p>
      )}

      {/* Adversários e parceiros */}
      <section aria-label="Jogadores" className="mt-3 flex flex-wrap items-start justify-center gap-2 sm:gap-3">
        {others.map(({ player, seat }) => {
          const reaction = [...recentReactions].reverse().find((r) => r.playerId === player.id);
          const isTurn = game.phase === "playing" && game.turnSeat === seat;
          return (
            <div key={player.id} className="relative flex w-[104px] flex-col items-center text-center">
              {reaction && (
                <span
                  key={reaction.at}
                  className="anim-bubble absolute -top-3 z-10 whitespace-nowrap rounded-full bg-[var(--creme)] px-2.5 py-1 text-sm font-black text-[#3a136e] shadow-lg"
                >
                  {reaction.kind}
                </span>
              )}
              <div
                className="rounded-full p-0.5"
                style={{
                  boxShadow: isTurn ? `0 0 0 3px var(--creme), 0 0 22px rgba(246,168,201,0.9)` : undefined,
                }}
              >
                <Avatar character={player.character} size={52} ring={teamColor(player.team)} dimmed={!player.online} />
              </div>
              <p className="mt-1 max-w-full truncate text-xs font-black">
                {player.nickname}
                {player.isBot ? " 🤖" : player.team === myTeam ? " (parceiro)" : ""}
              </p>
              <p className="flex items-center gap-1 text-[11px] font-bold" style={{ color: teamColor(player.team) }}>
                {player.isBot ? <Bot size={11} /> : player.online ? <Wifi size={11} /> : <WifiOff size={11} />}
                {isTurn ? "jogando…" : player.isBot ? "robô" : player.online ? teamName(player.team) : "reconectando…"}
              </p>
              <div className="mt-1 flex -space-x-3" aria-label={`${player.cardsLeft} cartas na mão`}>
                {Array.from({ length: player.cardsLeft }).map((_, i) => (
                  <CardBack key={i} width={26} />
                ))}
                {player.cardsLeft === 0 && <span className="text-[11px] text-[var(--dim)]">sem cartas</span>}
              </div>
            </div>
          );
        })}
      </section>

      {/* Mesa central */}
      <section
        aria-label="Mesa"
        className="relative mt-3 flex-1 rounded-[2rem] px-3 py-4"
        style={{
          background:
            "radial-gradient(ellipse at 50% 38%, rgba(196,181,253,0.4), rgba(46,16,96,0.62) 72%)",
          border: "2px solid rgba(255,247,232,0.4)",
          boxShadow: "inset 0 0 60px rgba(46,16,96,0.55)",
          minHeight: 190,
        }}
      >
        {data.mode === "paulista" && game.vira && (
          <div className="absolute left-3 top-3 flex flex-col items-center gap-1">
            <CardFace card={game.vira} width={46} label={`Vira: ${game.vira.rank}`} />
            <span className="text-[10px] font-black uppercase tracking-wide text-[var(--rosa-claro)]">
              Vira
            </span>
          </div>
        )}
        {lilaSpeech && (
          <div className="pointer-events-none absolute right-3 top-3 flex max-w-[46%] items-center gap-2">
            <span className="anim-pop rounded-2xl rounded-br-sm bg-[var(--creme)] px-3 py-1.5 text-xs font-black text-[#3a136e] shadow-lg">
              {lilaSpeech}
            </span>
            <img
              src={raiseEvent ? LILA.surpresa : LILA.confiante}
              alt=""
              className="hidden h-16 w-14 object-contain drop-shadow-[0_8px_12px_rgba(46,16,96,0.5)] sm:block"
            />
          </div>
        )}

        <div className="flex min-h-[132px] flex-wrap items-end justify-center gap-2 pt-8 sm:gap-3">
          {game.currentTrick.length === 0 && game.phase === "playing" && (
            <p className="pb-8 text-center font-bold text-[var(--lavanda)]">
              {myTurn ? "Sua vez de jogar uma carta 💜" : `Vez de ${turnPlayer?.nickname ?? "…"}…`}
            </p>
          )}
          {game.currentTrick.map((play) => {
            const player = playersById.get(play.playerId);
            const winner =
              (game.phase === "trickEnd" || game.phase === "handEnd") &&
              game.trickWinner?.seat === play.seat &&
              game.trickWinner?.team !== "tie";
            return (
              <div key={`${play.playerId}-${play.card.rank}-${play.card.suit}`} className="anim-deal flex flex-col items-center gap-1">
                <div style={winner ? { filter: "drop-shadow(0 0 16px rgba(246,168,201,0.95))", transform: "translateY(-8px) scale(1.06)" } : undefined}>
                  <CardFace
                    card={play.card}
                    width={62}
                    manilha={isManilhaVisual(data.mode, play.card, game.vira)}
                    highlighted={winner}
                  />
                </div>
                <span
                  className="max-w-[76px] truncate rounded-full px-2 py-0.5 text-[11px] font-black"
                  style={{ background: "rgba(0,0,0,0.45)", color: teamColor(play.team) }}
                >
                  {player?.nickname ?? "Jogador"}{winner ? " ✦" : ""}
                </span>
              </div>
            );
          })}
        </div>

        {game.phase === "trickEnd" && (
          <p className="anim-pop mt-2 text-center text-lg font-black text-[var(--rosa-claro)]">
            {game.trickWinner?.team === "tie"
              ? "Rodada empatada!"
              : game.trickWinner?.team === myTeam
                ? "Rodada da sua equipe! ✦"
                : "Rodada do adversário"}
          </p>
        )}
        {game.phase === "handEnd" && game.handResult && (
          <div className="anim-pop mt-2 text-center">
            <p className="text-xl font-black text-[var(--rosa-claro)]">
              {game.handResult.winnerTeam === null
                ? "Mão empatada — ninguém pontua"
                : game.handResult.winnerTeam === myTeam
                  ? `Sua equipe fez ${game.handResult.points} ponto(s)! 🎉`
                  : `Adversário fez ${game.handResult.points} ponto(s)`}
            </p>
            <button
              type="button"
              disabled={now < game.phaseSince + 2500}
              onClick={() => silentAct.mutate(() => api.advance({ token: profile.token, code }))}
              className="btn-creme mt-2 rounded-full px-5 py-2 font-black disabled:opacity-50"
            >
              Próxima mão
            </button>
          </div>
        )}
      </section>

      {/* Mão de onze/dez */}
      {game.phase === "mao11" && game.mao11 && (
        <section className="anim-pop mt-3 rounded-3xl border border-[var(--rosa)] bg-[rgba(46,16,96,0.78)] p-4 text-center backdrop-blur">
          <p className="text-lg font-black text-[var(--rosa-claro)]">
            {data.mode === "paulista" ? "Mão de onze!" : "Mão de dez!"}
          </p>
          {myTeam === game.mao11.team ? (
            <>
              <p className="mt-1 text-sm text-[var(--lavanda)]">
                Sua equipe decide: jogar valendo {game.mao11.valueIfPlay} ou correr e dar{" "}
                {game.mao11.valueIfRun} ao adversário. Veja as cartas da equipe abaixo.
              </p>
              {data.you.teamHands.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-3">
                  {data.you.teamHands.map((th) => (
                    <div key={th.playerId} className="text-center">
                      <p className="mb-1 text-xs font-bold text-[var(--dim)]">
                        {playersById.get(th.playerId)?.nickname}
                      </p>
                      <div className="flex gap-1">
                        {th.cards.map((c) => (
                          <CardFace key={`${c.rank}-${c.suit}`} card={c} width={44} manilha={isManilhaVisual(data.mode, c, game.vira)} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 flex justify-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act.mutate(() => api.mao11Decision({ token: profile.token, code, play: true, version }))}
                  className="btn-creme rounded-full px-6 py-3 font-black disabled:opacity-50"
                >
                  Jogar valendo {game.mao11.valueIfPlay}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act.mutate(() => api.mao11Decision({ token: profile.token, code, play: false, version }))}
                  className="rounded-full bg-white/10 px-6 py-3 font-black text-white disabled:opacity-50"
                >
                  Correr
                </button>
              </div>
            </>
          ) : (
            <p className="mt-1 text-sm text-[var(--lavanda)]">
              A equipe adversária está decidindo se joga valendo {game.mao11.valueIfPlay}…
            </p>
          )}
        </section>
      )}

      {/* Pedido de truco pendente */}
      {pending && (
        <section className="anim-pop mt-3 rounded-3xl border border-[var(--rosa)] bg-[rgba(46,16,96,0.78)] p-4 text-center backdrop-blur">
          <p className="text-base font-bold text-[var(--lavanda)]">
            {playersById.get(pending.byPlayerId)?.nickname ?? "Adversário"} pediu{" "}
            <strong className="text-[var(--rosa-claro)]">
              {RAISE_LABEL[pending.proposedValue]} ({pending.proposedValue} pontos)
            </strong>
            !
          </p>
          {iRespond ? (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => { playSound("accept"); act.mutate(() => api.respondRaise({ token: profile.token, code, response: "accept", version })); }}
                className="btn-creme flex items-center gap-1.5 rounded-full px-5 py-3 font-black disabled:opacity-50"
              >
                <Check size={18} /> Aceitar ✦
              </button>
              {counterValue !== undefined && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act.mutate(() => api.respondRaise({ token: profile.token, code, response: "raise", version }))}
                  className="anim-pulse-glow flex items-center gap-1.5 rounded-full px-5 py-3 font-black text-[#3a136e] disabled:opacity-50"
                  style={{ background: "linear-gradient(135deg,var(--rosa),var(--rosa-claro))" }}
                >
                  <Flame size={18} /> {RAISE_LABEL[counterValue]}!
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => { playSound("run"); act.mutate(() => api.respondRaise({ token: profile.token, code, response: "run", version })); }}
                className="flex items-center gap-1.5 rounded-full bg-white/10 px-5 py-3 font-black text-white disabled:opacity-50"
              >
                <DoorOpen size={18} /> Correr (dá {pending.previousValue})
              </button>
            </div>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">Aguardando a resposta do adversário…</p>
          )}
        </section>
      )}

      {/* Sua mão */}
      <section aria-label="Suas cartas" className="mt-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="flex items-center gap-2 text-sm font-black">
            <Avatar character={data.you.character} size={34} ring={teamColor(myTeam)} />
            {data.you.nickname}
            <span className="whitespace-nowrap" style={{ color: teamColor(myTeam) }}>· {teamName(myTeam)}</span>
            {myTurn && <span className="anim-pop whitespace-nowrap rounded-full bg-[var(--rosa)] px-2 py-0.5 text-[11px] font-black text-[#3a136e]">SUA VEZ</span>}
          </p>
          <button
            type="button"
            aria-label="Reações rápidas"
            aria-expanded={showReactions}
            onClick={() => setShowReactions((v) => !v)}
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-bold"
          >
            <Smile size={17} /> Reagir
          </button>
        </div>

        {showReactions && (
          <div className="anim-pop mt-2 rounded-3xl bg-[rgba(46,16,96,0.78)] p-3 backdrop-blur">
            <div className="flex flex-wrap justify-center gap-1.5">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Reagir com ${emoji}`}
                  onClick={() => {
                    void api.sendReaction({ token: profile.token, code, kind: emoji }).catch(() => {});
                    setShowReactions(false);
                  }}
                  className="rounded-full bg-white/10 px-3 py-2 text-xl active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => {
                    void api.sendReaction({ token: profile.token, code, kind: phrase }).catch(() => {});
                    setShowReactions(false);
                  }}
                  className="rounded-full bg-white/10 px-3 py-2 text-sm font-bold active:scale-95"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-2 flex items-end justify-center gap-2 sm:gap-3">
          {data.you.hand.map((card, i) => (
            <div key={`${card.rank}-${card.suit}`} className="anim-deal" style={{ animationDelay: `${i * 90}ms` }}>
              <CardFace
                card={card}
                width={84}
                manilha={isManilhaVisual(data.mode, card, game.vira)}
                disabled={!myTurn || busy}
                onClick={() => {
                  playSound("card");
                  act.mutate(() =>
                    api.playCard({
                      token: profile.token,
                      code,
                      cardId: `${card.rank}-${card.suit}`,
                      version,
                    }),
                  );
                }}
              />
            </div>
          ))}
          {data.you.hand.length === 0 && (
            <p className="py-8 font-bold text-[var(--dim)]">Você já jogou suas cartas nesta mão.</p>
          )}
        </div>

        <div className="mt-3 flex items-center justify-center gap-2 pb-2">
          {canRaise && nextValue !== undefined && (
            <button
              type="button"
              disabled={busy}
              onClick={() => act.mutate(() => api.callRaise({ token: profile.token, code, version }))}
              className="anim-pulse-glow flex items-center gap-2 rounded-full px-9 py-3.5 text-[#3a136e] disabled:opacity-50"
              style={{
                background: "linear-gradient(135deg,var(--rosa) 0%,var(--rosa-claro) 100%)",
                border: "2px solid var(--creme)",
              }}
            >
              <Flame size={22} />
              <span className="font-display text-2xl">{RAISE_LABEL[nextValue]}!</span>
            </button>
          )}
          {!confirmLeave ? (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="rounded-full bg-white/5 px-4 py-2.5 text-sm font-bold text-[var(--dim)]"
            >
              Desistir
            </button>
          ) : (
            <span className="anim-pop flex items-center gap-2 text-sm font-bold">
              Desistir dá a vitória ao adversário.
              <button type="button" onClick={() => leave.mutate()} className="rounded-full bg-[#8e2440] px-4 py-2 font-black text-white">
                Desistir mesmo
              </button>
              <button type="button" onClick={() => setConfirmLeave(false)} className="rounded-full bg-white/10 px-4 py-2 font-black">
                Ficar
              </button>
            </span>
          )}
        </div>
      </section>

      {/* Overlay de truco / contagem */}
      {raiseEvent && (
        <div className="pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center bg-[rgba(46,16,96,0.55)] px-6 backdrop-blur-[2px]">
          <img src={LILA.comemorando} alt="" className="anim-truco w-56 drop-shadow-[0_20px_32px_rgba(46,16,96,0.6)]" />
          <p
            className="font-display anim-truco mt-2 text-center text-7xl text-[var(--creme)]"
            style={{ textShadow: "0 0 34px rgba(246,168,201,0.95), 0 5px 0 #c24d7e" }}
          >
            {raiseEvent.text.replace("!", "")}!
          </p>
        </div>
      )}
      {countdown !== null && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[rgba(71,19,156,0.9)] px-6 text-center backdrop-blur">
          <img src={LILA.confiante} alt="Lila confiante, de olhinhos fechados" className="anim-float w-52 drop-shadow-[0_18px_28px_rgba(46,16,96,0.55)]" />
          <p className="mt-4 text-xl font-black text-[var(--lavanda)]">Preparem-se… <span className="font-serif-it">bora!</span></p>
          <p key={countdown} className="font-display anim-pop text-8xl text-[var(--rosa-claro)]">
            {countdown}
          </p>
        </div>
      )}
    </main>
  );
}

function Lobby({
  data,
  notice,
  busy,
  confirmLeave,
  setConfirmLeave,
  onChooseTeam,
  onSort,
  onReady,
  onAddBot,
  onRemoveBot,
  onLeave,
}: {
  data: RoomView;
  notice: string;
  busy: boolean;
  confirmLeave: boolean;
  setConfirmLeave: (v: boolean) => void;
  onChooseTeam: (team: 0 | 1) => void;
  onSort: () => void;
  onReady: (ready: boolean) => void;
  onAddBot: (fill: boolean) => void;
  onRemoveBot: (playerId: number) => void;
  onLeave: () => void;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  // Aberto pelo link compartilhado, o QR codifica o link direto da sala
  // (a câmera comum de outro celular abre o jogo já na sala certa).
  // Dentro do app Muse, codifica o convite com o código, que o leitor
  // do próprio jogo (LER QR CODE 📷) reconhece do mesmo jeito.
  const inviteUrl = buildInviteUrl(data.code);
  const invite = inviteText(data.code, inviteUrl);
  const qrContent = inviteUrl ?? invite;

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(qrContent, {
      width: 360,
      margin: 2,
      color: { dark: "#3a136e", light: "#fff7e8" },
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => setQr(null));
    return () => {
      alive = false;
    };
  }, [qrContent]);

  const missing = data.capacity - data.players.length;
  const allReady = data.players.length === data.capacity && data.players.every((p) => p.ready);
  const statusText =
    missing > 0
      ? `Faltam ${missing} jogador(es) para fechar a mesa ${data.teamSize}x${data.teamSize}.`
      : allReady
        ? "Todo mundo pronto! Começando…"
        : "Mesa cheia! Falta todo mundo marcar “Estou pronto ✦”.";

  const copy = async (text: string, label: string) => {
    if (await copyText(text)) {
      setCopied(label);
      playSound("click");
      setTimeout(() => setCopied(""), 2200);
    }
  };

  return (
    <main className="relative mx-auto w-full max-w-3xl overflow-hidden px-4 pb-safe pt-4">
      <SiteDecor word="sala" />
      <div className="relative flex items-center gap-3">
        <img src={LILA.acenando} alt="Lila acenando para quem está chegando" className="anim-float h-24 w-24 object-contain drop-shadow-[0_12px_18px_rgba(46,16,96,0.5)]" />
        <div>
          <Logo size={26} />
          <h1 className="mt-1 leading-none"><span className="font-display text-4xl text-[var(--creme)]">Sala de </span><span className="font-serif-it text-4xl">espera.</span></h1>
          <p className="text-sm font-bold text-[var(--dim)]">
            {data.mode === "paulista" ? "Truco Paulista" : "Truco Mineiro"} · {data.teamSize}x
            {data.teamSize} · até {data.target} pontos
          </p>
        </div>
      </div>

      {notice && (
        <p role="alert" className="anim-pop mt-3 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center text-sm font-bold text-[#ffd7e2]">
          {notice}
        </p>
      )}

      <section
        aria-label="Convite da sala"
        className="mt-4 rounded-[2rem] p-5 text-center"
        style={{
          background: "linear-gradient(150deg, rgba(113,53,183,0.85), rgba(46,16,96,0.95))",
          border: "1px solid var(--border)",
        }}
      >
        <p className="text-xs font-black uppercase tracking-[0.2em] text-[var(--rosa-claro)]">
          Código da sala
        </p>
        <p className="font-display mt-1 text-6xl tracking-wide text-[var(--creme)]">{data.code}</p>
        {qr ? (
          <img
            src={qr}
            alt={`QR Code de convite da sala ${data.code}`}
            className="mx-auto mt-4 w-44 rounded-3xl bg-[var(--creme)] p-2 shadow-[0_14px_30px_rgba(46,16,96,0.45)]"
          />
        ) : (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-[var(--dim)]">
            <QrCode size={18} /> Gerando QR Code…
          </p>
        )}
        <p className="mx-auto mt-3 max-w-sm text-sm text-[var(--lavanda)]">
          {inviteUrl
            ? "A turma pode apontar a câmera do celular para o QR Code e cair direto nesta sala — ou abrir o LILA TRUCO e tocar em “LER QR CODE 📷”."
            : "A turma abre o LILA TRUCO no próprio aparelho, toca em “LER QR CODE 📷” e aponta para este QR Code — ou digita o código em “Entrar em sala”."}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => void copy(data.code, "código")}
            className="btn-creme flex items-center gap-1.5 rounded-full px-5 py-2.5 font-black"
          >
            <Copy size={17} /> {copied === "código" ? "Código copiado!" : "Copiar código"}
          </button>
          <button
            type="button"
            onClick={() => void copy(invite, "convite")}
            className="flex items-center gap-1.5 rounded-full px-5 py-2.5 font-black text-[#3a136e]"
            style={{ background: "linear-gradient(135deg,var(--rosa),var(--rosa-claro))" }}
          >
            <Share2 size={17} /> {copied === "convite" ? "Convite copiado!" : "Copiar convite"}
          </button>
          {inviteUrl && (
            <button
              type="button"
              onClick={() => void copy(inviteUrl, "link")}
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-5 py-2.5 font-black text-white"
              style={{ border: "1px solid var(--border)" }}
            >
              <Copy size={17} /> {copied === "link" ? "Link copiado!" : "Copiar link"}
            </button>
          )}
        </div>
      </section>

      <section aria-label="Equipes" className="relative mt-4 grid grid-cols-2 gap-3">
        {([0, 1] as const).map((team) => {
          const members = data.players.filter((p) => p.team === team);
          const vagas = data.teamSize - members.length;
          return (
            <div
              key={team}
              className="rounded-3xl p-3"
              style={{
                background: "rgba(46,16,96,0.5)",
                border: `2px solid ${teamColor(team)}88`,
                backdropFilter: "blur(6px)",
              }}
            >
              <h2 className="text-center text-sm font-black uppercase tracking-wide" style={{ color: teamColor(team) }}>
                {team === 0 ? "💜 Time Roxo" : "🌸 Time Rosa"}
              </h2>
              <ul className="mt-2 space-y-2">
                {members.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-black/25 px-2 py-1.5">
                    <Avatar character={p.character} size={36} ring={teamColor(team)} dimmed={!p.online} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-black">
                        {p.nickname}
                        {p.id === data.you.playerId ? " (você)" : ""}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] font-bold text-[var(--dim)]">
                        {p.isHost && <Crown size={11} className="text-[var(--rosa)]" />}
                        {p.isBot ? "robô 🤖 · pronto ✓" : p.ready ? "pronto ✓" : p.online ? "aguardando" : "reconectando…"}
                      </span>
                    </span>
                    {p.isBot && data.you.isHost ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Remover ${p.nickname} da sala`}
                        onClick={() => onRemoveBot(p.id)}
                        className="shrink-0 rounded-full bg-white/10 p-1.5 text-[var(--dim)] disabled:opacity-40"
                      >
                        <X size={15} />
                      </button>
                    ) : (
                      p.ready && <Check size={17} className="shrink-0 text-emerald-300" />
                    )}
                  </li>
                ))}
                {Array.from({ length: vagas }).map((_, i) => (
                  <li
                    key={`vaga-${i}`}
                    className="rounded-2xl border border-dashed border-white/25 px-2 py-3 text-center text-xs font-bold text-[var(--dim)]"
                  >
                    vaga aberta
                  </li>
                ))}
              </ul>
              {data.you.team !== team && (
                <button
                  type="button"
                  disabled={busy || vagas <= 0}
                  onClick={() => onChooseTeam(team)}
                  className="mt-2 w-full rounded-full py-2.5 text-sm font-black text-white disabled:opacity-40"
                  style={{ background: team === 0 ? "var(--roxo)" : "#c24d7e" }}
                >
                  Entrar neste time
                </button>
              )}
            </div>
          );
        })}
      </section>

      {data.players.some((p) => p.team === null) && (
        <p className="mt-3 text-center text-sm font-bold text-[var(--dim)]">
          Sem time ainda:{" "}
          {data.players.filter((p) => p.team === null).map((p) => p.nickname).join(", ")}
        </p>
      )}

      <p role="status" className="relative mt-4 text-center font-bold text-[var(--lavanda)]">
        {statusText}
        {data.you.isHost && missing > 0 && (
          <span className="block text-sm font-semibold text-[var(--dim)]">
            Sem esperar a turma? Complete as vagas com robôs 🤖 — eles já entram prontos.
          </span>
        )}
      </p>

      <div className="relative mt-3 flex flex-col items-center gap-2 pb-6">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            playSound("click");
            onReady(!data.you.ready);
          }}
          className={`flex w-full max-w-md items-center justify-center gap-2 rounded-full px-8 py-4 text-xl font-black disabled:opacity-50 ${
            data.you.ready ? "" : "anim-pulse-glow"
          }`}
          style={
            data.you.ready
              ? { background: "rgba(255,247,232,0.16)", color: "#fff7e8" }
              : { background: "linear-gradient(90deg,#fff7e8,#ffe9f3)", color: "#3a136e", boxShadow: "0 12px 30px rgba(46,16,96,0.35)" }
          }
        >
          <Hand size={22} />
          {data.you.ready ? "Pronto ✓ (toque para cancelar)" : "Estou pronto ✦"}
        </button>
        <div className="flex flex-wrap justify-center gap-2">
          {data.you.isHost && missing > 0 && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  playSound("click");
                  onAddBot(false);
                }}
                className="flex items-center gap-1.5 rounded-full px-5 py-2.5 font-black text-white disabled:opacity-50"
                style={{
                  background: "rgba(46,16,96,0.55)",
                  border: "2px solid var(--rosa)",
                }}
              >
                <Bot size={18} /> Adicionar robô 🤖
              </button>
              {missing > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    playSound("click");
                    onAddBot(true);
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-white/10 px-5 py-2.5 font-black text-white disabled:opacity-50"
                >
                  <Plus size={18} /> Completar a mesa com robôs
                </button>
              )}
            </>
          )}
          {data.you.isHost && data.players.length > 1 && (
            <button
              type="button"
              disabled={busy}
              onClick={onSort}
              className="btn-soft flex items-center gap-1.5 rounded-full px-5 py-2.5 font-black disabled:opacity-50"
            >
              <Dices size={18} /> Sortear times
            </button>
          )}
          {!confirmLeave ? (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="rounded-full bg-white/5 px-5 py-2.5 font-bold text-[var(--dim)]"
            >
              Sair da sala
            </button>
          ) : (
            <>
              <button type="button" onClick={onLeave} className="rounded-full bg-[#8e2440] px-5 py-2.5 font-black text-white">
                Sair mesmo
              </button>
              <button type="button" onClick={() => setConfirmLeave(false)} className="rounded-full bg-white/10 px-5 py-2.5 font-black">
                Ficar
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function Finished({
  data,
  notice,
  busy,
  onRematch,
  onExit,
}: {
  data: RoomView;
  notice: string;
  busy: boolean;
  onRematch: () => void;
  onExit: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const game = data.game;
  const winner = game.winnerTeam;
  const iWon = winner !== null && winner === data.you.team;
  const winners = data.players.filter((p) => p.team === winner);
  const confetti = useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: (i % 12) * 0.35,
        duration: 3.4 + (i % 5) * 0.7,
        color: ["#f6a8c9", "#fbd3e4", "#cdb2f2", "#fff7e8", "#7c3aed"][i % 5] as string,
        size: 7 + (i % 4) * 3,
        round: i % 3 === 0,
      })),
    [],
  );
  const resultText = `💜 ${teamName(winner)} venceu por ${game.scores[0] ?? 0} x ${game.scores[1] ?? 0} no LILA TRUCO! ${
    data.mode === "paulista" ? "Truco Paulista" : "Truco Mineiro"
  } ${data.teamSize}x${data.teamSize}, direto do celular. Bora jogar truco? 🃏✦`;

  return (
    <main className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center overflow-hidden px-5 pb-safe pt-8 text-center">
      <SiteDecor word={iWon ? "vitória" : "truco"} />
      {iWon &&
        confetti.map((piece, i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute top-0"
            style={{
              left: `${piece.left}%`,
              width: piece.size,
              height: piece.round ? piece.size : piece.size * 0.45,
              background: piece.color,
              borderRadius: piece.round ? "50%" : 2,
              animation: `lila-confetti ${piece.duration}s linear ${piece.delay}s infinite`,
            }}
          />
        ))}
      <img
        src={iWon ? LILA.comemorando : LILA.triste}
        alt={iWon ? "Lila comemorando a vitória, de bracinhos para cima" : "Lila tristinha com a derrota"}
        className={`${iWon ? "anim-float" : ""} relative w-56 drop-shadow-[0_20px_32px_rgba(46,16,96,0.55)]`}
      />
      <p className="relative mt-5 flex items-center gap-2 text-sm font-black uppercase tracking-[0.2em] text-[var(--rosa-claro)]">
        <Trophy size={18} /> Fim de partida
      </p>
      <h1 className="relative mt-1 leading-none">
        {winner === null ? (
          <span className="font-display text-5xl text-[var(--creme)]">Partida encerrada</span>
        ) : iWon ? (
          <>
            <span className="font-display text-5xl text-[var(--creme)]">Vitória </span>
            <span className="font-serif-it text-5xl">da sua equipe!</span>
            <span className="text-4xl"> 🎉</span>
          </>
        ) : (
          <>
            <span className="font-display text-5xl text-[var(--creme)]">{teamName(winner)} </span>
            <span className="font-serif-it text-5xl">venceu.</span>
          </>
        )}
      </h1>
      {game.forfeitByTeam !== null && (
        <p className="mt-1 font-bold text-[var(--dim)]">
          {teamName(game.forfeitByTeam)} desistiu da partida.
        </p>
      )}
      <p className="font-display relative mt-3 text-6xl">
        <span style={{ color: teamColor(0) }}>{game.scores[0] ?? 0}</span>
        <span className="mx-2 text-[var(--dim)]">x</span>
        <span style={{ color: teamColor(1) }}>{game.scores[1] ?? 0}</span>
      </p>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        {data.mode === "paulista" ? "Truco Paulista" : "Truco Mineiro"} · {data.teamSize}x
        {data.teamSize} · {game.handNumber} mão(s) jogada(s)
      </p>

      {winners.length > 0 && (
        <div className="relative mt-5 flex flex-wrap justify-center gap-3">
          {winners.map((p) => (
            <div key={p.id} className="flex flex-col items-center">
              <Avatar character={p.character} size={64} ring="var(--creme)" />
              <span className="mt-1 max-w-[90px] truncate text-sm font-black">
                {p.nickname}{p.isBot ? " 🤖" : ""}
              </span>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <p role="alert" className="anim-pop mt-4 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-sm font-bold text-[#ffd7e2]">
          {notice}
        </p>
      )}

      <div className="relative mt-7 flex w-full max-w-md flex-col gap-2 pb-6">
        <button
          type="button"
          disabled={busy}
          onClick={onRematch}
          className="btn-creme anim-pulse-glow flex items-center justify-center gap-2 rounded-full px-8 py-4 text-xl font-black disabled:opacity-50"
        >
          <RotateCcw size={22} /> Jogar novamente ✦
        </button>
        <button
          type="button"
          onClick={async () => {
            if (await copyText(resultText)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 2200);
            }
          }}
          className="btn-soft flex items-center justify-center gap-2 rounded-full px-8 py-3.5 font-black"
        >
          <Share2 size={19} /> {copied ? "Resultado copiado!" : "Copiar resultado"}
        </button>
        <button
          type="button"
          onClick={onExit}
          className="rounded-full bg-white/10 px-8 py-3.5 font-black text-white"
        >
          Voltar ao início
        </button>
      </div>
      <p className="relative pb-6 text-sm font-bold text-[var(--dim)]">
        Vamos mais uma? <span className="font-serif-it">bora!</span> 💜
      </p>
    </main>
  );
}
