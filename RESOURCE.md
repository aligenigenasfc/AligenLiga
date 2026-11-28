# AligenLiga — Resource Guide

## O que é

Aplicativo web PWA para gerenciar o torneio semanal de futebol amador do **Aligenígenas F.C**. Rodando 100% no browser, com banco de dados em tempo real via Firebase.

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | HTML + CSS + Vanilla JS (sem framework, sem bundler) |
| Banco de dados | Firebase Firestore (real-time) |
| Autenticação | Firebase Auth (email/senha + Google) |
| Hospedagem | Firebase Hosting |
| Offline | Service Worker (PWA) |
| SDK Firebase | v10.14.0 via CDN |

---

## Estrutura de arquivos

```
AligenLiga/
├── index.html               # Shell do SPA — views embutidas
├── app.js                   # Lógica principal (~3.900 linhas, ~140 funções)
├── styles.css               # Tema dark (navy #0f1923, verde #00e676)
├── firebase-config.js       # Inicialização do Firebase
├── firestore.rules          # Regras de segurança (RBAC)
├── sw.js                    # Service Worker (cache-first shell, network-first API)
├── manifest.json            # Manifesto PWA (pt-BR, standalone)
├── firebase.json            # Config de hosting + rewrite SPA
├── .firebaserc              # Projeto Firebase: aligenigenasfc-aligen-liga
├── icons/                   # Ícones PWA (192px, 512px, SVG)
├── teams/                   # Imagens dos mascotes dos times
└── times-adm/               # Módulo admin — aba "Montagem de Times"
    ├── index.js             # Render + modal UI (renderTeamBuilderStats, showAffinityDetail)
    ├── times-adm.service.js # Consultas (getPureGoalkeeperIds, getTeamCompositionStats, getPlayerTeamAffinityStats)
    └── times-adm.css        # CSS exclusivo da aba
```

### Ordem de carregamento dos scripts

```html
firebase-config.js
app.js
times-adm/times-adm.service.js   <!-- depende de getFinishedHistory, resolvePlayerName (app.js) -->
times-adm/index.js               <!-- depende do service acima + showModal, esc (app.js) -->
```

---

## Arquitetura do app

### Views (navegação inferior)
1. **Stats** — estatísticas do torneio atual e ranking geral
2. **Tournament** — gestão do torneio (rodadas, partidas)
3. **Matches** — marcação de gols ao vivo + timer
4. **Standings** — tabela de classificação + artilheiros
5. **Players** — cadastro de jogadores
6. **Admin** — gestão de usuários e permissões

### Stats — sub-abas
| Sub-aba | Acesso | Conteúdo |
|---------|--------|---------|
| 🏆 Torneio Atual | Todos | Stats do torneio em andamento |
| 📈 Geral | Todos | Ranking all-time acumulado |
| 🧩 Times | Somente admin | Montagem de times (ver seção abaixo) |

> Se não houver torneio em andamento, a aba **Geral** abre por padrão.

### Controle de acesso (RBAC)
| Papel | Permissões |
|-------|-----------|
| Admin | Tudo, incluindo aba Times |
| Captain | Marcação de gols, gestão de partidas |
| User | Somente leitura |

### Firestore — coleções

| Coleção | Conteúdo |
|---------|---------|
| `users` | Perfis + roles dos usuários |
| `appData` | Torneio atual + jogadores |
| `history` | Torneios finalizados (histórico) |

#### Diagrama detalhado

```
Firestore
│
├── appData/                          (collection)
│   ├── state                         (document)
│   │   ├── players: Player[]
│   │   │   ├── id: string
│   │   │   ├── name: string
│   │   │   └── isGoalkeeper: boolean
│   │   └── updatedAt: timestamp
│   │
│   ├── seasons                       (document)
│   │   └── list: Season[]            ({ id, year, type: "pre"|"regular", startedAt, endedAt|null })
│   │
│   └── tournament                    (document)
│       ├── updatedAt: timestamp
│       └── data: map
│           ├── id: string
│           ├── seasonId: string      (temporada ativa na criação; "friendly" = amistoso; ausente = legacy-2026)
│           ├── originalSeasonId?: string (preenchido quando o admin tira o torneio da temporada)
│           ├── twoTeams?: boolean    (torneio de 2 times: jogo único, máx. 7 jogadores/time)
│           ├── status: string        ("pending" | "in_progress" | "finished")
│           ├── createdAt: string
│           ├── scheduleGenerated: boolean
│           ├── matchDurationMinutes: number
│           ├── match1Selection: map
│           │   ├── home: teamId
│           │   └── away: teamId
│           ├── stayTeam: teamId
│           ├── leavingTeam: teamId
│           ├── restingTeam: teamId
│           ├── teams: Team[]
│           │   ├── id: string
│           │   ├── name: string
│           │   ├── color: string
│           │   ├── imgLeft: string
│           │   ├── imgRight: string
│           │   ├── players: playerId[]
│           │   └── designatedGoalkeeperId: string | null
│           └── matches: Match[]
│               ├── round: number
│               ├── status: string    ("pending" | "in_progress" | "finished")
│               ├── homeTeamId: string
│               ├── awayTeamId: string
│               ├── homeScore: number
│               ├── awayScore: number
│               ├── homeGoalkeeper: playerId | null
│               ├── awayGoalkeeper: playerId | null
│               ├── timerDuration: number
│               ├── timerRemaining: number
│               ├── timerRunning: boolean
│               ├── timerStartedAt: number | null
│               ├── timerBaseRemaining: number | null
│               └── goals: Goal[]
│                   ├── playerId: string
│                   ├── teamId: string
│                   ├── sourceTeamId: string
│                   └── isOwnGoal: boolean
│
├── history/                          (collection)
│   └── {tournamentId}                (document — cópia do torneio encerrado)
│       ├── id: string
│       ├── status: "finished"
│       ├── createdAt: string
│       ├── finishedAt: string
│       ├── scheduleGenerated: boolean
│       ├── matchDurationMinutes: number
│       ├── match1Selection: map
│       ├── stayTeam: teamId
│       ├── leavingTeam: teamId
│       ├── restingTeam: teamId
│       ├── teams: Team[]             (mesma estrutura de appData/tournament)
│       ├── matches: Match[]          (mesma estrutura de appData/tournament)
│       ├── champion: map
│       │   ├── teamId: string
│       │   ├── teamName: string
│       │   ├── teamColor: string
│       │   ├── playerIds: string[]
│       │   ├── pts: number
│       │   ├── won: number
│       │   ├── drawn: number
│       │   ├── lost: number
│       │   ├── gf: number
│       │   ├── ga: number
│       │   └── gd: number
│       └── playerSnapshot: map       (nome de todos os jogadores no momento)
│           └── {playerId}: string
│
└── users/                            (collection)
    └── {uid}                         (document)
        ├── role: string              ("admin" | "user")
        ├── email: string
        └── createdAt: timestamp
```

