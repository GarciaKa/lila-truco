// LILA TRUCO — peças visuais compartilhadas: a Lila mascote oficial da
// Muse (criaturinha roxa redondinha de pelúcia, anteninha com pompom, em
// alta resolução com transparência) e a turma toda na mesma família de
// pelúcias fofinhas — corpinho oval, rostinho claro, olhões brilhantes e
// bochechas rosadas, inclusive o Robô Bolt de feltro. Cartas, perfil
// local e sons também vivem aqui.

import lilaFeliz from "./assets/lila-feliz.webp";
import lilaConfiante from "./assets/lila-confiante.webp";
import lilaAcenando from "./assets/lila-acenando.webp";
import lilaAndando from "./assets/lila-andando.webp";
import lilaPensativa from "./assets/lila-pensativa.webp";
import lilaSurpresa from "./assets/lila-surpresa.webp";
import lilaComemorando from "./assets/lila-comemorando.webp";
import lilaTriste from "./assets/lila-triste.webp";
import lilaLupa from "./assets/lila-lupa.webp";
import charRaposa from "./assets/char-raposa.webp";
import charSapo from "./assets/char-sapo.webp";
import charCoruja from "./assets/char-coruja.webp";
import charRobo from "./assets/char-robo.webp";
import charGato from "./assets/char-gato.webp";
import charCapivara from "./assets/char-capivara.webp";
import charDragao from "./assets/char-dragao.webp";
import charOnca from "./assets/char-onca.webp";
import charPinguim from "./assets/char-pinguim.webp";
import charTartaruga from "./assets/char-tartaruga.webp";
import charMacaco from "./assets/char-macaco.webp";
import charArara from "./assets/char-arara.webp";

export const LILA = {
  feliz: lilaFeliz,
  confiante: lilaConfiante,
  acenando: lilaAcenando,
  andando: lilaAndando,
  pensativa: lilaPensativa,
  surpresa: lilaSurpresa,
  comemorando: lilaComemorando,
  triste: lilaTriste,
  lupa: lilaLupa,
  truco: lilaComemorando,
};

/** Florzinha rosa de pétalas arredondadas, do site da lila. */
export function Flower({ size = 44, className = "" }: { size?: number; className?: string }) {
  const petals = [0, 60, 120, 180, 240, 300];
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
    >
      {petals.map((deg) => (
        <ellipse
          key={deg}
          cx="50"
          cy="26"
          rx="17"
          ry="24"
          fill="var(--rosa-claro)"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="10" fill="var(--creme)" />
    </svg>
  );
}

/**
 * Decoração mínima do site: brilhos ✦ lilás, florzinha rosa, pontinhos
 * halftone e palavra gigante fantasma cortada na margem.
 */
export function SiteDecor({ word = "truco" }: { word?: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="halftone absolute -right-10 -top-10 h-52 w-52 opacity-60" />
      <span className="absolute right-[16%] top-14 text-2xl text-[var(--rosa-claro)]">✦</span>
      <span className="absolute left-[8%] top-40 text-base text-[var(--lilas)]">✦</span>
      <span className="absolute bottom-64 right-[8%] text-lg text-[var(--rosa-claro)]">✦</span>
      <Flower size={46} className="absolute bottom-36 right-4 opacity-90" />
      <span
        className="font-display absolute -bottom-8 -left-3 select-none leading-none text-white/[0.09]"
        style={{ fontSize: "clamp(110px, 34vw, 220px)" }}
      >
        {word}
      </span>
    </div>
  );
}

/** Logo “lila.” serifado itálico + truco em display, como no site. */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <p aria-label="lila truco" className="leading-none">
      <span className="logo-lila" style={{ fontSize: size }}>
        lila.
      </span>{" "}
      <span
        className="font-display text-[var(--rosa-claro)]"
        style={{ fontSize: size * 0.52, letterSpacing: "0.14em" }}
      >
        truco
      </span>
    </p>
  );
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  img: string;
  /** Pelúcia transparente: mostrar inteira, sem cortar orelha/antena/cauda. */
  contain?: boolean;
}

