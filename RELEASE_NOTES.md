# Release Notes — AligenLiga

---

## v0.1.0 — Fundação (20 fev 2026)

**Lançamento inicial do projeto.**

- PWA com Firebase Auth (login com Google) e Firestore
- Ícones PWA (192×192 e 512×512)
- Auto-promoção a admin para o primeiro usuário cadastrado
- Stats como página inicial; navegação: Stats → Torneio → Partidas → Tabela → Jogadores
- Logo dos times substituindo emojis no login e cabeçalho
- Times padrão com mascotes (Verde, Amarelo, Azul Claro, Azul SSW)

---

## v0.2.0 — Cronômetro e UX (6 mar 2026)

- Cronômetro formatado sempre em MM:SS
- Apito de juiz mais realista (2,2 s, múltiplos osciladores, volume maior)
- Cache do service worker atualizado (v2)
- Correção de página inicial (redirecionava para Jogadores em vez de Stats)
- Duração configurável de partida por torneio

---

## v0.3.0 — Refinamento de stats e admin (24 abr 2026)

- Stats gerais refinadas com métricas de participação
- Limpeza de histórico de torneios via painel admin
- Deduplicação automática do histórico de torneios
- Correção do timer em background
- Ajustes gerais no painel admin

---

## v0.4.0 — Marcação de gols (15 mai 2026)

- Suporte a **gol contra** na marcação de gols
- Suporte a **jogador substituto** na marcação de gols

---

## v0.5.0 — Correções e deploy (mai–jun 2026)

- Correção do nome do time para **Aligenígenas F.C**
- Correção de duplicação de gols e títulos na aba Geral
- Restauração da duração configurável de partida após refactor
- Alinhamento do pipeline de deploy

---

## v0.6.0 — Estatísticas avançadas (23 jun 2026)

### Melhores Defensores
- Nova lista "🛡️ Melhores Defensores" em Stats > Torneio Atual e Stats > Geral
- Exibe nome, jogos, gols sofridos e média por partida
- Cores na média: verde ≤ 1,0 · amarelo ≤ 2,0 · vermelho > 2,0
- Filtro: somente jogadores com **≥ 5 torneios** na visão Geral
- Goleiros excluídos pela atribuição por partida (não pelo perfil)

### Sequência de Vitórias
- Card "🔥 Sequência de Vitórias" em Stats > Geral, abaixo de "Mais Títulos"
- Exibe jogadores em sequência ativa de vitórias em torneios (≥ 2)
- Sequência preservada se o jogador não participar do torneio
- Sequência resetada somente se participar e não vencer
- Exibe até 3 emojis de fogo + badge "+" para sequências > 3
- Goleiros excluídos da lista

### Maiores Sequências (all-time)
- Tabela "🏅 Maiores Sequências" abaixo do card de sequência ativa
- Um registro por jogador · apenas jogadores com ≥ 5 torneios
- Clicar na coluna "Melhor" abre modal com o histórico da sequência

### Vitórias por Time
- Card "🥇 Vitórias por Time" abaixo de "Histórico de Torneios" em Geral
- Agrega por nome do time (não por ID) com barras animadas
- Exibe total de vitórias e percentual sobre os torneios disputados

### Comportamento de navegação
- Se não houver torneio em andamento, abre diretamente a aba **Geral**

---

## v0.7.0 — Montagem de Times _(visível apenas para admins)_

- Nova aba **🧩 Times** em Stats, exclusiva para administradores
- **Duplas que mais jogaram juntas**: ranking de pares com barra de frequência
  - Filtro: duplas com menos de 25% do total de torneios são excluídas
- **Jogadores por time de afinidade**: agrupa jogadores pelo time em que mais atuaram
  - Filtro: menos de 25% do total de torneios → excluído
  - Goleiros puros (nunca jogaram como linha) excluídos
  - Cada linha é clicável e abre modal com histórico completo por time
- Arquitetura modular: código isolado em `times-adm/` (service, UI e CSS separados)
