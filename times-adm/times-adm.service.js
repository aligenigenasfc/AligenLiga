// ═══════════════════════════════════════════════════
// TIMES ADM — Service (queries only, no DOM)
// Depends on: getFinishedHistory, resolvePlayerName,
//             state (app.js)
// ═══════════════════════════════════════════════════

function getPureGoalkeeperIds() {
    const finished = getFinishedHistory();
    const all = [...finished];
    const cur = state.currentTournament;
    if (cur) all.push(cur);

    const fieldPlayer = new Set();

    all.forEach(t => {
        const gkIds = new Set();
        (t.matches || []).filter(m => m.status === 'finished').forEach(m => {
            if (m.homeGoalkeeper) gkIds.add(m.homeGoalkeeper);
            if (m.awayGoalkeeper) gkIds.add(m.awayGoalkeeper);
        });
        (t.teams || []).forEach(team => {
            (team.players || []).forEach(pid => {
                if (!gkIds.has(pid)) fieldPlayer.add(pid);
            });
        });
    });

    const allPlayerIds = new Set();
    all.forEach(t => {
        (t.teams || []).forEach(team => {
            (team.players || []).forEach(pid => allPlayerIds.add(pid));
        });
    });

    return new Set([...allPlayerIds].filter(pid => !fieldPlayer.has(pid)));
}

function getTeamCompositionStats() {
    const finished = getFinishedHistory();
    if (finished.length === 0) return [];

    const pureGks = getPureGoalkeeperIds();
    const pairs = {};

    finished.forEach(t => {
        (t.teams || []).forEach(team => {
            const eligible = (team.players || []).filter(pid => !pureGks.has(pid));
            for (let i = 0; i < eligible.length; i++) {
                for (let j = i + 1; j < eligible.length; j++) {
                    const [a, b] = [eligible[i], eligible[j]].sort();
                    const key = `${a}|${b}`;
                    if (!pairs[key]) {
                        pairs[key] = { idA: a, idB: b,
                            nameA: resolvePlayerName(a, t),
                            nameB: resolvePlayerName(b, t),
                            count: 0 };
                    }
                    pairs[key].count++;
                    pairs[key].nameA = resolvePlayerName(a, t);
                    pairs[key].nameB = resolvePlayerName(b, t);
                }
            }
        });
    });

    const minCount = Math.ceil(finished.length * 0.25);
    return Object.values(pairs)
        .filter(p => p.count >= minCount)
        .sort((a, b) => b.count - a.count);
}

function getPlayerTeamAffinityStats() {
    const finished = getFinishedHistory();
    if (finished.length === 0) return [];

    const minCount = Math.ceil(finished.length * 0.25);
    const pureGks = getPureGoalkeeperIds();

    const playerTeams = {};
    const playerNames = {};
    const teamColors = {};

    finished.forEach(t => {
        (t.teams || []).forEach(team => {
            const key = team.name.trim();
            if (team.color) teamColors[key] = team.color;
            (team.players || []).forEach(pid => {
                if (pureGks.has(pid)) return;
                if (!playerTeams[pid]) playerTeams[pid] = {};
                playerTeams[pid][key] = (playerTeams[pid][key] || 0) + 1;
                playerNames[pid] = resolvePlayerName(pid, t);
            });
        });
    });

    const result = [];
    Object.entries(playerTeams).forEach(([pid, teamCounts]) => {
        const total = Object.values(teamCounts).reduce((s, v) => s + v, 0);
        if (total < minCount) return;

        const sorted = Object.entries(teamCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => ({ name, count, color: teamColors[name] || '#888' }));

        result.push({
            playerId: pid,
            name: playerNames[pid],
            dominantTeam: sorted[0].name,
            dominantColor: sorted[0].color,
            dominantCount: sorted[0].count,
            total,
            teams: sorted,
        });
    });

    const byTeam = {};
    result.forEach(p => {
        if (!byTeam[p.dominantTeam]) byTeam[p.dominantTeam] = { color: p.dominantColor, players: [] };
        byTeam[p.dominantTeam].players.push(p);
    });
    Object.values(byTeam).forEach(g => g.players.sort((a, b) => b.dominantCount - a.dominantCount));

    return Object.entries(byTeam)
        .sort((a, b) => b[1].players.length - a[1].players.length)
        .map(([name, g]) => ({ teamName: name, color: g.color, players: g.players }));
}
