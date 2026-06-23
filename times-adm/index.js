// ═══════════════════════════════════════════════════
// TIMES ADM — UI (render + modal)
// Depends on: times-adm.service.js, esc, showModal,
//             hideModal (app.js)
// ═══════════════════════════════════════════════════

let _affinityIndex = {};

function showAffinityDetail(playerId) {
    const p = _affinityIndex[playerId];
    if (!p) return;

    const maxCount = p.teams[0].count;
    const rows = p.teams.map(t => {
        const pct   = Math.round((t.count / maxCount) * 100);
        const share = Math.round((t.count / p.total)  * 100);
        return `
            <div class="affinity-modal-row">
                <span class="affinity-modal-dot"      style="background:${t.color}"></span>
                <span class="affinity-modal-team">${esc(t.name)}</span>
                <div  class="affinity-modal-bar-wrap">
                    <div class="affinity-modal-bar" style="--bar-pct:${pct}%;background:${t.color};"></div>
                </div>
                <span class="affinity-modal-count" style="color:${t.color}">${t.count}</span>
                <span class="affinity-modal-pct">${share}%</span>
            </div>`;
    }).join('');

    showModal(`
        <div class="modal-title">📌 ${esc(p.name)}</div>
        <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:1.6rem;font-weight:900;color:${p.dominantColor}">${p.dominantTeam}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);">time de maior afinidade</div>
        </div>
        <div class="affinity-modal-list">${rows}</div>
        <p style="font-size:0.7rem;color:var(--text-muted);margin-top:10px;text-align:center;">
            ${p.total} torneio${p.total !== 1 ? 's' : ''} no total
        </p>
        <button class="btn btn-secondary" style="width:100%;margin-top:14px;" onclick="hideModal()">Fechar</button>
    `);
}

function renderTeamBuilderStats() {
    const pairs         = getTeamCompositionStats();
    const affinityGroups = getPlayerTeamAffinityStats();

    if (pairs.length === 0 && affinityGroups.length === 0) {
        return `
            <div class="empty-state">
                <div class="empty-state-icon">🧩</div>
                <div class="empty-state-text">Nenhum histórico suficiente para análise.</div>
            </div>`;
    }

    let html = '';

    if (pairs.length > 0) {
        const maxCount = pairs[0].count;
        html += `
            <div class="stats-section">
                <h3>🤝 Duplas que mais jogaram juntas</h3>
                <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px;">
                    Número de torneios em que cada dupla esteve no mesmo time. Use para equilibrar a divisão.
                </p>
                <div class="teambuilder-list">
                    ${pairs.map((p, i) => {
                        const pct = Math.round((p.count / maxCount) * 100);
                        return `
                        <div class="teambuilder-row">
                            <span class="teambuilder-rank">${i + 1}</span>
                            <div class="teambuilder-names">
                                <span class="teambuilder-name">${esc(p.nameA)}</span>
                                <span class="teambuilder-sep">×</span>
                                <span class="teambuilder-name">${esc(p.nameB)}</span>
                            </div>
                            <div class="teambuilder-bar-wrap">
                                <div class="teambuilder-bar" style="--bar-pct:${pct}%"></div>
                            </div>
                            <span class="teambuilder-count">${p.count}</span>
                        </div>`;
                    }).join('')}
                </div>
                <p style="font-size:0.7rem;color:var(--text-muted);margin-top:10px;">
                    Número = torneios juntos no mesmo time
                </p>
            </div>
        `;
    }

    if (affinityGroups.length > 0) {
        _affinityIndex = {};
        affinityGroups.forEach(group =>
            group.players.forEach(p => { _affinityIndex[p.playerId] = p; })
        );

        html += `
            <div class="stats-section">
                <h3>📌 Jogadores por time de afinidade</h3>
                <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px;">
                    Time em que cada jogador mais atuou. Clique no nome para ver o histórico completo.
                </p>
                <div class="affinity-groups">
                    ${affinityGroups.map(group => `
                        <div class="affinity-group">
                            <div class="affinity-group-header" style="border-left:3px solid ${group.color};">
                                <span class="affinity-group-dot"  style="background:${group.color}"></span>
                                <span class="affinity-group-name">${esc(group.teamName)}</span>
                                <span class="affinity-group-qty">${group.players.length} jogador${group.players.length !== 1 ? 'es' : ''}</span>
                            </div>
                            <div class="affinity-player-list">
                                ${group.players.map(p => {
                                    const pct = Math.round((p.dominantCount / p.total) * 100);
                                    return `
                                    <div class="affinity-player-row affinity-player-link"
                                         onclick="showAffinityDetail('${p.playerId}')">
                                        <span class="affinity-player-name">${esc(p.name)}</span>
                                        <div class="affinity-bar-wrap">
                                            <div class="affinity-bar" style="--bar-pct:${pct}%;background:${group.color};"></div>
                                        </div>
                                        <span class="affinity-player-stat" style="color:${group.color}">
                                            ${p.dominantCount}<span style="color:var(--text-muted);font-weight:400;">/${p.total}</span>
                                        </span>
                                    </div>`;
                                }).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
                <p style="font-size:0.7rem;color:var(--text-muted);margin-top:10px;">
                    Barra = % de torneios neste time | x/y = torneios neste time / total
                </p>
            </div>
        `;
    }

    return html;
}
