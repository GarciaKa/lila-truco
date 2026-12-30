// LILA TRUCO — Etapa 1 jogável: tela inicial, criar/entrar em sala,
// personagem, como jogar e configurações. A mesa vive em Mesa.tsx.

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  SafeAreaTopScrim,
  setFailureNoticeText,
  useSpaceViewer,
} from "@hatch/space-sdk/client";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  DoorOpen,
  Link2,
  Play,
  Settings as SettingsIcon,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Vibrate,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import { QrScanner } from "./QrScanner";
import { extractRoomCode } from "./qr";

const FIELDS = actionFields<typeof Actions>();
import { RoomScreen } from "./Mesa";
import {
  Avatar,
  CHARACTERS,
  CardBack,
  LILA,
  Logo,
  SiteDecor,
  characterById,
  loadLastRoom,
  loadProfile,
  loadSettings,
  playSound,
  saveLastRoom,
  saveProfile,
  saveSettings,
  type Profile,
  type Settings,
} from "./ui";

setFailureNoticeText(() => "Algo deu errado. Tente de novo.");

type Screen =
  | "home"
  | "create"
  | "bot"
  | "join"
  | "scan"
  | "profile"
  | "howto"
  | "settings"
  | "room";

export function App() {
  // Habilita a sincronização push entre aparelhos quando há viewer.
  useSpaceViewer();
  const [profile, setProfile] = useState<Profile>(() => loadProfile());
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings());
  const [screen, setScreen] = useState<Screen>("home");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [joinPrefill, setJoinPrefill] = useState("");
  const [afterProfile, setAfterProfile] = useState<Screen>("home");
  const [scanReturn, setScanReturn] = useState<"home" | "join">("home");

  useEffect(() => {
    // Link de convite aberto pela câmera do celular: ?sala=LILA-XXXX (ou
    // #sala=…) cai direto na tela de entrar, com o código preenchido.
    const sala = extractRoomCode(`${window.location.search}${window.location.hash}`);
    if (sala) {
      setJoinPrefill(sala);
      setScreen("join");
    }
  }, []);

  const updateProfile = (next: Profile) => {
    setProfile(next);
    saveProfile(next);
  };
  const updateSettings = (next: Settings) => {
    setSettingsState(next);
    saveSettings(next);
  };
  const enterRoom = (code: string) => {
    saveLastRoom(code);
    setRoomCode(code);
    setScreen("room");
  };
  const requireProfile = (next: Screen) => {
    const hasNickname = profile.nickname.trim().length > 0;
    if (!hasNickname) {
      setAfterProfile(next);
      setScreen("profile");
    } else {
      setScreen(next);
    }
  };
  const openScanner = (from: "home" | "join") => {
    playSound("click");
    setScanReturn(from);
    setScreen("scan");
  };
  const handleScanned = (code: string) => {
    // QR lido: direto para o fluxo de entrar naquela sala (perfil antes,
    // se a pessoa ainda não tiver apelido/personagem).
    setJoinPrefill(code);
    requireProfile("join");
  };

  return (
    <div className={settings.reducedMotion ? "reduced-motion" : undefined}>
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {screen === "room" && roomCode ? (
        <RoomScreen
          profile={profile}
          code={roomCode}
          onExit={() => {
            saveLastRoom(null);
            setRoomCode(null);
            setScreen("home");
          }}
        />
      ) : screen === "create" ? (
        <CreateScreen
          profile={profile}
          onBack={() => setScreen("home")}
          onCreated={enterRoom}
        />
      ) : screen === "bot" ? (
        <BotScreen
          profile={profile}
          onBack={() => setScreen("home")}
          onCreated={enterRoom}
        />
      ) : screen === "join" ? (
        <JoinScreen
          profile={profile}
          prefill={joinPrefill}
          onBack={() => setScreen("home")}
          onJoined={enterRoom}
          requireProfile={() => requireProfile("join")}
          onScan={(currentCode) => {
            setJoinPrefill(currentCode);
            openScanner("join");
          }}
        />
      ) : screen === "scan" ? (
        <QrScanner
          onCode={handleScanned}
          onCancel={() => setScreen(scanReturn)}
          onManual={() => setScreen("join")}
        />
      ) : screen === "profile" ? (
        <ProfileScreen
          profile={profile}
          onBack={() => setScreen("home")}
          onSave={(next) => {
            updateProfile(next);
            setScreen(afterProfile);
          }}
        />
      ) : screen === "howto" ? (
        <HowToScreen onBack={() => setScreen("home")} />
      ) : screen === "settings" ? (
        <SettingsScreen
          settings={settings}
          profile={profile}
          onChange={updateSettings}
          onBack={() => setScreen("home")}
          onProfile={() => {
            setAfterProfile("settings");
            setScreen("profile");
          }}
        />
      ) : (
        <HomeScreen
          profile={profile}
          onPlay={() => requireProfile("create")}
          onBot={() => requireProfile("bot")}
          onJoin={() => setScreen("join")}
          onScan={() => openScanner("home")}
          onProfile={() => {
            setAfterProfile("home");
            setScreen("profile");
          }}
          onHowTo={() => setScreen("howto")}
          onSettings={() => setScreen("settings")}
          onResume={enterRoom}
        />
      )}
    </div>
  );
}

