# AligenLiga — Resource Guide

## O que é

Aplicativo web PWA para gerenciar o torneio semanal de futebol amador do **Aligenígenas F.C**. Rodando 100% no browser, com banco de dados em tempo real via Firebase.

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | HTML + CSS + Vanilla JS (sem framework) |
| Banco de dados | Firebase Firestore (real-time) |
| Autenticação | Firebase Auth (email/senha + Google) |
| Hospedagem | Firebase Hosting |
| Offline | Service Worker (PWA) |
| SDK Firebase | v10.14.0 via CDN |

---

## Estrutura de arquivos

```
AligenLiga/
├── index.html          # Shell do SPA — 6 views embutidas
├── app.js              # Toda a lógica (~3.600 linhas, ~140 funções)
├── styles.css          # Tema dark (navy #0f1923, verde #00e676)
├── firebase-config.js  # Inicialização do Firebase
├── firestore.rules     # Regras de segurança (RBAC)
├── sw.js               # Service Worker (cache-first shell, network-first API)
├── manifest.json       # Manifesto PWA (pt-BR, standalone)
├── firebase.json       # Config de hosting + rewrite SPA
├── .firebaserc         # Projeto Firebase: aligenigenasfc-aligen-liga
├── icons/              # Ícones PWA (192px, 512px, SVG)
└── teams/              # Imagens dos mascotes dos times
```

---

## Arquitetura do app

### Views (navegação inferior)
1. **Stats** — estatísticas do torneio atual
2. **Tournament** — gestão do torneio (rodadas, partidas)
3. **Matches** — marcação de gols ao vivo + timer
4. **Standings** — tabela de classificação + artilheiros
5. **Players** — cadastro de jogadores
6. **Admin** — gestão de usuários e permissões

### Controle de acesso (RBAC)
| Papel | Permissões |
|-------|-----------|
| Admin | Tudo |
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

- Torneio com múltiplas rodadas (padrão: 9 rodadas)
- Duração de partida configurável (3–60 min)
- Marcação de gols: gol normal, gol contra, jogador substituto
- Timer de partida com apito sonoro (oscillator Web Audio)
- Tabela de classificação com confronto direto
- Estatísticas all-time (acumulado histórico)
- Deduplicação de histórico ao encerrar torneio
- Tela de campeão com confetti animado
- Sincronização multi-aba via Firestore listeners
- Fallback offline com localStorage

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