> **Fluxo de encerramento**: ao finalizar um torneio, `appData/tournament` é copiado para `history/{id}` com os campos `champion` e `playerSnapshot` adicionados. Jogadores vivem apenas em `appData/state`, sem coleção própria.

---

## Times padrão

| Time | Cor | Hex |
|------|-----|-----|
| Verde | Verde | `#4CAF50` |
| Amarelo | Amarelo | `#FFC107` |
| Azul SSW | Azul escuro | `#1565C0` |
| Azul Claro | Azul claro | `#81D4FA` |

---

## Funcionalidades principais

### Torneio
- Múltiplas rodadas (padrão: 9 rodadas)
- Duração de partida configurável (3–60 min) — **default: 12 minutos**
- Marcação de gols: gol normal, gol contra, jogador substituto
- Timer de partida com apito sonoro (oscillator Web Audio)
- Tabela de classificação com confronto direto
- Tela de campeão com confetti animado
- Deduplicação de histórico ao encerrar torneio
- Sincronização multi-aba via Firestore listeners
- Fallback offline com localStorage
- **Goleiros obrigatórios** para encerrar qualquer partida — modal bloqueante ao tentar finalizar sem goleiros definidos
- **Alerta de inversão de goleiros**: exibido no modal de goleiros a partir da rodada 5 quando há exatamente 2 goleiros cadastrados

### Estatísticas — Torneio Atual e Geral
- Mais títulos, mais jogos, artilheiros
- **🛡️ Melhores Defensores**: jogadores com menor média de gols sofridos por partida
  - Goleiros excluídos pela atribuição por partida (não pelo perfil)
  - Filtro na visão Geral: ≥ 5 torneios
  - Coluna **`-GS T`**: melhor torneio do jogador em gols sofridos — clicável, abre detalhes
- **🏅 Maiores Sequências de Vitórias**: ranking all-time consolidado com colunas `Sq. Atual` e `Melhor`
  - `Sq. Atual`: sequência ativa no momento
  - `Melhor`: recorde histórico, clicável — abre modal com histórico da sequência
  - Lista separada de sequência ativa removida (consolidada nesta tabela)
- **🥇 Vitórias por Time**: barras animadas com total de vitórias e % por time (agrupado por nome)
- **🏅 Records de Torneio**: 3 cards acima do Histórico — maior ataque, melhor defesa e maior pontuação em um único torneio; cada card lista os jogadores do time no torneio
- **Artilharia Geral**: coluna **`+GF T`** — melhor torneio do jogador em gols marcados; clicável, abre detalhes

### Detecção de goleiro
- **Por partida**: `match.homeGoalkeeper` / `match.awayGoalkeeper`
- **Goleiro puro**: jogador que nunca atuou como jogador de linha em nenhum torneio (usado para exclusões de listas)

---

## Módulo times-adm _(somente admin)_

Código isolado em `times-adm/`. Carregado após `app.js` e depende de funções globais dele.

### Consultas (`times-adm.service.js`)
| Função | O que faz |
|--------|----------|
| `getPureGoalkeeperIds()` | Retorna `Set` de IDs de goleiros puros |
| `getTeamCompositionStats()` | Ranking de duplas que mais jogaram juntas (filtro ≥ 25% dos torneios) |
| `getPlayerTeamAffinityStats()` | Agrupa jogadores pelo time em que mais atuaram (filtro ≥ 25%) |

### UI (`times-adm/index.js`)
| Função | O que faz |
|--------|----------|
| `renderTeamBuilderStats()` | Renderiza a aba inteira (duplas + afinidade por time) |
| `showAffinityDetail(playerId)` | Abre modal com histórico completo do jogador por time |

### Regras de negócio
- Duplas ou jogadores com menos de 25% do total de torneios são excluídos
- Goleiros puros nunca aparecem nas listas
- Toda linha de jogador na lista de afinidade é clicável

---

## Comandos úteis

```bash
# Deploy para Firebase Hosting
firebase deploy

# Apenas regras do Firestore
firebase deploy --only firestore:rules

# Emulador local
firebase emulators:start
```

---

## Configuração Firebase

Projeto: `aligenigenasfc-aligen-liga`
Arquivo de config: [firebase-config.js](firebase-config.js)
Regras de segurança: [firestore.rules](firestore.rules)