function BackButton({ onBack, label = "Voltar" }: { onBack: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onBack}
      aria-label={label}
      className="btn-soft flex items-center gap-1 rounded-full px-4 py-2 font-black"
    >
      <ArrowLeft size={18} /> {label}
    </button>
  );
}

function HomeScreen({
  profile,
  onPlay,
  onBot,
  onJoin,
  onScan,
  onProfile,
  onHowTo,
  onSettings,
  onResume,
}: {
  profile: Profile;
  onPlay: () => void;
  onBot: () => void;
  onJoin: () => void;
  onScan: () => void;
  onProfile: () => void;
  onHowTo: () => void;
  onSettings: () => void;
  onResume: (code: string) => void;
}) {
  const lastRoom = loadLastRoom();
  return (
    <main className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center overflow-hidden px-5 pb-safe pt-6 text-center">
      <SiteDecor word="truco" />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-[3%] top-56 -rotate-12 opacity-80">
          <CardBack width={48} />
        </div>
        <div className="absolute right-[4%] top-72 rotate-12 opacity-80">
          <CardBack width={42} />
        </div>
      </div>

      <div className="relative self-start">
        <Logo size={40} />
      </div>

      <h1 className="relative mt-4 leading-[1.02]">
        <span className="font-display block text-[11.5vw] text-[var(--creme)] sm:text-6xl">
          O seu jogo,
        </span>
        <span className="font-display block text-[11.5vw] text-[var(--creme)] sm:text-6xl">
          a sua turma,
        </span>
        <span className="font-serif-it block text-[11vw] sm:text-6xl">a sua mesa.</span>
      </h1>

      <div className="relative mt-2">
        <img
          src={LILA.acenando}
          alt="Lila, a criaturinha roxa redondinha de pelúcia com anteninha de pompom, acenando"
          className="anim-float w-52 drop-shadow-[0_18px_28px_rgba(46,16,96,0.45)] sm:w-60"
        />
        <span className="anim-pop absolute -right-8 top-8 rotate-6 rounded-2xl rounded-bl-sm bg-[var(--creme)] px-3.5 py-1.5 font-black text-[#3a136e] shadow-lg">
          bora jogar? ✦
        </span>
      </div>

      {profile.nickname ? (
        <button
          type="button"
          onClick={onProfile}
          className="btn-soft relative mt-3 flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 font-black"
          aria-label={`Seu perfil: ${profile.nickname}. Toque para personalizar.`}
        >
          <Avatar character={profile.character} size={38} />
          {profile.nickname}
          <Sparkles size={16} className="text-[var(--rosa)]" />
        </button>
      ) : (
        <p className="relative mt-3 max-w-sm font-bold text-[var(--lavanda)]">
          Escolha um apelido e um personagem para sentar à mesa — sem conta, direto do seu aparelho.
        </p>
      )}

      {lastRoom && profile.nickname && (
        <button
          type="button"
          onClick={() => onResume(lastRoom)}
          className="anim-pop relative mt-4 flex items-center gap-2 rounded-full border border-[var(--rosa)] bg-[rgba(46,16,96,0.85)] px-5 py-2.5 font-black text-[var(--rosa-claro)]"
        >
          <Play size={18} /> Voltar para a sala {lastRoom}
        </button>
      )}

      <nav aria-label="Menu principal" className="relative mt-6 flex w-full max-w-md flex-col gap-2.5 pb-10">
        <button
          type="button"
          onClick={() => {
            playSound("click");
            onPlay();
          }}
          className="btn-creme anim-pulse-glow flex items-center justify-center gap-2 rounded-full px-8 text-2xl font-black tracking-wide"
          style={{ paddingTop: 18, paddingBottom: 18 }}
        >
          Jogar agora ✦
        </button>
        <button
          type="button"
          onClick={() => {
            playSound("click");
            onBot();
          }}
          className="flex items-center justify-center gap-2.5 rounded-full px-5 py-3.5 text-base font-black text-white sm:text-lg"
          style={{
            background: "rgba(46,16,96,0.55)",
            border: "2px solid var(--rosa)",
          }}
        >
          <Avatar character="robo" size={34} ring="var(--rosa)" />
          <span className="whitespace-nowrap">JOGAR CONTRA O ROBÔ 🤖</span>
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onJoin}
            className="btn-soft flex items-center justify-center gap-1.5 rounded-full px-3 py-3.5 text-base font-black sm:text-lg"
          >
            <DoorOpen size={20} /> Entrar em sala
          </button>
          <button
            type="button"
            onClick={onScan}
            className="btn-soft flex items-center justify-center gap-1.5 rounded-full px-3 py-3.5 text-base font-black sm:text-lg"
            style={{ border: "2px solid var(--rosa-claro)" }}
          >
            LER QR CODE 📷
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onProfile}
            className="btn-soft flex items-center justify-center gap-1.5 rounded-full px-4 py-3 font-black"
          >
            <Sparkles size={18} className="text-[var(--rosa)]" /> Personagem
          </button>
          <button
            type="button"
            onClick={onHowTo}
            className="btn-soft flex items-center justify-center gap-1.5 rounded-full px-4 py-3 font-black"
          >
            <BookOpen size={18} className="text-[var(--rosa)]" /> Como jogar
          </button>
        </div>
        <button
          type="button"
          onClick={onSettings}
          className="flex items-center justify-center gap-1.5 rounded-full px-4 py-3 font-bold text-[var(--lavanda)]"
        >
          <SettingsIcon size={18} /> Configurações
        </button>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--lavanda)]">
          <Users size={16} /> 1x1, 2x2 ou 3x3 · Paulista e Mineiro · cada um do seu aparelho
        </p>
      </nav>
    </main>
  );
}

