# LILA TRUCO 💜 — código completo

> O seu jogo, a sua turma, a sua mesa.

Este pacote contém **todo o código-fonte e todos os assets** do LILA TRUCO na
versão mais recente (30/12/2026): redesign com a identidade do site
lila-finanças, Lila mascote em alta qualidade, os 13 personagens de pelúcia,
Robô Bolt, leitor de QR Code e a arte/texto de compartilhamento novos.

O jogo é um truco brasileiro multiplayer online, direto do celular, sem conta:
**Truco Paulista e Truco Mineiro**, modos **1x1, 2x2 e 3x3**, salas privadas
com código `LILA-XXXX`, QR Code (gerar e ler pela câmera), equipes
(Time Roxo × Time Rosa), sorteio de times, robôs para completar a mesa ou
jogar sozinha contra o Robô Bolt, reações rápidas, placar, vitória e revanche.

---

## ⚠️ Leia isto primeiro: onde o jogo roda hoje

Hoje o LILA TRUCO roda **dentro da plataforma Muse** (foi lá que ele foi
construído). Isso significa que algumas peças do código dependem da
infraestrutura da Muse e **precisam ser adaptadas** para lançar o jogo fora
dela (num domínio seu, numa hospedagem sua ou, como você cogitou, no Supabase).