export const CHARACTERS: CharacterDef[] = [
  { id: "lila", name: "Lila", title: "a mascote original ✦", img: lilaFeliz, contain: true },
  { id: "raposa", name: "Nina", title: "a raposa esperta", img: charRaposa, contain: true },
  { id: "sapo", name: "Zé Viola", title: "o sapo violeiro", img: charSapo, contain: true },
  { id: "coruja", name: "Olívia", title: "a coruja sábia", img: charCoruja, contain: true },
  { id: "robo", name: "Bolt", title: "o robô truqueiro", img: charRobo, contain: true },
  { id: "gato", name: "Teco", title: "o gato malandro", img: charGato, contain: true },
  { id: "capivara", name: "Capi", title: "a capivara tranquila", img: charCapivara, contain: true },
  { id: "dragao", name: "Faísca", title: "o dragãozinho", img: charDragao, contain: true },
  { id: "onca", name: "Jaci", title: "a onça confiante", img: charOnca, contain: true },
  { id: "pinguim", name: "Otto", title: "o pinguim de óculos", img: charPinguim, contain: true },
  { id: "tartaruga", name: "Teca", title: "a tartaruga paciente", img: charTartaruga, contain: true },
  { id: "macaco", name: "Beto", title: "o macaco animado", img: charMacaco, contain: true },
  { id: "arara", name: "Violeta", title: "a arara elegante", img: charArara, contain: true },
];

export function characterById(id: string): CharacterDef {
  const exact = CHARACTERS.find((c) => c.id === id);
  if (exact) return exact;
  // IDs antigos da galeria só-Lila (lila-feliz, lila-dourada…) viram a Lila.
  if (id.startsWith("lila")) return CHARACTERS[0] as CharacterDef;
  return CHARACTERS[0] as CharacterDef;
}

export function Avatar({
  character,
  size = 56,
  ring,
  dimmed = false,
}: {
  character: string;
  size?: number;
  ring?: string;
  dimmed?: boolean;
}) {
  const def = characterById(character);
  return (
    <img
      src={def.img}
      alt={`${def.name}, ${def.title}`}
      width={size}
      height={size}
      className="shrink-0 rounded-full object-contain"
      style={{
        width: size,
        height: size,
        objectPosition: "50% 55%",
        padding: Math.max(1, size * 0.03),
        filter: dimmed ? "grayscale(0.5) opacity(0.65)" : undefined,
        border: `3px solid ${ring ?? "var(--lilas)"}`,
        background:
          "radial-gradient(circle at 50% 35%, #fff7e8 0%, #fbd3e4 70%, #f6a8c9 100%)",
      }}
    />
  );
}

// ---------- Cartas ----------

export interface CardLike {
  rank: string;
  suit: string;
}

export const SUIT_META: Record<string, { symbol: string; color: string; name: string }> = {
  paus: { symbol: "♣", color: "#1d7a3a", name: "Paus" },
  copas: { symbol: "♥", color: "#c6284a", name: "Copas" },
  espadas: { symbol: "♠", color: "#26355e", name: "Espadas" },
  ouros: { symbol: "♦", color: "#d98a12", name: "Ouros" },
};

export const RANK_NAME: Record<string, string> = {
  A: "Ás", K: "Rei", J: "Valete", Q: "Dama",
  "2": "2", "3": "3", "4": "4", "5": "5", "6": "6", "7": "7",
};

export function cardName(card: CardLike): string {
  const suit = SUIT_META[card.suit]?.name ?? card.suit;
  return `${RANK_NAME[card.rank] ?? card.rank} de ${suit}`;
}

const MINEIRO_MANILHA_IDS = new Set(["4-paus", "7-copas", "A-espadas", "7-ouros"]);
const RANK_ORDER = ["4", "5", "6", "7", "Q", "J", "K", "A", "2", "3"];

