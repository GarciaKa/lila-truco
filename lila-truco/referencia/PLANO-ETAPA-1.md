# LILA TRUCO — Plano da Etapa 1 (jogo jogável)

Decisão de Karine (2026-12-30): ela não tem conta no Supabase, então a
Etapa 1 começa aqui na Muse (estado e salas no servidor do próprio jogo,
todos jogando pelo mesmo link compartilhado). A arquitetura abaixo já
nasce preparada para migrar para Supabase depois, sem mudar as regras.
Mascote aprovada: `assets/lila-folha-de-expressoes.webp`.

## Objetivo da etapa
Uma partida real entre celulares diferentes, do início ao fim:
perfil de convidado → criar sala (código/link/QR) → entrar por código/link →
equipes (manual ou sorteio) → todos prontos → Paulista ou Mineiro →
1x1, 2x2 ou 3x3 → cartas privadas → truco/seis/nove/doze → placar →
vitória → revanche. Reconexão preservando lugar, cartas e placar.

Fora desta etapa (Etapa 2): amigos, ranking completo, moedas, missões,
conquistas, recompensas diárias e coleção desbloqueável. Nenhum botão
decorativo para essas áreas na Etapa 1.

## Arquitetura
- **Frontend:** página do jogo (mobile-first, PWA-ready) falando com o
  Supabase pela chave publicável. A mesma base Supabase serve todos os
  jogadores, independente de onde a página estiver hospedada.
- **Auth:** Supabase Auth com login anônimo para convidados (identificador
  estável para reconexão) e opção de vincular e-mail depois.
- **Banco:** Postgres com RLS em todas as tabelas.
- **Lógica do jogo no servidor:** funções RPC (security definer) atômicas,
  com lock da linha da partida e coluna de versão para concorrência.
  O navegador nunca distribui cartas, decide vencedor nem altera placar.
- **Cartas privadas:** tabela separada de mãos; RLS permite ler apenas a
  própria mão. O estado público da partida nunca contém cartas alheias.
- **Tempo real:** Supabase Realtime (postgres changes no estado público e
  nos jogadores da sala; broadcast para reações/frases rápidas; presence
  para online/desconectado).
- **Motores separados:** Paulista (vira + manilhas variáveis) e Mineiro
  (manilhas fixas) como módulos/funções independentes, com testes.

## Tabelas da Etapa 1
- `profiles` (id = auth user, apelido, personagem, avatar)
- `game_rooms` (código único, modalidade, tamanho, alvo de pontos,
  senha opcional com hash, status, criador)
- `room_players` (sala, jogador, equipe, assento, pronto, presença)
- `matches` (sala, status, placar por equipe, vencedor, início/fim)
- `game_states` (estado público: turno, rodada, cartas jogadas, vira,
  aposta atual, quem pode aumentar, versão)
- `player_hands` (mão privada por jogador — RLS só do dono)
- `plays` (registro de jogadas e pedidos de truco, para auditoria)
- `reactions` pode ser só broadcast, sem tabela.

## RPCs principais (validação no servidor)
- `create_room`, `join_room` (código + senha), `leave_room`
- `set_team`, `shuffle_teams`, `set_ready`, `start_match`
- `play_card`, `call_truco`, `respond_truco` (aceitar/correr/aumentar)
- `next_hand` (distribuição no servidor), `rematch`
- `get_my_state` (estado público + minha mão)

## Regras a testar antes de liberar
Hierarquia e manilhas dos dois motores, empates de rodada/mão,
distribuição sem repetição, turnos, quem pode pedir/aumentar truco,
recusa pagando o valor anterior, placar até 12/15, sala cheia,
entrada duplicada, jogada fora da vez, desconexão e reconexão,
e sincronização entre duas sessões/dispositivos.

## O que depende de Karine
1. Autorizar a conexão segura com a conta Supabase dela (OAuth oficial).
2. Confirmar organização, região (preferência: São Paulo, se disponível
   no plano) e custo antes de criar o projeto — nada pago sem confirmação.
