// LILA TRUCO — código da sala em QR Code, convite e link.
// O QR da sala de espera e o leitor de QR do jogo falam a mesma língua:
// qualquer formato que o jogo gera (link com ?sala=, texto de convite com
// LILA-XXXX ou só os 4 dígitos) vira o código da sala aqui.

const CODE_RE = /LILA[-\s]?(\d{4})(?!\d)/i;
const PARAM_RE = /(?:sala|room|code|codigo)\s*=\s*(\d{4})(?!\d)/i;
const PARAM_KEYS = ["sala", "room", "code", "codigo"];

/**
 * Extrai o código LILA-XXXX de um QR lido, link colado ou texto de convite.
 * Aceita: URL com parâmetro de sala (query ou hash), texto contendo
 * LILA-XXXX, "sala=4821" solto ou só os 4 dígitos. Retorna null quando não
 * há código de sala no texto (QR de outro lugar, por exemplo).
 */
export function extractRoomCode(raw: string): string | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;

  // Link completo: procura o parâmetro de sala na query e no hash.
  try {
    const url = new URL(text);
    for (const key of PARAM_KEYS) {
      const value = url.searchParams.get(key);
      const found = value ? extractRoomCode(value) : null;
      if (found) return found;
    }
    if (url.hash.length > 1) {
      const hashParams = new URLSearchParams(url.hash.replace(/^#\/?/, ""));
      for (const key of PARAM_KEYS) {
        const value = hashParams.get(key);
        const found = value ? extractRoomCode(value) : null;
        if (found) return found;
      }
    }
  } catch {
    // Não é uma URL completa: segue para os formatos em texto.
  }

  const code = text.match(CODE_RE);
  if (code?.[1]) return `LILA-${code[1]}`;

  const param = text.match(PARAM_RE);
  if (param?.[1]) return `LILA-${param[1]}`;

  if (/^\d{4}$/.test(text)) return `LILA-${text}`;

  return null;
}

/**
 * Link direto para a sala, a partir do endereço que a pessoa está usando.
 * Só vale quando o jogo está aberto direto pelo link (página de topo, como
 * no link compartilhado com a turma): dentro da casca do Muse o endereço
 * é interno e não abre no celular de outra pessoa, então lá retorna null e
 * o QR carrega o texto do convite com o código — que o leitor do próprio
 * jogo (botão LER QR CODE) reconhece do mesmo jeito.
 */
export function buildInviteUrl(code: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    if (window.self !== window.top) return null;
    const url = new URL(window.location.href);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.search = "";
    url.hash = "";
    url.searchParams.set("sala", code);
    return url.toString();
  } catch {
    return null;
  }
}

/** Texto do convite copiável, com link direto quando ele existe. */
export function inviteText(code: string, url?: string | null): string {
  if (url) {
    return (
      `💜 Bora jogar truco? Criei uma sala no LILA TRUCO — truco online direto do celular, ` +
      `sem baixar nada. Escolha seu personagem e entre na minha sala ${code} pelo link: ${url} 🃏✦`
    );
  }
  return (
    `💜 Bora jogar truco? Criei uma sala no LILA TRUCO — truco online direto do celular, ` +
    `sem baixar nada. Abra o jogo, escolha seu personagem, toque em "Entrar em uma sala" ` +
    `e digite o código ${code} — ou leia o QR Code da minha tela. Vem pra mesa! 🃏✦`
  );
}
