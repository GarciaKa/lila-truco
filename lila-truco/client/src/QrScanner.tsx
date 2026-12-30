// LILA TRUCO — leitor de QR Code dentro do jogo.
// Câmera traseira em tela cheia com moldura de mira. Decodifica com o
// BarcodeDetector nativo onde ele existe (Android/Chrome) e com jsQR em
// JavaScript no resto — é o jsQR que faz funcionar no iPhone, onde o
// Safari não tem BarcodeDetector. A câmera para ao ler, cancelar ou sair.
// Se a câmera for negada/indisponível, oferece digitar o código ou colar
// o convite/link na hora, sem travar a pessoa.

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Flashlight, FlashlightOff, Keyboard, Link2, Loader2, X } from "lucide-react";
import { extractRoomCode } from "./qr";
import { LILA, playSound, vibrate } from "./ui";

interface DetectedBarcode {
  rawValue?: string;
}
interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
}

function getBarcodeDetector(): BarcodeDetectorLike | null {
  const ctor = (
    window as unknown as {
      BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetectorLike;
    }
  ).BarcodeDetector;
  if (!ctor) return null;
  try {
    return new ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

type Phase = "starting" | "scanning" | "error";

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "A permissão da câmera foi negada. Sem problema: você pode digitar o código da sala ou colar o convite aqui embaixo. Se quiser tentar a câmera de novo, permita o acesso nas configurações do aparelho.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Não encontrei uma câmera neste aparelho. Você pode digitar o código da sala ou colar o convite aqui embaixo.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "A câmera está ocupada por outro aplicativo agora. Feche o outro app e tente de novo — ou digite o código da sala aqui embaixo.";
  }
  return "Não consegui abrir a câmera neste aparelho. Você pode digitar o código da sala ou colar o convite aqui embaixo.";
}