function CreateScreen({
  profile,
  onBack,
  onCreated,
}: {
  profile: Profile;
  onBack: () => void;
  onCreated: (code: string) => void;
}) {
  const [mode, setMode] = useState<"paulista" | "mineiro">("paulista");
  const [teamSize, setTeamSize] = useState<1 | 2 | 3>(2);
  const [target, setTarget] = useState<12 | 15>(12);
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api.createRoom({
        token: profile.token,
        nickname: profile.nickname,
        character: profile.character,
        mode,
        teamSize,
        target,
      }),
    onSuccess: (result) => {
      playSound("deal");
      onCreated(result.code);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Não consegui criar a sala."),
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-4">
      <BackButton onBack={onBack} />
      <div className="mt-4 flex items-center gap-3">
        <img src={LILA.confiante} alt="Lila confiante, de olhinhos fechados e sorrindo" className="anim-float h-24 w-24 object-contain drop-shadow-[0_10px_16px_rgba(46,16,96,0.45)]" />
        <div>
          <h1 className="leading-none"><span className="font-display text-4xl text-[var(--creme)]">Criar </span><span className="font-serif-it text-4xl">sala.</span></h1>
          <p className="font-bold text-[var(--dim)]">Essa rodada promete!</p>
        </div>
      </div>

      <h2 className="mt-6 text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
        Modalidade
      </h2>
      <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Modalidade">
        {(
          [
            {
              value: "paulista" as const,
              title: "Truco Paulista",
              text: "Vira na mesa e manilhas que mudam a cada mão. Truco vale 3, seis, nove e doze.",
            },
            {
              value: "mineiro" as const,
              title: "Truco Mineiro",
              text: "Manilhas fixas: 4♣, 7♥, A♠ e 7♦. Mão vale 2, truco 4, seis, dez e doze.",
            },
          ]
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            onClick={() => setMode(option.value)}
            className="rounded-3xl p-4 text-left transition-transform active:scale-[0.98]"
            style={{
              background:
                mode === option.value
                  ? "rgba(255,247,232,0.18)"
                  : "rgba(46,16,96,0.45)",
              border: mode === option.value ? "2px solid var(--rosa)" : "2px solid var(--border)",
            }}
          >
            <span className="flex items-center justify-between text-lg font-black">
              {option.title}
              {mode === option.value && <Check className="text-[var(--rosa)]" size={20} />}
            </span>
            <span className="mt-1 block text-sm font-semibold text-[var(--lavanda)]">
              {option.text}
            </span>
          </button>
        ))}
      </div>

      <h2 className="mt-6 text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
        Jogadores
      </h2>
      <div className="mt-2 grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Quantidade de jogadores">
        {([1, 2, 3] as const).map((size) => (
          <button
            key={size}
            type="button"
            role="radio"
            aria-checked={teamSize === size}
            onClick={() => setTeamSize(size)}
            className="rounded-3xl px-3 py-4 text-center"
            style={{
              background: teamSize === size ? "rgba(255,247,232,0.18)" : "rgba(46,16,96,0.45)",
              border: teamSize === size ? "2px solid var(--rosa)" : "2px solid var(--border)",
            }}
          >
            <span className="block text-2xl font-black">{size}x{size}</span>
            <span className="text-xs font-bold text-[var(--dim)]">{size * 2} jogadores</span>
          </button>
        ))}
      </div>

      <h2 className="mt-6 text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
        Partida até
      </h2>
      <div className="mt-2 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pontuação final">
        {([12, 15] as const).map((points) => (
          <button
            key={points}
            type="button"
            role="radio"
            aria-checked={target === points}
            onClick={() => setTarget(points)}
            className="rounded-3xl px-3 py-4 text-center"
            style={{
              background: target === points ? "rgba(255,247,232,0.18)" : "rgba(46,16,96,0.45)",
              border: target === points ? "2px solid var(--rosa)" : "2px solid var(--border)",
            }}
          >
            <span className="text-2xl font-black">{points} pontos</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center font-bold text-[#ffd7e2]">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={create.isPending}
        onClick={() => create.mutate()}
        className="btn-creme anim-pulse-glow mt-7 flex w-full items-center justify-center gap-2 rounded-full px-8 py-4 text-xl font-black disabled:opacity-60"
      >
        <Users size={22} />
        {create.isPending ? "Criando sua sala…" : "Criar sala ✦"}
      </button>
      <p className="mt-3 pb-6 text-center text-sm font-semibold text-[var(--dim)]">
        Você recebe um código tipo LILA-4821 e um QR Code para chamar a turma.
      </p>
    </main>
  );
}

function BotScreen({
  profile,
  onBack,
  onCreated,
}: {
  profile: Profile;
  onBack: () => void;
  onCreated: (code: string) => void;
}) {
  const [mode, setMode] = useState<"paulista" | "mineiro">("paulista");
  const [target, setTarget] = useState<12 | 15>(12);
  const [error, setError] = useState("");
  const bolt = characterById("robo");
  const start = useMutation({
    mutationFn: () =>
      api.createBotMatch({
        token: profile.token,
        nickname: profile.nickname,
        character: profile.character,
        mode,
        target,
      }),
    onSuccess: (result) => {
      playSound("deal");
      onCreated(result.code);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Não consegui chamar o robô."),
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-4">
      <BackButton onBack={onBack} />
      <div className="mt-5 flex flex-col items-center text-center">
        <img
          src={bolt.img}
          alt="Bolt, o robozinho de pelúcia truqueiro"
          className="anim-float w-56 drop-shadow-[0_18px_28px_rgba(46,16,96,0.5)]"
        />
        <h1 className="mt-4 leading-none"><span className="font-display text-4xl text-[var(--creme)]">Você contra o </span><span className="font-serif-it text-4xl">robô bolt</span><span className="text-3xl"> 🤖</span></h1>
        <p className="mt-1 max-w-md font-bold text-[var(--dim)]">
          Partida 1x1 para jogar sozinha, sem esperar ninguém. O Bolt joga só com as cartas
          dele e o que já caiu na mesa — ele não vê as suas cartas.
        </p>
      </div>

      <h2 className="mt-6 text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
        Modalidade
      </h2>
      <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Modalidade">
        {(
          [
            {
              value: "paulista" as const,
              title: "Truco Paulista",
              text: "Vira na mesa e manilhas que mudam a cada mão. Truco vale 3, seis, nove e doze.",
            },
            {
              value: "mineiro" as const,
              title: "Truco Mineiro",
              text: "Manilhas fixas: 4♣, 7♥, A♠ e 7♦. Mão vale 2, truco 4, seis, dez e doze.",
            },
          ]
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            onClick={() => setMode(option.value)}
            className="rounded-3xl p-4 text-left transition-transform active:scale-[0.98]"
            style={{
              background:
                mode === option.value
                  ? "rgba(255,247,232,0.18)"
                  : "rgba(46,16,96,0.45)",
              border: mode === option.value ? "2px solid var(--rosa)" : "2px solid var(--border)",
            }}
          >
            <span className="flex items-center justify-between text-lg font-black">
              {option.title}
              {mode === option.value && <Check className="text-[var(--rosa)]" size={20} />}
            </span>
            <span className="mt-1 block text-sm font-semibold text-[var(--lavanda)]">
              {option.text}
            </span>
          </button>
        ))}
      </div>

      <h2 className="mt-6 text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
        Partida até
      </h2>
      <div className="mt-2 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pontuação final">
        {([12, 15] as const).map((points) => (
          <button
            key={points}
            type="button"
            role="radio"
            aria-checked={target === points}
            onClick={() => setTarget(points)}
            className="rounded-3xl px-3 py-4 text-center"
            style={{
              background: target === points ? "rgba(255,247,232,0.18)" : "rgba(46,16,96,0.45)",
              border: target === points ? "2px solid var(--rosa)" : "2px solid var(--border)",
            }}
          >
            <span className="text-2xl font-black">{points} pontos</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center font-bold text-[#ffd7e2]">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={start.isPending}
        onClick={() => start.mutate()}
        className="btn-creme anim-pulse-glow mt-7 flex w-full items-center justify-center gap-2 rounded-full px-8 py-4 text-xl font-black disabled:opacity-60"
      >
        <Bot size={24} />
        {start.isPending ? "Chamando o Bolt…" : "Entrar na partida ✦"}
      </button>
      <p className="mt-3 pb-6 text-center text-sm font-semibold text-[var(--dim)]">
        Ele pede truco, aceita, corre e aumenta com critério. Será que você tem coragem? 🔥
      </p>
    </main>
  );
}

function JoinScreen({
  profile,
  prefill,
  onBack,
  onJoined,
  requireProfile,
  onScan,
}: {
  profile: Profile;
  prefill: string;
  onBack: () => void;
  onJoined: (code: string) => void;
  requireProfile: () => void;
  onScan: (currentCode: string) => void;
}) {
  const [code, setCode] = useState(prefill);
  const [error, setError] = useState("");
  const [pasteNotice, setPasteNotice] = useState("");
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const digits = normalized.replace(/^LILA/, "");
  const fullCode = /^\d{4}$/.test(digits) ? `LILA-${digits}` : "";

  const preview = useQuery({
    queryKey: ["preview", fullCode],
    queryFn: () => api.previewRoom({ code: fullCode }),
    enabled: fullCode.length > 0,
    retry: false,
  });
  const join = useMutation({
    mutationFn: () =>
      api.joinRoom({
        token: profile.token,
        nickname: profile.nickname,
        character: profile.character,
        code: fullCode,
      }),
    onSuccess: (result) => {
      playSound("deal");
      onJoined(result.code);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Não consegui entrar na sala."),
  });

  const submit = () => {
    setError("");
    if (!fullCode) {
      setError("Digite o código da sala, por exemplo LILA-4821.");
      return;
    }
    const hasNickname = profile.nickname.trim().length > 0;
    if (!hasNickname) {
      setError("Antes, escolha seu apelido e personagem.");
      requireProfile();
      return;
    }
    join.mutate();
  };

  // Colar o convite inteiro ou o link no campo também funciona: o código
  // da sala é reconhecido e preenchido sozinho.
  const handleCodeChange = (value: string) => {
    setPasteNotice("");
    if (value.trim().length > 10) {
      const extracted = extractRoomCode(value);
      if (extracted) {
        setCode(extracted);
        setError("");
        setPasteNotice(`Convite reconhecido: sala ${extracted} 💜`);
        return;
      }
    }
    setCode(value.toUpperCase());
  };

  const pasteInvite = async () => {
    setError("");
    setPasteNotice("");
    try {
      const text = await navigator.clipboard.readText();
      const extracted = text ? extractRoomCode(text) : null;
      if (extracted) {
        setCode(extracted);
        setPasteNotice(`Convite reconhecido: sala ${extracted} 💜`);
        playSound("click");
        return;
      }
      setError(
        text
          ? "Não achei um código de sala no que foi copiado. Copie o convite completo (com LILA-XXXX) e tente de novo."
          : "A área de transferência está vazia. Copie o convite da turma e toque aqui de novo.",
      );
    } catch {
      setError(
        "Toque no campo do código, segure o dedo e escolha “Colar” — o convite é reconhecido sozinho.",
      );
    }
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-4">
      <BackButton onBack={onBack} />
      <div className="mt-6 flex flex-col items-center text-center">
        <img src={LILA.lupa} alt="Lila com uma lupa, procurando a sala" className="anim-float w-40 drop-shadow-[0_16px_24px_rgba(46,16,96,0.45)]" />
        <h1 className="mt-4 leading-none"><span className="font-display text-4xl text-[var(--creme)]">Entrar em uma </span><span className="font-serif-it text-4xl">sala.</span></h1>
        <p className="mt-1 max-w-sm font-bold text-[var(--dim)]">
          Leia o QR Code da sala com a câmera, cole o convite ou digite o código que a turma te
          mandou.
        </p>
        <button
          type="button"
          onClick={() => onScan(code)}
          className="mt-4 flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-lg font-black text-white"
          style={{
            background: "linear-gradient(135deg,#3a136e,#7c3aed)",
            border: "2px solid var(--rosa)",
          }}
        >
          LER QR CODE 📷
        </button>
      </div>

      <form
        className="mx-auto mt-6 max-w-md"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="room-code" className="text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
          Código da sala
        </label>
        <input
          id="room-code"
          value={code}
          onChange={(event) => handleCodeChange(event.target.value)}
          onPaste={(event) => {
            // Convite/link colado é reconhecido antes do limite do campo.
            const pasted = event.clipboardData.getData("text");
            const extracted = pasted ? extractRoomCode(pasted) : null;
            if (extracted) {
              event.preventDefault();
              setCode(extracted);
              setError("");
              setPasteNotice(`Convite reconhecido: sala ${extracted} 💜`);
            }
          }}
          placeholder="LILA-4821"
          autoComplete="off"
          autoCapitalize="characters"
          {...FIELDS.joinRoom.code}
          className="mt-2 w-full rounded-3xl bg-[rgba(46,16,96,0.85)] px-5 py-4 text-center text-3xl font-black tracking-[0.15em] text-white outline-none placeholder:text-white/30"
          style={{ border: "2px solid var(--border)" }}
        />
        <button
          type="button"
          onClick={() => void pasteInvite()}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-white/10 px-4 py-2.5 font-black"
        >
          <Link2 size={17} className="text-[var(--rosa)]" /> Colar convite ou link
        </button>
        {pasteNotice && (
          <p role="status" className="anim-pop mt-3 rounded-2xl bg-white/10 px-4 py-2.5 text-center font-bold text-[var(--rosa-claro)]">
            {pasteNotice}
          </p>
        )}
        {fullCode && preview.data && (
          <p role="status" className="anim-pop mt-3 rounded-2xl bg-white/10 px-4 py-3 text-center font-bold">
            {preview.data.exists ? (
              <>
                Sala {preview.data.code}:{" "}
                {preview.data.mode === "paulista" ? "Truco Paulista" : "Truco Mineiro"} ·{" "}
                {preview.data.teamSize}x{preview.data.teamSize} · até {preview.data.target}{" "}
                pontos · {preview.data.playerCount}/{preview.data.capacity} jogadores
                {preview.data.botCount > 0 && ` (com ${preview.data.botCount} robô(s) 🤖)`}
                {preview.data.status === "playing" && " · partida em andamento"}
                {preview.data.status === "finished" && " · partida encerrada"}
              </>
            ) : (
              "Nenhuma sala com esse código. Confira os números e tente de novo."
            )}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center font-bold text-[#ffd7e2]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={join.isPending}
          className="btn-creme anim-pulse-glow mt-5 flex w-full items-center justify-center gap-2 rounded-full px-8 py-4 text-xl font-black disabled:opacity-60"
        >
          <DoorOpen size={22} />
          {join.isPending ? "Entrando…" : "Entrar na sala ✦"}
        </button>
      </form>
      <p className="mx-auto mt-4 max-w-md pb-6 text-center text-sm font-semibold text-[var(--dim)]">
        Se você já estava nessa sala neste aparelho, entrar de novo reconecta você ao mesmo lugar,
        com suas cartas e o placar preservados.
      </p>
    </main>
  );
}

function ProfileScreen({
  profile,
  onBack,
  onSave,
}: {
  profile: Profile;
  onBack: () => void;
  onSave: (profile: Profile) => void;
}) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [character, setCharacter] = useState(() => characterById(profile.character).id);
  const [error, setError] = useState("");
  const selected = characterById(character);

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-4">
      <BackButton onBack={onBack} />
      <h1 className="mt-4 leading-none"><span className="font-display text-4xl text-[var(--creme)]">Seu </span><span className="font-serif-it text-4xl">personagem.</span></h1>
      <p className="mt-1 font-bold text-[var(--dim)]">
        Apelido e personagem ficam salvos neste aparelho e valem para todas as salas.
      </p>

      <div className="mt-5 flex items-center gap-4">
        <img
          key={selected.id}
          src={selected.img}
          alt={`${selected.name}, ${selected.title}`}
          className="anim-pop h-32 w-32 object-contain drop-shadow-[0_14px_20px_rgba(46,16,96,0.45)]"
        />
        <div className="min-w-0 flex-1">
          <label htmlFor="nickname" className="text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
            Apelido
          </label>
          <input
            id="nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Como a turma te chama?"
            {...FIELDS.updateProfile.nickname}
            autoComplete="nickname"
            className="mt-1.5 w-full rounded-2xl bg-[rgba(46,16,96,0.85)] px-4 py-3 text-lg font-black text-white outline-none placeholder:text-white/30"
            style={{ border: "2px solid var(--border)" }}
          />
          <p className="mt-1.5 font-bold text-[var(--lilas)]">
            {selected.name}, {selected.title}
          </p>
        </div>
      </div>

      <h2 className="mt-6 text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]">
        Escolha seu personagem
      </h2>
      <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Personagem">
        {CHARACTERS.map((def) => (
          <button
            key={def.id}
            type="button"
            role="radio"
            aria-checked={character === def.id}
            aria-label={`${def.name}, ${def.title}`}
            onClick={() => {
              setCharacter(def.id);
              playSound("click");
            }}
            className="flex flex-col items-center gap-1 rounded-3xl p-1.5"
            style={{
              background: character === def.id ? "rgba(113,53,183,0.65)" : "rgba(46,16,96,0.5)",
              border: character === def.id ? "2px solid var(--rosa)" : "2px solid transparent",
            }}
          >
            <Avatar character={def.id} size={54} ring={character === def.id ? "var(--rosa)" : "transparent"} />
            <span className="w-full truncate text-center text-[11px] font-black leading-tight">
              {def.name}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
        Personagens são só estilo: nenhum dá vantagem na mesa. 💜
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center font-bold text-[#ffd7e2]">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          if (!nickname.trim()) {
            setError("Escolha um apelido para a turma te reconhecer na mesa.");
            return;
          }
          playSound("accept");
          onSave({ ...profile, nickname: nickname.trim(), character });
        }}
        className="btn-creme anim-pulse-glow mt-6 flex w-full items-center justify-center gap-2 rounded-full px-8 py-4 text-xl font-black"
      >
        <Check size={22} /> Salvar e bora jogar ✦
      </button>
      <div className="pb-6" />
    </main>
  );
}

function SettingsScreen({
  settings,
  profile,
  onChange,
  onBack,
  onProfile,
}: {
  settings: Settings;
  profile: Profile;
  onChange: (settings: Settings) => void;
  onBack: () => void;
  onProfile: () => void;
}) {
  const toggle = (key: keyof Settings) => {
    const next = { ...settings, [key]: !settings[key] };
    onChange(next);
    if (key === "sound" && next.sound) playSound("click");
  };
  const rows: {
    key: keyof Settings;
    title: string;
    text: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: "sound",
      title: "Sons do jogo",
      text: "Carta jogada, truco, vitória e cliques.",
      icon: settings.sound ? <Volume2 size={20} /> : <VolumeX size={20} />,
    },
    {
      key: "vibration",
      title: "Vibração",
      text: "Aviso vibrando na sua vez e nos pedidos de truco.",
      icon: <Vibrate size={20} />,
    },
    {
      key: "reducedMotion",
      title: "Movimento reduzido",
      text: "Desliga animações e confetes para uma experiência calma.",
      icon: <Sparkles size={20} />,
    },
  ];
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-4">
      <BackButton onBack={onBack} />
      <h1 className="mt-4 leading-none"><span className="font-display text-4xl text-[var(--creme)]">Suas </span><span className="font-serif-it text-4xl">configurações.</span></h1>
      <div className="mt-5 space-y-2.5">
        {rows.map((row) => (
          <button
            key={row.key}
            type="button"
            role="switch"
            aria-checked={settings[row.key]}
            aria-label={row.title}
            onClick={() => toggle(row.key)}
            className="flex w-full items-center gap-3 rounded-3xl bg-[rgba(46,16,96,0.75)] p-4 text-left"
            style={{ border: "1px solid var(--border)" }}
          >
            <span className="text-[var(--rosa)]">{row.icon}</span>
            <span className="flex-1">
              <span className="block font-black">{row.title}</span>
              <span className="block text-sm font-semibold text-[var(--dim)]">{row.text}</span>
            </span>
            <span
              className="relative h-8 w-14 shrink-0 rounded-full transition-colors"
              style={{ background: settings[row.key] ? "var(--roxo)" : "rgba(255,255,255,0.15)" }}
            >
              <span
                className="absolute top-1 h-6 w-6 rounded-full bg-white transition-all"
                style={{ left: settings[row.key] ? 26 : 4 }}
              />
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onProfile}
        className="mt-4 flex w-full items-center gap-3 rounded-3xl bg-[rgba(46,16,96,0.75)] p-4 text-left"
        style={{ border: "1px solid var(--border)" }}
      >
        <Avatar character={profile.character} size={44} />
        <span className="flex-1">
          <span className="block font-black">{profile.nickname || "Criar perfil"}</span>
          <span className="block text-sm font-semibold text-[var(--dim)]">
            Trocar apelido ou personagem
          </span>
        </span>
        <Sparkles size={20} className="text-[var(--rosa)]" />
      </button>
      <div className="mt-8 flex flex-col items-center gap-1 pb-6 text-center">
        <Logo size={30} />
        <p className="text-sm font-bold text-[var(--dim)]">
          O seu jogo, a sua turma, <span className="font-serif-it">a sua mesa.</span>
        </p>
      </div>
    </main>
  );
}

function HowToScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<"paulista" | "mineiro">("paulista");
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-4">
      <BackButton onBack={onBack} />
      <div className="mt-4 flex items-center gap-3">
        <img src={LILA.pensativa} alt="Lila pensativa, com as mãozinhas juntas" className="anim-float h-24 w-24 object-contain drop-shadow-[0_10px_16px_rgba(46,16,96,0.45)]" />
        <div>
          <h1 className="leading-none"><span className="font-display text-4xl text-[var(--creme)]">Como </span><span className="font-serif-it text-4xl">jogar.</span></h1>
          <p className="font-bold text-[var(--dim)]">Duas tradições, uma mesa só. ✦</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2" role="tablist" aria-label="Modalidade">
        {(
          [
            ["paulista", "Truco Paulista"],
            ["mineiro", "Truco Mineiro"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className="rounded-full px-4 py-3 font-black"
            style={{
              background: tab === value ? "linear-gradient(90deg,#fff7e8,#ffe9f3)" : "rgba(46,16,96,0.7)",
              color: tab === value ? "#3a136e" : "#fff",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <article className="mt-5 space-y-4 pb-8 font-semibold leading-relaxed text-[var(--lavanda)]">
        {tab === "paulista" ? (
          <>
            <Section title="O baralho e a vira">
              Baralho de 40 cartas (sem 8, 9 e 10). Cada jogador recebe 3 cartas e uma carta é
              virada na mesa: a <strong>vira</strong>. As <strong>manilhas</strong> são as cartas
              do número seguinte ao da vira — se a vira é 7, as manilhas são os Q; se a vira é 3,
              as manilhas são os 4.
            </Section>
            <Section title="Força das cartas">
              Manilhas primeiro, na ordem de naipes: <strong>♣ Paus &gt; ♥ Copas &gt; ♠ Espadas
              &gt; ♦ Ouros</strong>. Depois as cartas comuns, da maior para a menor:{" "}
              <strong>3, 2, Ás, Rei, Valete, Dama, 7, 6, 5, 4</strong>.
            </Section>
            <Section title="Mão de onze">
              Com 11 pontos (a 1 do alvo), sua equipe vê as cartas uma da outra e decide: jogar a
              mão valendo <strong>3</strong> ou correr e dar <strong>1</strong> ao adversário.
              Nessa mão não pode pedir truco.
            </Section>
          </>
        ) : (
          <>
            <Section title="Manilhas fixas">
              No Mineiro não tem vira: as manilhas são sempre as mesmas, nesta ordem:{" "}
              <strong>4♣ (zap) &gt; 7♥ (copas) &gt; A♠ (espadilha) &gt; 7♦ (ouros)</strong>.
            </Section>
            <Section title="Força das cartas">
              Depois das manilhas vêm as comuns, da maior para a menor:{" "}
              <strong>3, 2, Ás, Rei, Valete, Dama, 7, 6, 5, 4</strong> (sem contar as cartas que
              já são manilha).
            </Section>
            <Section title="Mão de dez">
              Com 10 pontos (a 2 do alvo), sua equipe vê as cartas uma da outra e decide: jogar a
              mão valendo <strong>4</strong> ou correr e dar <strong>2</strong> ao adversário.
              Nessa mão não pode pedir truco.
            </Section>
          </>
        )}

        <Section title="Rodadas e empates">
          A mão tem até 3 rodadas; quem faz 2 leva a mão. Empatou a primeira? A segunda decide.
          Fez a primeira e a segunda empatou? A mão é de quem fez a primeira. Cada um fez uma e a
          terceira empatou? Vale a primeira. Três empates: ninguém pontua. Quem vence a rodada
          sai jogando na próxima; em empate, quem era “mão” continua saindo.
        </Section>
        <Section title="Truco, seis, nove/dez e doze">
          {tab === "paulista" ? (
            <>
              A mão começa valendo <strong>1</strong>. Na sua vez de jogar, você pode pedir{" "}
              <strong>TRUCO (3)</strong>. O adversário aceita, corre (você faz o valor anterior)
              ou aumenta para <strong>SEIS (6)</strong> — e a conversa pode subir até{" "}
              <strong>NOVE (9)</strong> e <strong>DOZE (12)</strong>. Quem fez o último aumento
              não pode aumentar de novo: a vez de subir é do outro lado.
            </>
          ) : (
            <>
              A mão começa valendo <strong>2</strong>. Na sua vez de jogar, você pode pedir{" "}
              <strong>TRUCO (4)</strong>. O adversário aceita, corre (você faz o valor anterior)
              ou aumenta para <strong>SEIS (6)</strong> — e a conversa pode subir até{" "}
              <strong>DEZ (10)</strong> e <strong>DOZE (12)</strong>. Quem fez o último aumento
              não pode aumentar de novo: a vez de subir é do outro lado.
            </>
          )}
        </Section>
        <Section title="Treine contra o robô 🤖">
          Sem turma por perto? Toque em <strong>JOGAR CONTRA O ROBÔ</strong> na tela inicial e
          enfrente o Bolt no 1x1, Paulista ou Mineiro. Ele joga só com as cartas dele e o que já
          caiu na mesa — pede truco quando está forte e corre quando está fraco. Na sala de
          espera, quem criou a sala também pode adicionar robôs nas vagas vazias para completar
          o 2x2 ou o 3x3.
        </Section>
        <Section title="Entrar com QR Code 📷">
          Quem cria a sala vê o <strong>QR Code</strong> e o código (tipo LILA-4821) na sala de
          espera. Para entrar, a outra pessoa abre o LILA TRUCO no próprio celular, toca em{" "}
          <strong>LER QR CODE 📷</strong> na tela inicial, permite a câmera e aponta para o QR
          Code na tela de quem criou — o jogo reconhece a sala e leva direto para entrar. Sem
          câmera, dá para tocar em <strong>Entrar em sala</strong> e digitar o código ou colar o
          convite. Para testar sozinha com dois aparelhos: crie a sala em um, leia o QR Code com
          o outro e marque <strong>Estou pronto ✦</strong> nos dois.
        </Section>
        <Section title="Equipes e vitória">
          No 2x2 e 3x3, Time Roxo contra Time Rosa, com os jogadores alternados ao redor da
          mesa. Vence quem chegar primeiro ao alvo da sala (12 ou 15 pontos). Suas cartas só
          aparecem no seu aparelho — o servidor guarda as mãos e só mostra a sua para você.
        </Section>
        <p className="rounded-3xl bg-[rgba(46,16,96,0.8)] p-4 text-center font-black text-[var(--rosa-claro)]">
          Dica da Lila: truco é coragem com cartas na mão. Será que você tem coragem? 🔥
        </p>
      </article>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-[rgba(46,16,96,0.55)] p-4" style={{ border: "1px solid var(--border)" }}>
      <h2 className="font-black text-white">{title}</h2>
      <p className="mt-1">{children}</p>
    </section>
  );
}
