import { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import shareImage from "./assets/lila-truco-compartilhar-v2.jpg";
import "./theme.css";

// As meta tags de compartilhamento já vêm no HTML servido (index.html),
// para WhatsApp/Telegram lerem a prévia sem executar JS. Aqui só
// completamos o og:image/twitter:image para a URL absoluta do asset
// emitido, resolvida contra o endereço onde o jogo foi aberto.
try {
  const absoluteShareImage = new URL(shareImage, window.location.href).href;
  for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    document.querySelector(selector)?.setAttribute("content", absoluteShareImage);
  }
} catch {
  // Sem URL absoluta, vale o caminho relativo já presente no HTML.
}

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } } });

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <div className="hatch-space-root" data-hatch-space-root><App /></div>
    </QueryClientProvider>
  </StrictMode>,
);