export function QrScanner({
  onCode,
  onCancel,
  onManual,
}: {
  onCode: (code: string) => void;
  onCancel: () => void;
  onManual: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stoppedRef = useRef(false);
  const lastInvalidRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  const [phase, setPhase] = useState<Phase>("starting");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    stoppedRef.current = false;
    let raf = 0;
    let lastScanAt = 0;
    let detectInFlight = false;
    const canvas = document.createElement("canvas");
    const detector = getBarcodeDetector();

    const stopCamera = () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };

    const handleRawValue = (value: string) => {
      if (stoppedRef.current || !value) return;
      const code = extractRoomCode(value);
      if (code) {
        stoppedRef.current = true;
        stopCamera();
        vibrate(60);
        playSound("accept");
        onCodeRef.current(code);
        return;
      }
      const now = Date.now();
      if (lastInvalidRef.current.value !== value || now - lastInvalidRef.current.at > 4000) {
        lastInvalidRef.current = { value, at: now };
        setNotice(
          "Esse QR Code não é de uma sala do LILA TRUCO 💜 Continue apontando para o QR Code da sala…",
        );
      }
    };

    const scanFrame = (video: HTMLVideoElement) => {
      if (detector) {
        if (detectInFlight) return;
        detectInFlight = true;
        detector
          .detect(video)
          .then((found) => {
            const first = found[0];
            if (first?.rawValue) handleRawValue(first.rawValue);
          })
          .catch(() => {
            // Frame ilegível: o próximo tenta de novo.
          })
          .finally(() => {
            detectInFlight = false;
          });
        return;
      }
      const maxWidth = 720;
      const scale = Math.min(1, maxWidth / video.videoWidth);
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(image.data, image.width, image.height, {
        inversionAttempts: "attemptBoth",
      });
      if (result?.data) handleRawValue(result.data);
    };

    const tick = (timestamp: number) => {
      if (stoppedRef.current) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0 && timestamp - lastScanAt > 120) {
        lastScanAt = timestamp;
        scanFrame(video);
      }
      raf = requestAnimationFrame(tick);
    };

    const start = async () => {
      setPhase("starting");
      setNotice("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage(
          "Este aparelho ou navegador não liberou a câmera para o jogo. Você pode digitar o código da sala ou colar o convite aqui embaixo.",
        );
        setPhase("error");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (stoppedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const capabilities = track?.getCapabilities?.() as
          | { torch?: boolean }
          | undefined;
        setTorchAvailable(capabilities?.torch === true);
        setTorchOn(false);
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {
            // Alguns navegadores só liberam o play após o gesto; o stream
            // continua chegando e os frames são lidos do mesmo jeito.
          });
        }
        if (stoppedRef.current) return;
        setPhase("scanning");
        raf = requestAnimationFrame(tick);
      } catch (error) {
        if (stoppedRef.current) return;
        setErrorMessage(cameraErrorMessage(error));
        setPhase("error");
      }
    };

    void start();
    return () => {
      stoppedRef.current = true;
      cancelAnimationFrame(raf);
      stopCamera();
    };
  }, [retryCount]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
      setNotice("A lanterna não está disponível neste aparelho.");
    }
  };

  const submitPaste = (text: string) => {
    const code = extractRoomCode(text);
    if (code) {
      stoppedRef.current = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      vibrate(60);
      playSound("accept");
      onCode(code);
      return;
    }
    setPasteError(
      "Não achei um código de sala nesse texto. Cole o convite completo (com LILA-XXXX) ou digite só o código.",
    );
  };

  const pasteFromClipboard = async () => {
    setPasteError("");
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setPasteText(text);
        submitPaste(text);
        return;
      }
      setPasteError("A área de transferência está vazia. Cole o convite no campo abaixo.");
    } catch {
      setPasteError(
        "Toque no campo abaixo, segure o dedo e escolha “Colar” para colar o convite ou o link.",
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Leitor de QR Code da sala"
      className="fixed inset-0 z-50 flex flex-col text-[var(--creme)]" style={{ background: "linear-gradient(155deg,#7b3fe4 0%,#5e21c9 55%,#47139c 100%)" }}
    >
      {/* Vídeo da câmera (atrás da mira) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover"
        style={{ display: phase === "error" ? "none" : "block" }}
      />

      <div className="relative flex items-start justify-between gap-3 px-4 pb-2 pt-safe">
        <div className="pt-3">
          <h1 className="leading-none drop-shadow"><span className="font-display text-3xl text-[var(--creme)]">Ler </span><span className="font-serif-it text-3xl">qr code</span><span className="text-2xl"> 📷</span></h1>
          <p className="text-sm font-bold text-[var(--lavanda)] drop-shadow">
            {phase === "scanning"
              ? "Aponte para o QR Code da sala de espera da turma."
              : phase === "starting"
                ? "Abrindo a câmera… permita o acesso quando o aparelho perguntar."
                : "Sem câmera por aqui — mas tem outros caminhos 💜"}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancelar leitura do QR Code"
          className="mt-3 flex shrink-0 items-center gap-1 rounded-full bg-black/55 px-4 py-2.5 font-black backdrop-blur"
        >
          <X size={18} /> Cancelar
        </button>
      </div>

      {phase !== "error" ? (
        <>
          <div className="relative flex flex-1 items-center justify-center px-8">
            <div
              aria-hidden
              className="anim-pop relative aspect-square w-full max-w-[320px] rounded-[2rem]"
              style={{
                border: "3px solid var(--rosa-claro)",
                boxShadow: "0 0 0 9999px rgba(46,16,96,0.55), 0 0 32px rgba(246,168,201,0.55)",
              }}
            >
              {phase === "starting" && (
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 font-black text-[var(--rosa-claro)]">
                  <Loader2 size={36} className="animate-spin" />
                  Abrindo a câmera…
                </span>
              )}
            </div>
          </div>

          {notice && (
            <p
              role="status"
              className="anim-pop relative mx-4 rounded-2xl bg-[rgba(46,16,96,0.85)] px-4 py-3 text-center font-bold backdrop-blur"
              style={{ border: "1px solid var(--rosa)" }}
            >
              {notice}
            </p>
          )}

          <div className="relative flex flex-wrap items-center justify-center gap-2 px-4 pb-safe pt-3">
            {torchAvailable && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                aria-label={torchOn ? "Desligar lanterna" : "Ligar lanterna"}
                aria-pressed={torchOn}
                className="flex items-center gap-1.5 rounded-full bg-black/55 px-5 py-3 font-black backdrop-blur"
              >
                {torchOn ? <FlashlightOff size={19} /> : <Flashlight size={19} />}
                {torchOn ? "Apagar lanterna" : "Lanterna"}
              </button>
            )}
            <button
              type="button"
              onClick={onManual}
              className="btn-creme flex items-center gap-1.5 rounded-full px-5 py-3 font-black"
            >
              <Keyboard size={19} /> Digitar o código
            </button>
            <div className="h-3 w-full" />
          </div>
        </>
      ) : (
        <div className="relative flex-1 overflow-y-auto px-5 pb-safe">
          <div className="mx-auto flex w-full max-w-md flex-col items-center pt-2 text-center">
            <img
              src={LILA.lupa}
              alt="Lila com uma lupa, procurando o QR Code"
              className="anim-float w-40 drop-shadow-[0_16px_24px_rgba(46,16,96,0.5)]"
            />
            <p role="alert" className="mt-4 font-bold leading-relaxed text-[var(--lavanda)]">
              {errorMessage}
            </p>

            <button
              type="button"
              onClick={onManual}
              className="btn-creme anim-pulse-glow mt-5 flex w-full items-center justify-center gap-2 rounded-full px-8 py-4 text-lg font-black"
            >
              <Keyboard size={21} /> Digitar o código da sala
            </button>

            <div className="mt-5 w-full text-left">
              <label
                htmlFor="qr-paste"
                className="text-sm font-black uppercase tracking-wider text-[var(--rosa-claro)]"
              >
                Ou cole o convite / link
              </label>
              <textarea
                id="qr-paste"
                value={pasteText}
                onChange={(event) => {
                  setPasteText(event.target.value);
                  setPasteError("");
                }}
                placeholder="Cole aqui o convite com o código LILA-4821…"
                rows={3}
                className="mt-2 w-full rounded-3xl bg-[rgba(46,16,96,0.85)] px-4 py-3 font-semibold text-white outline-none placeholder:text-white/30"
                style={{ border: "2px solid var(--border)" }}
              />
              {pasteError && (
                <p role="alert" className="mt-2 rounded-2xl bg-[#5b1a2e] px-4 py-2.5 text-center text-sm font-bold text-[#ffd7e2]">
                  {pasteError}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void pasteFromClipboard()}
                  className="btn-soft flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-3 font-black"
                  style={{ border: "1px solid var(--border)" }}
                >
                  <Link2 size={18} /> Colar convite
                </button>
                <button
                  type="button"
                  onClick={() => submitPaste(pasteText)}
                  className="btn-creme flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-3 font-black"
                >
                  Entrar com esse convite
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="mt-5 rounded-full bg-white/10 px-6 py-3 font-black"
            >
              Tentar a câmera de novo
            </button>
            <div className="h-6" />
          </div>
        </div>
      )}
    </div>
  );
}