/** Só para destaque visual; quem decide a força é o servidor. */
export function isManilhaVisual(
  mode: string,
  card: CardLike,
  vira: CardLike | null,
): boolean {
  if (mode === "mineiro") return MINEIRO_MANILHA_IDS.has(`${card.rank}-${card.suit}`);
  if (!vira) return false;
  const idx = RANK_ORDER.indexOf(vira.rank);
  return card.rank === RANK_ORDER[(idx + 1) % RANK_ORDER.length];
}

export function CardFace({
  card,
  manilha = false,
  width = 76,
  onClick,
  disabled = false,
  highlighted = false,
  label,
}: {
  card: CardLike;
  manilha?: boolean;
  width?: number;
  onClick?: () => void;
  disabled?: boolean;
  highlighted?: boolean;
  label?: string;
}) {
  const meta = SUIT_META[card.suit] ?? { symbol: "?", color: "#333", name: card.suit };
  const height = Math.round(width * 1.42);
  const content = (
    <>
      <span
        className="absolute left-1.5 top-1 font-black leading-none"
        style={{ color: meta.color, fontSize: width * 0.26 }}
      >
        {card.rank}
        <span className="block text-center" style={{ fontSize: width * 0.2 }}>
          {meta.symbol}
        </span>
      </span>
      <span
        className="absolute inset-0 flex items-center justify-center"
        style={{ color: meta.color, fontSize: width * 0.52 }}
        aria-hidden
      >
        {meta.symbol}
      </span>
      <span
        className="absolute bottom-1 right-1.5 rotate-180 font-black leading-none"
        style={{ color: meta.color, fontSize: width * 0.26 }}
      >
        {card.rank}
        <span className="block text-center" style={{ fontSize: width * 0.2 }}>
          {meta.symbol}
        </span>
      </span>
      {manilha && (
        <span
          className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-1.5 py-px text-[9px] font-black tracking-wide text-[#3a136e]"
          style={{ background: "linear-gradient(90deg,var(--rosa),var(--rosa-claro))" }}
        >
          ✦ MANILHA
        </span>
      )}
    </>
  );
  const style: React.CSSProperties = {
    width,
    height,
    background: "linear-gradient(160deg,#fffdf6 0%,#fff1e2 55%,#ffe9f3 100%)",
    border: manilha
      ? "3px solid var(--rosa)"
      : highlighted
        ? "3px solid var(--lilas)"
        : "2px solid rgba(46,16,96,0.25)",
    boxShadow: manilha
      ? "0 0 18px rgba(246,168,201,0.85), 0 8px 18px rgba(46,16,96,0.45)"
      : "0 8px 18px rgba(0,0,0,0.45)",
    opacity: disabled ? 0.75 : 1,
  };
  if (onClick) {
    return (
      <button
        type="button"
        aria-label={label ?? `Jogar ${cardName(card)}${manilha ? " (manilha)" : ""}`}
        onClick={onClick}
        disabled={disabled}
        className="relative shrink-0 rounded-xl transition-transform active:scale-95"
        style={style}
      >
        {content}
      </button>
    );
  }
  return (
    <div
      role="img"
      aria-label={label ?? cardName(card)}
      className="relative shrink-0 rounded-xl"
      style={style}
    >
      {content}
    </div>
  );
}

export function CardBack({ width = 44 }: { width?: number }) {
  const height = Math.round(width * 1.42);
  return (
    <div
      aria-hidden
      className="relative shrink-0 rounded-lg"
      style={{
        width,
        height,
        background:
          "radial-gradient(circle at 50% 38%, #a58cff 0%, #7c3aed 48%, #47139c 100%)",
        border: "2px solid var(--creme)",
        boxShadow: "0 6px 14px rgba(46,16,96,0.5)",
      }}
    >
      <span
        className="absolute inset-0 flex items-center justify-center text-[var(--creme)]"
        style={{ fontSize: width * 0.52 }}
      >
        ✦
      </span>
      <span
        className="pointer-events-none absolute inset-1 rounded-md"
        style={{ border: "1px solid rgba(251,211,228,0.65)" }}
      />
      <span
        className="absolute bottom-[7%] left-1/2 -translate-x-1/2 text-[var(--rosa-claro)]"
        style={{ fontSize: width * 0.24 }}
      >
        ✿
      </span>
    </div>
  );
}

// ---------- Perfil e configurações locais ----------

export interface Profile {
  token: string;
  nickname: string;
  character: string;
}

export interface Settings {
  sound: boolean;
  vibration: boolean;
  reducedMotion: boolean;
}

const PROFILE_KEY = "lila-truco:profile";
const SETTINGS_KEY = "lila-truco:settings";
const LAST_ROOM_KEY = "lila-truco:last-room";

function newToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Profile>;
      if (parsed.token && parsed.nickname) {
        return {
          token: parsed.token,
          nickname: parsed.nickname,
          // Normaliza IDs antigos da galeria para o personagem atual.
          character: characterById(parsed.character ?? "lila").id,
        };
      }
    }
  } catch {
    // perfil novo abaixo
  }
  const profile: Profile = { token: newToken(), nickname: "", character: "lila" };
  saveProfile(profile);
  return profile;
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // armazenamento indisponível: segue só nesta sessão
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>;
      return {
        sound: parsed.sound !== false,
        vibration: parsed.vibration !== false,
        reducedMotion: parsed.reducedMotion === true,
      };
    }
  } catch {
    // padrões abaixo
  }
  return { sound: true, vibration: true, reducedMotion: false };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignora
  }
}

