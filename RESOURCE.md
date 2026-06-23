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
- Duração de partida configurável (3–60 min)
- Marcação de gols: gol normal, gol contra, jogador substituto
- Timer de partida com apito sonoro (oscillator Web Audio)
- Tabela de classificação com confronto direto
- Tela de campeão com confetti animado
- Deduplicação de histórico ao encerrar torneio
- Sincronização multi-aba via Firestore listeners
- Fallback offline com localStorage

### Estatísticas — Torneio Atual e Geral
- Mais títulos, mais jogos, artilheiros
- **🛡️ Melhores Defensores**: jogadores com menor média de gols sofridos por partida
  - Goleiros excluídos pela atribuição por partida (não pelo perfil)
  - Filtro na visão Geral: ≥ 5 torneios
- **🔥 Sequência de Vitórias**: jogadores em sequência ativa de vitórias (≥ 2)
  - Sequência preservada se não participar; resetada somente se participar e perder
  - Badge "+" para sequências > 3 fogos
  - Goleiros excluídos
- **🏅 Maiores Sequências**: ranking all-time de melhor sequência por jogador (≥ 5 torneios)
  - Clicar abre modal com histórico da sequência
- **🥇 Vitórias por Time**: barras animadas com total de vitórias e % por time (agrupado por nome)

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