Nada foi omitido: o código está aqui exatamente como roda hoje. A seção
[“Para lançar fora da Muse”](#para-lançar-fora-da-muse) explica, peça por
peça, o que trocar — é um trabalho de adaptação de infraestrutura, **não** de
reescrever o jogo. Os motores de regras (`server/src/engine.ts`), o cérebro do
robô (`server/src/bot.ts`) e praticamente toda a interface (`client/src/`)
são código comum (TypeScript/React) e vão junto sem mudança.

O que **não** está neste pacote, de propósito:

- `node_modules/` (dependências instaladas — são baixadas de novo);
- pastas de build/cache (`client/dist/`, `server/dist/`, `.space-build*/`);
- o banco de dados com salas/jogadores reais (`app.db`) — nenhum dado de
  jogador vai junto; o banco novo nasce vazio a partir das migrações;
- qualquer credencial, token ou chave (não há nenhuma no código).

---

## Estrutura de pastas

```
lila-truco/
├── README.md                  ← este arquivo
├── package.json               ← dependências (versões públicas; ver nota abaixo)
├── .env.example               ← variáveis de ambiente para o lançamento fora
├── .gitignore
├── space.json                 ← metadados do jogo dentro da Muse (nome, descrição)
├── icon.webp                  ← ícone do jogo
├── bunfig.toml                ← configuração do Bun (gerenciador usado)
├── tsconfig.base.json         ← TypeScript (configuração comum)
│
├── client/                    ← A INTERFACE (o que a pessoa vê no celular)
│   ├── index.html             ← página base + meta tags de compartilhamento (WhatsApp etc.)
│   ├── build.mjs              ← script de build do cliente (usa o SDK da Muse — ver adaptação)
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx           ← ponto de entrada do React
│       ├── App.tsx            ← tela inicial, criar/entrar em sala, personagem, como jogar, ajustes
│       ├── Mesa.tsx           ← sala de espera + mesa de jogo (cartas, truco, placar, reações)
│       ├── QrScanner.tsx      ← leitor de QR Code pela câmera
│       ├── qr.ts              ← gerar/interpretar QR e código da sala
│       ├── ui.tsx             ← peças visuais: Lila, personagens, cartas, perfil local, sons
│       ├── api.ts             ← cliente tipado que chama as ações do servidor
│       ├── theme.css          ← identidade visual (gradiente roxo, creme, rosa pastel, animações)
│       ├── globals.d.ts       ← tipos para importar imagens/fontes
│       └── assets/            ← TODAS as imagens e fontes usadas no jogo
│           ├── lila-*.webp            ← Lila mascote e expressões (feliz, acenando, comemorando,
│           │                            triste, pensativa, surpresa, confiante, andando, com lupa)
│           ├── char-*.webp            ← os 12 outros personagens (Nina raposa, Zé Viola sapo,
│           │                            Olívia coruja, Robô Bolt, Teco gato, Capi capivara,
│           │                            Faísca dragão, Jaci onça, Otto pinguim, Teca tartaruga,
│           │                            Beto macaco, Violeta arara) — com a Lila, são 13
│           ├── lila-truco-compartilhar-v2.jpg  ← arte de compartilhamento 1200×630 (WhatsApp)
│           └── fonts/                 ← lila-display.woff2 (títulos) e lila-serif.woff2 (itálica)
│
├── server/                    ← O SERVIDOR (regras e estado oficial da partida)
│   ├── tsconfig.json
│   └── src/
│       ├── engine.ts          ← motores Paulista + Mineiro (regras puras, sem interface)
│       ├── bot.ts             ← cérebro dos robôs (decide só com a própria mão)
│       ├── actions.ts         ← ações do servidor: salas, entrar, jogar, truco, revanche…
│       └── schema.ts          ← tabelas do banco (rooms e players)
│
├── drizzle/                   ← migrações do banco de dados (SQL, em ordem)
│   ├── 0001_initial.sql
│   ├── 0002_lila_truco_rooms_and_players.sql
│   ├── 0003_add_is_bot_to_players.sql
│   └── meta/_journal.json
│
├── referencia/                ← material de referência (não entra no build)
│   ├── PLANO-ETAPA-1.md       ← plano original da Etapa 1
│   ├── DATA-PLAN.md           ← registro de decisões/fontes da construção na Muse
│   ├── AGENTS.md              ← instruções internas do projeto na Muse
│   ├── assets-fonte/          ← imagens-fonte em alta resolução
│   │   ├── lila-original-spritesheet.png     ← spritesheet original da Lila (a que você enviou)
│   │   ├── lila-mascote-avatar-alpha.webp    ← Lila mascote com transparência (alta qualidade)
│   │   ├── lila-mascote-avatar.webp          ← Lila mascote (versão do avatar)
│   │   ├── lila-avatar-reference.png         ← referência do avatar
│   │   ├── lila-folha-de-expressoes.webp      ← folha antiga (ursinha, visual anterior)
│   │   └── sheets/                           ← folhas de personagens/expressões geradas
│   └── muse-original/         ← arquivos exatamente como estavam na Muse
│       ├── package.json.original-muse
│       └── bun.lock.original-muse            ← lockfile original (caminhos internos da Muse)
│
└── MANIFESTO.txt              ← lista de todos os arquivos do pacote com tamanho e SHA-256
```

Não há arquivos de som: os sons do jogo são gerados por código (Web Audio, em
`client/src/ui.tsx`), e a vibração usa a API do aparelho. Também **não há
testes automatizados em arquivo** neste pacote — os testes feitos durante a
construção foram sessões simuladas no servidor e no navegador (ver
`referencia/DATA-PLAN.md`); a seção de lançamento sugere o que testar.

---

## Tecnologias

| Peça | Tecnologia | Versão usada |
|---|---|---|
| Interface | React + TypeScript | React 19.2.5 |
| Estado/dados no cliente | TanStack Query (`@tanstack/react-query`) | 5.100.10 |
| Estilo | Tailwind CSS v4 (+ `tailwindcss-safe-area`) | 4.1.13 |
| Ícones | `lucide-react` | 0.469.0 |
| Gerar QR Code | `qrcode` | 1.5.4 |
| Ler QR Code | `jsqr` | 1.4.0 |
| Validação no servidor | Zod | 4.4.3 |
| Banco de dados | SQLite via Drizzle ORM (`drizzle-orm`) | 0.45.2 |
| Runtime/build | Bun | 1.3.10 |
| Plataforma atual | `@hatch/space-sdk` (SDK interno da Muse) | — (ver adaptação) |

> **Sobre o `package.json` da raiz:** ele é a versão “limpa”, com as versões
> públicas das dependências acima, para você conseguir instalar fora da Muse.
> O `package.json` original (com caminhos internos `file:/home/hatch/...` da
> Muse) está guardado em `referencia/muse-original/`, junto do `bun.lock`
> original. A dependência `@hatch/space-sdk` **não existe no npm público** —
> ela é a peça a substituir (próxima seção). A dependência `recharts` constava
> no projeto original mas não é usada por nenhum arquivo do jogo, por isso
> ficou fora do `package.json` limpo.

---

## Como o jogo funciona por dentro

### Princípio central: o servidor manda

A lógica é **autoritativa no servidor**: só o servidor embaralha e distribui
as cartas, valida de quem é a vez, aceita/recusa truco e decide rodadas,
mãos e vitória. O celular de cada pessoa recebe apenas o estado filtrado para
ela — **a própria mão, nunca a dos adversários** (a única exceção é a mão de
onze/dez, em que as regras permitem à equipe ver as cartas uma da outra).
Assim ninguém consegue trapacear olhando o código da página.

### Identidade sem conta

Não há cadastro nem senha. Ao abrir o jogo, o aparelho gera um **token
secreto** guardado no navegador (`localStorage`, ver `client/src/ui.tsx`),
junto do apelido e do personagem escolhidos. É esse token que identifica a
pessoa na sala — por isso fechar e reabrir o jogo **reconecta ao mesmo
assento, com as mesmas cartas e o mesmo placar**.

### Sincronização

A mesa se atualiza por **polling**: o cliente busca o estado da sala a cada
1,5 segundo (`refetchInterval` em `client/src/Mesa.tsx`) e também logo após
cada ação. É simples e funciona bem para truco; fora da Muse, dá para manter
o polling ou trocar por WebSocket/Realtime depois, sem mexer nas regras.

### Concorrência

Cada sala tem uma coluna `version`. Toda jogada salva o novo estado somente
se a versão ainda for a esperada (controle otimista); se outra pessoa agiu no
mesmo instante, o servidor recusa e o cliente mostra o estado atual. Isso
impede jogada duplicada quando dois aparelhos agem ao mesmo tempo — inclusive
quando dois aparelhos tentam fazer o robô jogar (`botStep`).

### Banco de dados (2 tabelas)

Definidas em `server/src/schema.ts`, criadas pelas migrações em `drizzle/`:

- **`rooms`** — uma linha por sala: código (`LILA-XXXX`), modo
  (paulista/mineiro), tamanho do time (1/2/3), meta de pontos (12 ou 15),
  status (`lobby`/`playing`/`finished`), anfitrião, `version` (concorrência)
  e `state_json` — o estado completo da partida em JSON (inclui as mãos
  privadas; por isso ele **nunca** é devolvido inteiro ao cliente).
- **`players`** — uma linha por assento: sala, token do aparelho, apelido,
  personagem, time (0 = Roxo, 1 = Rosa), assento, pronto, se é robô
  (`is_bot`) e último sinal de vida (`last_seen_at`, para mostrar quem está
  online).

### Ações do servidor (`server/src/actions.ts`)

São os “botões” que o cliente pode chamar. Todas validam entrada com Zod e
devolvem erros em português prontos para mostrar na tela:

| Ação | O que faz |
|---|---|
| `createRoom` | Cria sala (modo, 1x1/2x2/3x3, meta 12/15) e entra como anfitriã |
| `createBotMatch` | Cria partida 1x1 contra o Robô Bolt e já começa |
| `previewRoom` | Resumo público da sala antes de entrar (modo, vagas, status) |
| `joinRoom` | Entra pelo código — ou reconecta ao mesmo assento |
| `getRoom` | Estado atual filtrado para quem pediu (só a própria mão) |
| `updateProfile` | Troca apelido/personagem na sala de espera |
| `chooseTeam` | Escolhe Time Roxo ou Time Rosa (respeitando as vagas) |
| `sortTeams` | Sorteia os times (só anfitriã) |
| `setReady` | Marca pronto; cheia + equilibrada + todos prontos = começa |
| `addBot` / `removeBot` | Adiciona/remove robôs nas vagas (só anfitriã) |
| `botStep` | Executa a próxima jogada de um robô, quando é a vez dele |
| `playCard` | Joga uma carta (valida vez e posse) |
| `callRaise` | Pede truco/seis/nove/doze (dez no Mineiro) |
| `respondRaise` | Aceita, corre ou aumenta um pedido |
| `mao11Decision` | Decide a mão de onze/dez: jogar ou correr |
| `advance` | Avança contagem inicial, fim de rodada e fim de mão |
| `sendReaction` | Reação rápida (emoji/frase pronta) para a mesa |
| `leaveRoom` | Sai da sala; durante a partida, sair = desistir |
| `rematch` | Revanche com os mesmos jogadores e times |

### Motores de regras (`server/src/engine.ts`)

Lógica pura (não conhece banco nem interface) — é a parte mais valiosa para
reaproveitar. Resumo das regras implementadas:

- **Baralho de 40 cartas** (4–7, Q, J, K, A, 2, 3), 3 cartas por pessoa.
- **Força comum:** 3 > 2 > A > K > J > Q > 7 > 6 > 5 > 4.
- **Paulista:** a **vira** define a manilha (a carta seguinte à vira; 3 vira
  4). Ordem das manilhas por naipe: Paus > Copas > Espadas > Ouros.
  Valores da mão: **1 → truco 3 → seis 6 → nove 9 → doze 12**.
  Mão de onze: com 11 pontos, a equipe decide jogar valendo 3 ou correr
  (adversário faz 1).
- **Mineiro:** manilhas fixas **4♣ > 7♥ > A♠ > 7♦**, sem vira.
  Valores da mão: **2 → truco 4 → seis 6 → dez 10 → doze 12**.
  Mão de dez: com 10 pontos, decide jogar valendo 4 ou correr (adversário
  faz 2).
- Rodadas com empate (“cangou”) resolvidas pelas regras tradicionais de
  desempate da mão; partida até **12 ou 15 pontos** (escolhido ao criar a
  sala); desistência entrega a vitória ao outro time.

### Robôs (`server/src/bot.ts`)

O robô decide **somente com a própria mão e o estado público** (cartas já
jogadas, placar, vira, valor da mão) — ele nunca lê a mão de ninguém. Ele
joga carta, pede truco, responde (aceita/corre/aumenta) e decide a mão de
onze/dez, com um toque de blefe. Os robôs são sempre identificados como robôs
(“Robô Bolt”, “Robô Nina”, …) e usam os personagens da galeria.

### Interface (`client/src/`)

- **`App.tsx`** — tela inicial na identidade do site (gradiente roxo vibrante,
  creme, rosa pastel, logo “lila.” serifado itálico, botões pílula creme com
  ✦), criar sala, entrar por código, ler QR Code, jogar contra o robô,
  galeria de personagens, como jogar e ajustes (som/vibração/movimento).
- **`Mesa.tsx`** — sala de espera (código, QR Code, times, pronto, robôs) e a
  mesa: cartas na mão, vira/manilha destacadas, botão de truco, respostas,
  placar, reações, tela de vitória/derrota e revanche.
- **`QrScanner.tsx`** — câmera + decodificador `jsqr` embutido (pensado para
  iPhone, onde nem sempre há leitor nativo disponível na página); se a câmera
  falhar, dá para digitar o código ou colar o convite.
- **`ui.tsx`** — Lila e turma, verso das cartas (✦/florzinha), perfil local,
  sons gerados por código e vibração.
- **`theme.css`** — cores, fontes, botões e animações suaves (com respeito a
  “reduzir movimento” do aparelho).
- **`client/index.html`** — título e meta tags Open Graph/Twitter da prévia
  de compartilhamento (“LILA TRUCO 💜 Bora jogar truco?” + arte 1200×630).
  Ao lançar num domínio seu, troque o `og:image` para a **URL absoluta** da
  arte no seu domínio, senão o WhatsApp pode não mostrar a imagem.

---

## Como rodar localmente (hoje)

Dentro da Muse, o jogo já roda — é a versão do link público. Fora dela, o
código **não sobe com um comando só** até a adaptação da próxima seção ser
feita, porque o servidor e o build usam o SDK interno da Muse. O caminho
honesto é:

1. Instalar o [Bun](https://bun.sh) (ou Node 20+ adaptando os scripts).
2. `bun install` — baixa as dependências públicas do `package.json` limpo.
   (Vai faltar o `@hatch/space-sdk`: é justamente a peça a substituir.)
3. Fazer a adaptação abaixo (servidor HTTP + cliente + build).
4. Rodar o servidor e o cliente em modo desenvolvimento e testar com dois
   aparelhos/navegadores na mesma rede.

Para conferir tipos do código como ele está (dentro da Muse):
`bun run typecheck`. O build original é `bun run build`
(`build:server` + `build:client`), mas ele depende do SDK da Muse.

---

## Para lançar fora da Muse

A boa notícia: **as regras, os robôs, as telas e as imagens vão inteiros**.
O que precisa ser construído é a “casca” que a Muse hoje fornece de graça.
São cinco peças:

### 1. Servidor HTTP (substituir `@hatch/space-sdk` no servidor)

Hoje `server/src/actions.ts` usa `defineAction`, `z`, `Ctx` e
`ctx.invalidateQueries()` do SDK, e a Muse expõe as ações num endpoint e
fornece `ctx.db` (SQLite) pronto. Fora:

- Criar um servidor pequeno (Bun, ou Node com Hono/Fastify/Express) com um
  endpoint, por exemplo `POST /api/actions` recebendo `{ action, args }` e
  respondendo JSON — é o formato que `client/src/api.ts` já espera.
- Trocar `defineAction({...})` por um registro simples de funções com os
  mesmos esquemas Zod (o Zod é público; importe de `zod` em vez do SDK).
- Implementar o `ctx` mínimo que as ações usam: `ctx.db` (Drizzle conectado
  ao seu banco) e `ctx.invalidateQueries()` (pode virar uma função vazia —
  o cliente já faz polling a cada 1,5 s).
- Manter os erros em português e o controle de concorrência por `version`.

### 2. Banco de dados

- **Opção simples:** SQLite num servidor seu (arquivo único), aplicando as
  migrações de `drizzle/` na ordem. Funciona para começar.
- **Opção que você cogitou (Supabase/Postgres):** as tabelas são só duas e o
  estado da partida é JSON, então a migração é direta: `rooms` e `players`
  viram tabelas Postgres (o `state_json` pode ser `jsonb`). Atenção: se usar
  Supabase, **nunca** exponha `state_json` nem a coluna `token` ao cliente
  (Row Level Security fechada; quem acessa é só o seu servidor, com a chave
  de serviço guardada em variável de ambiente). As cartas privadas dependem
  disso.
- Variáveis de ambiente: ver `.env.example` (`DATABASE_URL`, `PORT`,
  `APP_ORIGIN`…). Nunca coloque segredo no código nem no cliente.

### 3. Cliente (substituir o SDK no navegador)

Poucos pontos, todos localizados:

- `client/src/api.ts` — `createActionClient` vira um `fetch` seu para
  `POST /api/actions`, mantendo os tipos importados de `server/src/actions.ts`
  (ou movendo os tipos para um arquivo compartilhado).
- `client/src/main.tsx` — `spaceQueryClient` vira um `QueryClient` comum do
  TanStack Query; a `div` raiz pode ser uma `div` normal com `id="root"`.
- `client/src/App.tsx` — `SafeAreaTopScrim`, `setFailureNoticeText` e
  `useSpaceViewer` são da Muse: o scrim pode ser substituído por CSS de
  safe-area (`env(safe-area-inset-top)`), o aviso de erro por um componente
  seu, e o viewer simplesmente some (o jogo já usa token próprio).
  `actionFields` (macro do SDK) só preenche limites dos inputs — dá para
  trocar pelos atributos escritos à mão (`maxLength` etc.).
- `client/index.html` — ajustar `og:image` para URL absoluta do seu domínio
  e colocar um favicon de verdade (hoje é vazio de propósito, por causa das
  rotas da Muse).

### 4. Build e hospedagem

- `client/build.mjs` usa `buildClient()` do SDK. Fora, use **Vite** (o mais
  comum para React) ou o bundler do Bun, com o plugin do Tailwind v4. As
  imagens/fontes importadas em `client/src/assets/` são tratadas como assets
  normalmente.
- Hospedar: o cliente é um site estático (qualquer CDN/hospedagem), mas o
  **servidor precisa ficar ligado** (ele guarda o estado das salas). Opções
  típicas: um servidor pequeno (VPS), Fly.io, Railway, Render etc. — ou
  funções serverless + banco, cuidando para o estado não ficar só em memória.
- **HTTPS é obrigatório**: a câmera do leitor de QR Code só abre em página
  segura (HTTPS ou `localhost`), e o link de convite/QR precisa apontar para
  o seu domínio.

### 5. Antes de abrir para o público

- Testar em aparelhos reais (Android e iPhone): criar sala, entrar por
  código, ler QR com a câmera, partida completa até 12/15, truco até doze,
  mão de onze/dez, reconexão fechando e reabrindo, revanche.
- Limpeza de salas antigas (hoje salas terminadas ficam no banco; criar uma
  rotina para apagar salas velhas).
- Limite de requisições no endpoint (o polling é de 1,5 s por pessoa na
  mesa — tranquilo, mas proteja contra abuso).
- Página de privacidade/termos se for divulgar amplamente; o jogo não pede
  conta nem dados pessoais além de apelido e personagem.
- Lembrar das decisões do projeto: sem chat aberto por enquanto, moedas só
  virtuais sem apostas/dinheiro real, e personalização apenas estética (sem
  vantagem competitiva) — ver `referencia/PLANO-ETAPA-1.md`.

### O que ainda não existe (Etapa 2, planejada)

Amigos, ranking, moedas, missões e recompensas ainda **não** estão neste
código — o pacote é a Etapa 1 completa e jogável, que é a versão no ar hoje.

---

## Resumo rápido para quem for programar

- Regras: `server/src/engine.ts` (puro, testável isolado).
- Robôs: `server/src/bot.ts` (puro, só lê a própria mão).
- API: `server/src/actions.ts` (18 ações, Zod, erros em pt-BR).
- Banco: `server/src/schema.ts` + `drizzle/*.sql` (2 tabelas).
- Telas: `client/src/App.tsx` (início) e `client/src/Mesa.tsx` (espera+mesa).
- Visual: `client/src/theme.css` + `client/src/ui.tsx` + `client/src/assets/`.
- Dependência da Muse a substituir: `@hatch/space-sdk`
  (servidor, cliente e build — detalhes acima).

Feito com carinho para a Karine. 💜 Bora jogar *truco?* ✦