export function loadLastRoom(): string | null {
  try {
    return localStorage.getItem(LAST_ROOM_KEY);
  } catch {
    return null;
  }
}

export function saveLastRoom(code: string | null): void {
  try {
    if (code) localStorage.setItem(LAST_ROOM_KEY, code);
    else localStorage.removeItem(LAST_ROOM_KEY);
  } catch {
    // ignora
  }
}

// ---------- Som e vibração (sintetizados, sem arquivos) ----------

let audioCtx: AudioContext | null = null;

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain = 0.08) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, audioCtx.currentTime + start);
  amp.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + start + dur);
  osc.connect(amp).connect(audioCtx.destination);
  osc.start(audioCtx.currentTime + start);
  osc.stop(audioCtx.currentTime + start + dur + 0.02);
}

export type SoundKind = "click" | "card" | "truco" | "accept" | "run" | "win" | "lose" | "deal";

export function playSound(kind: SoundKind): void {
  if (!loadSettings().sound) return;
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    switch (kind) {
      case "click": tone(660, 0, 0.07, "sine"); break;
      case "card": tone(320, 0, 0.08, "triangle", 0.1); tone(520, 0.05, 0.08, "triangle", 0.07); break;
      case "deal": tone(440, 0, 0.07, "triangle"); tone(554, 0.09, 0.07, "triangle"); tone(659, 0.18, 0.09, "triangle"); break;
      case "truco": tone(392, 0, 0.14, "sawtooth", 0.06); tone(523, 0.12, 0.14, "sawtooth", 0.06); tone(784, 0.24, 0.3, "sawtooth", 0.07); break;
      case "accept": tone(523, 0, 0.1, "sine"); tone(784, 0.1, 0.16, "sine"); break;
      case "run": tone(523, 0, 0.12, "sine"); tone(349, 0.12, 0.2, "sine"); break;
      case "win": [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.22, "triangle", 0.1)); break;
      case "lose": [392, 349, 311].forEach((f, i) => tone(f, i * 0.16, 0.24, "sine", 0.09)); break;
    }
  } catch {
    // sem áudio neste aparelho
  }
}

export function vibrate(pattern: number | number[]): void {
  if (!loadSettings().vibration) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignora
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
