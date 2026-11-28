/* ═══════════════════════════════════════════════════════
   Aligenígenas F.C — Aplicação Principal
   Firebase Auth + Firestore + PWA
   ═══════════════════════════════════════════════════════ */

// ───── CONSTANTS ─────
const STORAGE_KEY = 'torneio_futebol'; // localStorage fallback
// Times padrão com imagens de mascote
const DEFAULT_TEAMS = [
    { name: 'Verde',      hex: '#4CAF50', imgLeft: 'teams/verde-left.png',      imgRight: 'teams/verde-right.png' },
    { name: 'Amarelo',    hex: '#FFC107', imgLeft: 'teams/amarelo-left.png',    imgRight: 'teams/amarelo-right.png' },
    { name: 'Azul SSW',   hex: '#1565C0', imgLeft: 'teams/azulssw-left.png',    imgRight: 'teams/azulssw-right.png' },
    { name: 'Azul Claro', hex: '#81D4FA', imgLeft: 'teams/azulclaro-left.png',  imgRight: 'teams/azulclaro-right.png' },
];

// Cores extras para times personalizados
const EXTRA_COLORS = [
    { name: 'Vermelho', hex: '#f44336' },
    { name: 'Branco', hex: '#e0e0e0' },
    { name: 'Laranja', hex: '#FF9800' },
    { name: 'Roxo', hex: '#9C27B0' },
    { name: 'Rosa', hex: '#E91E63' },
];

// All available colors (for color picker)
const ALL_COLORS = [...DEFAULT_TEAMS.map(t => ({ name: t.name, hex: t.hex })), ...EXTRA_COLORS];
const TOTAL_ROUNDS = 9;
const WIN_PTS = 3;
const DRAW_PTS = 1;
const LOSS_PTS = 0;
const DEFAULT_MATCH_DURATION_MINUTES = 12;
const MATCH_DURATION_OPTIONS_MINUTES = [5, 7, 10, 12, 15, 20];

// ───── MATCH TIMER ─────
let matchTimerInterval = null;

// ───── ROLE DEFINITIONS ─────
const ROLES = {
    admin:   { label: 'Admin Geral', icon: '👑' },
    captain: { label: 'Capitão',     icon: '🎖️' },
    user:    { label: 'Usuário',     icon: '👤' },
};

// ───── AUTH STATE ─────
let currentUser = null; // { uid, email, displayName, role }

/** Load user profile from Firestore */
async function loadUserProfile(uid) {
    try {
        const doc = await db.collection('users').doc(uid).get();
        if (doc.exists) return doc.data();
    } catch (e) { console.error('Erro ao carregar perfil:', e); }
    return null;
}

/** Firebase Auth: sign in with email/password */
async function doLogin(email, password) {
    try {
        await auth.signInWithEmailAndPassword(email, password);
        return { success: true };
    } catch (e) {
        console.error('Login error:', e);
        let msg = 'E-mail ou senha incorretos.';
        if (e.code === 'auth/user-not-found') msg = 'Usuário não encontrado.';
        else if (e.code === 'auth/wrong-password') msg = 'Senha incorreta.';
        else if (e.code === 'auth/invalid-email') msg = 'E-mail inválido.';
        else if (e.code === 'auth/too-many-requests') msg = 'Muitas tentativas. Aguarde um momento.';
        else if (e.code === 'auth/network-request-failed') msg = 'Sem conexão com a internet.';
        else if (e.code === 'auth/invalid-credential') msg = 'E-mail ou senha incorretos.';
        return { success: false, message: msg };
    }
}

/** Firebase Auth: sign in with Google */
function getGoogleAuthErrorMessage(e) {
    const code = e?.code || '';
    const host = window.location.hostname || 'domínio atual';

    if (code === 'auth/popup-closed-by-user') return 'Login cancelado.';
    if (code === 'auth/network-request-failed') return 'Sem conexão com a internet.';
    if (code === 'auth/operation-not-allowed') return 'Login com Google não está ativado no Firebase. Ative em Authentication > Sign-in method > Google.';
    if (code === 'auth/unauthorized-domain') return `Domínio não autorizado no Firebase: ${host}. Adicione este domínio em Authentication > Settings > Authorized domains.`;
    if (code === 'auth/invalid-api-key') return 'Configuração Firebase inválida (API Key). Verifique o arquivo firebase-config.js.';
    if (code === 'auth/app-not-authorized') return 'Aplicação não autorizada para autenticação Google. Verifique OAuth e domínios autorizados no Firebase.';

    return 'Erro ao entrar com Google.';
}

async function doGoogleLogin() {
    try {
        await auth.signInWithPopup(googleProvider);
        return { success: true };
    } catch (e) {
        console.error('Google login error:', e);

        // Silently ignore duplicate popup requests
        if (e.code === 'auth/cancelled-popup-request') return { success: false, message: '' };

        // Fallback for popup issues (common on mobile and strict browsers)
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/web-storage-unsupported') {
            try {
                await auth.signInWithRedirect(googleProvider);
                return { success: true, redirected: true };
            } catch (redirectErr) {
                console.error('Google redirect login error:', redirectErr);
                return { success: false, message: getGoogleAuthErrorMessage(redirectErr) };
            }
        }

        return { success: false, message: getGoogleAuthErrorMessage(e) };
    }
}

/** Firebase Auth: sign out */
function logout() {
    auth.signOut();
    // onAuthStateChanged will handle UI update
}

// ───── PERMISSION HELPERS ─────
function hasRole(role) {
    return currentUser && currentUser.role === role;
}

function isAdmin() { return hasRole('admin'); }
function isCaptain() { return hasRole('captain'); }
function isUser() { return hasRole('user'); }

function canManagePlayers() { return isAdmin(); }
function canCreateTournament() { return isAdmin(); }
function canEditFinishedMatches() { return isAdmin(); }
function canChangeTeams() { return isAdmin(); }

function canStartTournamentAction() { return isAdmin() || isCaptain(); }
function canAssignPlayers() { return isAdmin() || isCaptain(); }
function canScoreGoals() { return isAdmin() || isCaptain(); }
function canSetGoalkeepers() { return isAdmin() || isCaptain(); }
function canEndMatch() { return isAdmin() || isCaptain(); }
function canResetTournament() { return isAdmin(); }

function canManageUsers() { return isAdmin(); }

// ───── LOGIN/LOGOUT UI ─────
function showLoginScreen() {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('app-header').classList.add('hidden');
    document.getElementById('main-content').classList.add('hidden');
    document.getElementById('bottom-nav').classList.add('hidden');
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('login-email').value = '';
    document.getElementById('login-password').value = '';
    document.getElementById('login-email').focus();
}

function showAppScreen() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-header').classList.remove('hidden');
    document.getElementById('main-content').classList.remove('hidden');
    document.getElementById('bottom-nav').classList.remove('hidden');
    updateHeaderUserInfo();
    applyPermissionsToUI();
    renderCurrentView();
}

function updateHeaderUserInfo() {
    if (!currentUser) return;
    const roleBadge = document.getElementById('header-user-role');
    const role = ROLES[currentUser.role] || ROLES.user;
    const displayName = currentUser.displayName || currentUser.email.split('@')[0];
    roleBadge.textContent = `${role.icon} ${displayName}`;
    roleBadge.className = 'user-role-badge role-' + currentUser.role;
}

function applyPermissionsToUI() {
    const adminBtn = document.getElementById('nav-admin-btn');
    if (adminBtn) {
        if (isAdmin()) {
            adminBtn.classList.add('visible');
        } else {
            adminBtn.classList.remove('visible');
        }
    }

    const playerAddArea = document.getElementById('player-add-area');
    if (playerAddArea) {
        playerAddArea.style.display = canManagePlayers() ? '' : 'none';
    }
}

// ───── STATE ─────
let state = {
    players: [],
    currentTournament: null,
    history: [],
    seasons: []
};

// ───── SEASONS ─────
const LEGACY_SEASON = { id: 'legacy-2026', year: 2026, type: 'regular', startedAt: null, endedAt: null };

function getSeasons() {
    return state.seasons.length ? state.seasons : [LEGACY_SEASON];
}

function getActiveSeason() {
    const list = getSeasons();
    for (let i = list.length - 1; i >= 0; i--) {
        if (!list[i].endedAt) return list[i];
    }
    return null;
}

const FRIENDLY_SEASON_ID = 'friendly';

function seasonName(season) {
    if (!season) return '';
    if (season.id === FRIENDLY_SEASON_ID) return 'Amistosos';
    return season.type === 'pre' ? `Pré Temporada - ${season.year}` : `Temporada ${season.year}`;
}

/** Próxima temporada: Temporada Y → Pré Temporada Y+1 → Temporada Y+1 → ... */
function getNextSeasonSpec() {
    const list = getSeasons();
    const last = list[list.length - 1];
    if (last.type === 'pre') return { year: last.year, type: 'regular' };
    return { year: last.year + 1, type: 'pre' };
}

function getTournamentSeasonId(t) {
    return t?.seasonId || LEGACY_SEASON.id;
}

/** Temporada "atual" (ativa, ou a última encerrada se não houver ativa) */
function getCurrentSeasonId() {
    const list = getSeasons();
    return (getActiveSeason() || list[list.length - 1]).id;
}

const MAX_PLAYERS_TWO_TEAMS = 7;

function getTotalRounds(t) {
    return t?.twoTeams ? 1 : TOTAL_ROUNDS;
}

/** Move um torneio (atual ou do histórico) para fora da temporada (Amistosos) ou de volta à original */
function setTournamentSeason(tournamentId, outOfSeason) {
    if (!isAdmin()) { showToast('Sem permissão!'); return; }
    const apply = t => {
        if (outOfSeason) {
            if (t.seasonId !== FRIENDLY_SEASON_ID) t.originalSeasonId = getTournamentSeasonId(t);
            t.seasonId = FRIENDLY_SEASON_ID;
        } else {
            t.seasonId = t.originalSeasonId || getCurrentSeasonId();
            delete t.originalSeasonId;
        }
    };
    const inHistory = state.history.find(h => h.id === tournamentId);
    if (inHistory) {
        apply(inHistory);
        const fields = { seasonId: inHistory.seasonId };
        fields.originalSeasonId = inHistory.originalSeasonId !== undefined
            ? inHistory.originalSeasonId
            : firebase.firestore.FieldValue.delete();
        db.collection('history').where('id', '==', tournamentId).get()
            .then(snap => Promise.all(snap.docs.map(d => d.ref.update(fields))))
            .catch(e => console.error('Erro ao atualizar temporada do torneio:', e));
    }
    if (state.currentTournament?.id === tournamentId) apply(state.currentTournament);
    saveState();
    hideModal();
    showToast(outOfSeason ? '🤝 Torneio movido para fora da temporada.' : '📅 Torneio devolvido à temporada.');
    renderCurrentView();
}

function renderTournamentSeasonToggle(t) {
    if (!isAdmin() || !t) return '';
    const out = t.seasonId === FRIENDLY_SEASON_ID;
    return out
        ? `<button class="btn btn-secondary btn-block btn-sm" style="margin-top:8px;" onclick="setTournamentSeason('${t.id}', false)">📅 Devolver à temporada</button>`
        : `<button class="btn btn-secondary btn-block btn-sm" style="margin-top:8px;" onclick="setTournamentSeason('${t.id}', true)">🚫 Deixar fora da temporada</button>`;
}

/** Filtro de temporada nas estatísticas: null = temporada atual, 'all' = todas, ou o id da temporada */
let statsSeasonFilter = null;

/** Temporada usada nas estatísticas: a escolhida no filtro; senão a ativa, ou a última encerrada */
function getStatsSeasonId() {
    if (statsSeasonFilter) return statsSeasonFilter;
    const list = getSeasons();
    return (getActiveSeason() || list[list.length - 1]).id;
}

function inStatsSeason(t) {
    const id = getStatsSeasonId();
    return id === 'all' || getTournamentSeasonId(t) === id;
}

function setStatsSeasonFilter(value) {
    statsSeasonFilter = value || null;
    renderStats();
}

function renderStatsSeasonFilter() {
    const current = getStatsSeasonId();
    const active = getActiveSeason();
    const options = getSeasons().slice().reverse()
        .map(se => `<option value="${esc(se.id)}" ${current === se.id ? 'selected' : ''}>${esc(seasonName(se))}${active && active.id === se.id ? ' (atual)' : ''}</option>`)
        .join('');
    return `
        <div class="input-group" style="margin-bottom:12px;">
            <select onchange="setStatsSeasonFilter(this.value)" style="width:100%;">
                ${options}
                <option value="${FRIENDLY_SEASON_ID}" ${current === FRIENDLY_SEASON_ID ? 'selected' : ''}>🤝 Amistosos</option>
                <option value="all" ${current === 'all' ? 'selected' : ''}>📚 Todas as temporadas</option>
            </select>
        </div>`;
}

function saveSeasons() {
    db.collection('appData').doc('seasons').set({
        list: state.seasons,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(e => console.error('Erro ao salvar temporadas:', e));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) {}
}

function startSeason() {
    if (!isAdmin()) { showToast('Sem permissão!'); return; }
    if (getActiveSeason()) { showToast('Encerre a temporada atual primeiro!'); return; }
    const spec = getNextSeasonSpec();
    if (!state.seasons.length) state.seasons = [{ ...LEGACY_SEASON }];
    state.seasons.push({
        id: `${spec.type}-${spec.year}`,
        year: spec.year,
        type: spec.type,
        startedAt: new Date().toISOString(),
        endedAt: null
    });
    saveSeasons();
    showToast(`✅ ${seasonName(spec)} iniciada!`);
    renderAdmin();
}

function endSeason() {
    if (!isAdmin()) { showToast('Sem permissão!'); return; }
    const active = getActiveSeason();
    if (!active) return;
    if (!state.seasons.length) state.seasons = [{ ...LEGACY_SEASON }];
    const target = state.seasons.find(x => x.id === active.id);
    target.endedAt = new Date().toISOString();
    saveSeasons();
    showToast(`${seasonName(target)} encerrada.`);
    renderAdmin();
}

function confirmStartSeason() {
    const spec = getNextSeasonSpec();
    showModal(`
        <div class="modal-title">🆕 Iniciar ${esc(seasonName(spec))}?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Os próximos torneios criados serão agrupados nesta temporada. Nenhum torneio anterior é alterado.
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="hideModal();startSeason()">Iniciar</button>
        </div>
    `);
}

function confirmEndSeason() {
    const active = getActiveSeason();
    showModal(`
        <div class="modal-title">⚠️ Encerrar ${esc(seasonName(active))}?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Não será possível criar novos torneios até iniciar uma nova temporada. Os torneios existentes são mantidos.
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-danger" onclick="hideModal();endSeason()">Encerrar</button>
        </div>
    `);
}

function renderSeasonAdminSection() {
    const active = getActiveSeason();
    const list = getSeasons();
    const next = getNextSeasonSpec();
    const countFor = id => state.history.filter(h => getTournamentSeasonId(h) === id).length
        + (state.currentTournament && getTournamentSeasonId(state.currentTournament) === id
            && !state.history.some(h => h.id === state.currentTournament.id) ? 1 : 0);
    return `
        <div class="admin-form" style="margin-top:12px;">
            <h3 style="margin-bottom:12px;font-size:0.95rem;">📅 Temporadas</h3>
            <div class="notice notice-info" style="margin-bottom:10px;font-size:0.78rem;">
                ${active ? `Temporada atual: <strong>${esc(seasonName(active))}</strong>` : 'Nenhuma temporada ativa — novos torneios estão bloqueados.'}
            </div>
            <button class="btn btn-primary btn-block" onclick="confirmStartSeason()" ${active ? 'disabled' : ''}>
                🆕 Iniciar nova temporada${active ? '' : ` (${esc(seasonName(next))})`}
            </button>
            <button class="btn btn-danger btn-block" style="margin-top:8px;" onclick="confirmEndSeason()" ${active ? '' : 'disabled'}>
                🏁 Encerrar temporada
            </button>
            <div style="margin-top:12px;font-size:0.8rem;">
                ${list.slice().reverse().map(se => `
                    <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--border);">
                        <span>${esc(seasonName(se))}${se.endedAt ? '' : ' 🟢'}</span>
                        <span style="color:var(--text-muted);">${countFor(se.id)} torneio(s)</span>
                    </div>`).join('')}
                <div style="display:flex;justify-content:space-between;padding:4px 0;">
                    <span>🤝 Amistosos</span>
                    <span style="color:var(--text-muted);">${countFor(FRIENDLY_SEASON_ID)} torneio(s)</span>
                </div>
            </div>
        </div>
    `;
}

function normalizeMatchDurationMinutes(value) {
    const minutes = Number.parseInt(value, 10);
    if (!Number.isFinite(minutes)) return DEFAULT_MATCH_DURATION_MINUTES;
    return Math.max(3, Math.min(60, minutes));
}

function getTournamentMatchDurationSeconds(tournament = state.currentTournament) {
    const minutes = normalizeMatchDurationMinutes(tournament?.matchDurationMinutes);
    return minutes * 60;
}
function getHistoryEntryKey(entry) {
    return entry?.id || entry?._firestoreId || null;
}

function getHistoryEntryFingerprint(entry) {
    const teams = (entry?.teams || [])
        .map(team => `${team.id || ''}:${team.name || ''}:${team.color || ''}`)
        .sort()
        .join('|');
    const matches = (entry?.matches || [])
        .map(match => `${match.round || ''}:${match.homeTeamId || ''}:${match.awayTeamId || ''}:${match.homeScore ?? ''}:${match.awayScore ?? ''}:${match.status || ''}`)
        .join('|');

    return [
        entry?.createdAt || '',
        entry?.finishedAt || '',
        entry?.status || '',
        teams,
        matches
    ].join('::');
}

function getHistoryDeduplicationKey(entry) {
    return entry?.id || getHistoryEntryFingerprint(entry) || entry?._firestoreId || null;
}

function getHistoryEntryTimestamp(entry) {
    const raw = entry?.finishedAt || entry?.createdAt || null;
    if (!raw) return 0;
    const time = new Date(raw).getTime();
    return Number.isFinite(time) ? time : 0;
}

function normalizeHistoryEntries(entries = []) {
    const byKey = new Map();

    entries.forEach(entry => {
        const key = getHistoryDeduplicationKey(entry);
        if (!key) return;

        const existing = byKey.get(key);
        if (!existing || getHistoryEntryTimestamp(entry) >= getHistoryEntryTimestamp(existing)) {
            byKey.set(key, entry);
        }
    });

    return Array.from(byKey.values()).sort((a, b) => getHistoryEntryTimestamp(b) - getHistoryEntryTimestamp(a));
}

async function cleanupDuplicateHistoryDocs(historyDocs = []) {
    if (!currentUser || !(isAdmin() || isCaptain())) return { deletedCount: 0, normalizedCount: 0 };

    const docsByKey = new Map();

    historyDocs.forEach(doc => {
        const data = doc.data();
        const key = getHistoryDeduplicationKey({ _firestoreId: doc.id, ...data });
        if (!docsByKey.has(key)) docsByKey.set(key, []);
        docsByKey.get(key).push({ doc, data });
    });

    const deleteOps = [];
    const upsertOps = [];
    let deletedCount = 0;
    let normalizedCount = 0;

    docsByKey.forEach(group => {
        group.sort((a, b) => {
            const aPreferredId = a.data?.id || a.doc.id;
            const bPreferredId = b.data?.id || b.doc.id;
            if (a.doc.id === aPreferredId) return -1;
            if (b.doc.id === bPreferredId) return 1;
            return getHistoryEntryTimestamp(b.data) - getHistoryEntryTimestamp(a.data);
        });

        const canonical = group[0];
        const canonicalDocId = canonical.data?.id || canonical.doc.id;
        const canonicalPayload = {
            ...canonical.data,
            id: canonical.data?.id || canonicalDocId
        };

        if (canonical.doc.id !== canonicalDocId) {
            upsertOps.push(db.collection('history').doc(canonicalDocId).set(canonicalPayload, { merge: true }));
            deleteOps.push(canonical.doc.ref.delete());
            deletedCount++;
            normalizedCount++;
        }

        group.slice(1).forEach(({ doc }) => {
            if (doc.id === canonicalDocId) return;
            deleteOps.push(doc.ref.delete());
            deletedCount++;
        });
    });

    if (upsertOps.length > 0) {
        await Promise.all(upsertOps);
    }

    if (deleteOps.length > 0) {
        await Promise.all(deleteOps);
    }

    return { deletedCount, normalizedCount };
}

async function adminCleanupHistoryDuplicates() {
    if (!isAdmin()) { showToast('Sem permissão!'); return; }

    try {
        showToast('⏳ Limpando histórico duplicado...');
        const snapshot = await db.collection('history').get();
        const { deletedCount } = await cleanupDuplicateHistoryDocs(snapshot.docs);
        await loadState();
        renderCurrentView();
        renderAdmin();

        if (deletedCount > 0) {
            showToast(`✅ ${deletedCount} registro${deletedCount > 1 ? 's duplicados removidos' : ' duplicado removido'}.`);
        } else {
            showToast('✅ Nenhum histórico duplicado encontrado.');
        }
    } catch (e) {
        console.error('Erro ao limpar histórico duplicado:', e);
        showToast('❌ Não foi possível limpar o histórico duplicado.');
    }
}

function confirmAdminCleanupHistoryDuplicates() {
    if (!isAdmin()) { showToast('Sem permissão!'); return; }

    showModal(`
        <div class="modal-title">🧹 Limpar Histórico Duplicado?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Esta ação remove do Firestore os torneios históricos duplicados e mantém apenas uma versão de cada torneio.
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="hideModal();adminCleanupHistoryDuplicates()">Limpar Agora</button>
        </div>
    `);
}

// ───── PERSISTENCE (FIRESTORE + localStorage fallback) ─────

/** Load state from Firestore (with localStorage fallback) */
async function loadState() {
    try {
        // Players
        const stateDoc = await db.collection('appData').doc('state').get();
        if (stateDoc.exists) {
            state.players = stateDoc.data().players || [];
            // migration: ensure isGoalkeeper field
            state.players.forEach(p => {
                if (p.isGoalkeeper === undefined) {
                    p.isGoalkeeper = false;
                }
            });
        }

        // Tournament
        const tournDoc = await db.collection('appData').doc('tournament').get();
        if (tournDoc.exists && tournDoc.data().data) {
            state.currentTournament = tournDoc.data().data;

            if (state.currentTournament.matchDurationMinutes === undefined) {
                const firstDuration = state.currentTournament?.matches?.[0]?.timerDuration;
                const inferredMinutes = Number.isFinite(firstDuration) && firstDuration > 0
                    ? Math.round(firstDuration / 60)
                    : DEFAULT_MATCH_DURATION_MINUTES;
                state.currentTournament.matchDurationMinutes = normalizeMatchDurationMinutes(inferredMinutes);
            } else {
                state.currentTournament.matchDurationMinutes = normalizeMatchDurationMinutes(state.currentTournament.matchDurationMinutes);
            }

            // migration: ensure goalkeepers field
            if (state.currentTournament?.matches) {
                const defaultDurationSeconds = getTournamentMatchDurationSeconds(state.currentTournament);
                state.currentTournament.matches.forEach(m => {
                    if (!m.homeGoalkeeper) m.homeGoalkeeper = null;
                    if (!m.awayGoalkeeper) m.awayGoalkeeper = null;
                    // migration: ensure timer fields
                    if (!Number.isFinite(m.timerDuration) || m.timerDuration <= 0) m.timerDuration = defaultDurationSeconds;
                    if (!Number.isFinite(m.timerRemaining) || m.timerRemaining < 0) m.timerRemaining = m.timerDuration;
                    if (m.timerRunning === undefined) m.timerRunning = false;
                    if (m.timerStartedAt === undefined) m.timerStartedAt = null;
                    if (!Number.isFinite(m.timerBaseRemaining) || m.timerBaseRemaining < 0) {
                        m.timerBaseRemaining = m.timerRunning ? m.timerRemaining : null;
                    }
                });
            }
            // migration: ensure designatedGoalkeeperId field in teams
            if (state.currentTournament?.teams) {
                state.currentTournament.teams.forEach(team => {
                    if (team.designatedGoalkeeperId === undefined) {
                        team.designatedGoalkeeperId = null;
                    }
                });
            }
        } else {
            state.currentTournament = null;
        }

        // History
        const histSnap = await db.collection('history').orderBy('finishedAt', 'desc').get();
        const rawHistory = histSnap.docs.map(d => ({ _firestoreId: d.id, ...d.data() }));
        state.history = normalizeHistoryEntries(rawHistory);

        cleanupDuplicateHistoryDocs(histSnap.docs)
            .catch(e => console.error('Erro ao limpar histórico duplicado:', e));

        // Seasons
        const seasonsDoc = await db.collection('appData').doc('seasons').get();
        state.seasons = seasonsDoc.exists ? (seasonsDoc.data().list || []) : [];

        // Also cache to localStorage
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) {}

    } catch (e) {
        console.error('Erro ao carregar do Firestore, usando localStorage:', e);
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const s = JSON.parse(saved);
                state.players = s.players || [];
                state.currentTournament = s.currentTournament || null;
                state.history = normalizeHistoryEntries(s.history || []);
                state.seasons = s.seasons || [];
            }
        } catch (e2) { console.error('Fallback localStorage falhou:', e2); }
    }
}

/**
 * Save state to Firestore (fire-and-forget with offline persistence).
 * Also saves to localStorage as fallback.
 */
function saveState() {
    // Firestore — fire and forget (offline persistence handles sync)
    db.collection('appData').doc('state').set({
        players: state.players,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(e => console.error('Erro ao salvar players:', e));

    db.collection('appData').doc('tournament').set({
        data: state.currentTournament,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(e => console.error('Erro ao salvar tournament:', e));

    // localStorage fallback
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) {}
}

/** Migrate localStorage data to Firestore (runs once on first login) */
async function migrateLocalStorageToFirestore() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return;
        const data = JSON.parse(saved);
        if (!data.players?.length && !data.currentTournament && !data.history?.length) return;

        // Check if Firestore already has players data
        const stateDoc = await db.collection('appData').doc('state').get();
        if (stateDoc.exists && stateDoc.data().players?.length > 0) return; // Already has data

        // Migrate
        if (data.players?.length) {
            await db.collection('appData').doc('state').set({ players: data.players });
        }
        if (data.currentTournament) {
            await db.collection('appData').doc('tournament').set({ data: data.currentTournament });
        }
        if (data.history?.length) {
            const uniqueHistory = normalizeHistoryEntries(data.history);
            for (const h of uniqueHistory) {
                const docId = getHistoryEntryKey(h) || uid();
                await db.collection('history').doc(docId).set({
                    ...h,
                    id: h.id || docId
                }, { merge: true });
            }
        }
        showToast('📦 Dados locais migrados para a nuvem!');
    } catch (e) {
        console.error('Erro na migração:', e);
    }
}

// ───── REALTIME SYNC ─────
let _tournamentUnsubscribe = null;

function startRealtimeSync() {
    // Listen for tournament changes in real-time
    _tournamentUnsubscribe = db.collection('appData').doc('tournament').onSnapshot(doc => {
        if (!doc.exists) return;
        const data = doc.data().data;
        // Only update if different (avoid loops)
        const newJson = JSON.stringify(data);
        const curJson = JSON.stringify(state.currentTournament);
        if (newJson !== curJson) {
            state.currentTournament = data;
            // Re-render if on a relevant view
            if (['matches', 'standings', 'stats'].includes(currentView)) {
                renderCurrentView();
            }
        }
    }, err => {
        console.warn('Realtime sync error:', err);
    });

    // Listen for seasons changes
    db.collection('appData').doc('seasons').onSnapshot(doc => {
        const list = doc.exists ? (doc.data().list || []) : [];
        if (JSON.stringify(list) !== JSON.stringify(state.seasons)) {
            state.seasons = list;
            if (['tournament', 'admin'].includes(currentView)) renderCurrentView();
        }
    }, err => {
        console.warn('Realtime sync (seasons) error:', err);
    });

    // Listen for players changes
    db.collection('appData').doc('state').onSnapshot(doc => {
        if (!doc.exists) return;
        const players = doc.data().players || [];
        if (JSON.stringify(players) !== JSON.stringify(state.players)) {
            state.players = players;
            if (currentView === 'players') renderCurrentView();
        }
    }, err => {
        console.warn('Realtime sync (players) error:', err);
    });
}

function stopRealtimeSync() {
    if (_tournamentUnsubscribe) {
        _tournamentUnsubscribe();
        _tournamentUnsubscribe = null;
    }
}

// ───── UTILS ─────
let _idCounter = Date.now();
function uid() { return (++_idCounter).toString(36); }

function getPlayerName(playerId) {
    const p = state.players.find(x => x.id === playerId);
    return p ? p.name : '???';
}

function getTeam(teamId) {
    if (!state.currentTournament) return null;
    return state.currentTournament.teams.find(t => t.id === teamId);
}

function getTeamName(teamId) {
    const t = getTeam(teamId);
    return t ? t.name : '???';
}

function getTeamColor(teamId) {
    const t = getTeam(teamId);
    return t ? t.color : '#888';
}

function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2500);
}

// ───── VIEW MANAGEMENT ─────
let currentView = 'stats';

function switchView(viewName) {
    // Block admin view for non-admins
    if (viewName === 'admin' && !isAdmin()) return;
    currentView = viewName;
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const view = document.getElementById(`view-${viewName}`);
    if (view) view.classList.add('active');
    const btn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
    if (btn) btn.classList.add('active');
    renderCurrentView();
}

function renderCurrentView() {
    switch (currentView) {
        case 'players': renderPlayers(); break;
        case 'tournament': renderTournament(); break;
        case 'matches': renderMatches(); break;
        case 'standings': renderStandings(); break;
        case 'stats': renderStats(); break;
        case 'admin': renderAdmin(); break;
    }
}

// ═══════════════════════════════════════════════════
// PLAYER MANAGEMENT
// ═══════════════════════════════════════════════════
function addPlayer(name) {
    if (!canManagePlayers()) { showToast('Sem permissão!'); return; }
    name = name.trim();
    if (!name) return;
    if (state.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        showToast('Jogador já cadastrado!');
        return;
    }
    state.players.push({ id: uid(), name, isGoalkeeper: false });
    saveState();
    renderPlayers();
}

function removePlayer(id) {
    if (!canManagePlayers()) { showToast('Sem permissão!'); return; }
    // Can't remove if in active tournament
    if (state.currentTournament) {
        const t = state.currentTournament;
        const inUse = t.teams.some(team => team.players.includes(id));
        if (inUse) {
            showToast('Jogador está no torneio ativo!');
            return;
        }
    }
    state.players = state.players.filter(p => p.id !== id);
    saveState();
    renderPlayers();
}

function togglePlayerGoalkeeper(id) {
    if (!canManagePlayers()) { showToast('Sem permissão!'); return; }
    const player = state.players.find(p => p.id === id);
    if (player) {
        player.isGoalkeeper = !player.isGoalkeeper;
        saveState();
        renderPlayers();
    }
}

function renderPlayers() {
    const countEl = document.getElementById('player-count');
    const listEl = document.getElementById('player-list');
    countEl.textContent = `${state.players.length} jogador${state.players.length !== 1 ? 'es' : ''} cadastrado${state.players.length !== 1 ? 's' : ''}`;

    if (state.players.length === 0) {
        listEl.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">👥</div>
                <div class="empty-state-text">Nenhum jogador cadastrado.<br>Adicione os jogadores acima.</div>
            </div>`;
        return;
    }

    listEl.innerHTML = state.players
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(p => `
            <li>
                <span class="player-name">${esc(p.name)} ${p.isGoalkeeper ? '🧤' : ''}</span>
                ${canManagePlayers() ? `
                    <div style="display:flex;gap:6px;align-items:center;">
                        <button class="btn-toggle-gk" onclick="togglePlayerGoalkeeper('${p.id}')" title="${p.isGoalkeeper ? 'Remover marca de goleiro' : 'Marcar como goleiro'}" style="padding:4px 8px;border:1px solid var(--border);border-radius:4px;background:${p.isGoalkeeper ? 'var(--accent)' : 'var(--bg-input)'};color:${p.isGoalkeeper ? '#fff' : 'var(--text-secondary)'};font-size:0.8rem;cursor:pointer;">🧤</button>
                        <button class="btn-remove" onclick="removePlayer('${p.id}')" title="Remover">✕</button>
                    </div>
                ` : ''}
            </li>
        `).join('');
}

// ═══════════════════════════════════════════════════
// TOURNAMENT MANAGEMENT
// ═══════════════════════════════════════════════════
function createTournament(friendly = false, twoTeams = false) {
    if (!canCreateTournament()) { showToast('Sem permissão!'); return; }
    if (state.players.length < 3) {
        showToast('Cadastre ao menos 3 jogadores primeiro!');
        return;
    }
    const activeSeason = getActiveSeason();
    if (!friendly && !activeSeason) {
        showToast('Nenhuma temporada ativa! O admin precisa iniciar uma.');
        return;
    }
    state.currentTournament = {
        id: uid(),
        seasonId: friendly ? FRIENDLY_SEASON_ID : activeSeason.id,
        friendly: !!friendly,
        twoTeams: !!twoTeams,
        createdAt: new Date().toISOString(),
        status: 'setup', // setup → scheduling → in_progress → finished
        matchDurationMinutes: DEFAULT_MATCH_DURATION_MINUTES,
        teams: [0, 1, 2].slice(0, twoTeams ? 2 : 3).map(i => (
            { id: uid(), name: DEFAULT_TEAMS[i].name, color: DEFAULT_TEAMS[i].hex, imgLeft: DEFAULT_TEAMS[i].imgLeft, imgRight: DEFAULT_TEAMS[i].imgRight, players: [], designatedGoalkeeperId: null }
        )),
        matches: [],
        // scheduling state
        match1Selection: { home: null, away: null },
        stayTeam: null,       // team that stays after match 1 (winner or chosen on draw)
        leavingTeam: null,     // team that leaves after match 1
        restingTeam: null,     // team that rested during match 1
        scheduleGenerated: false,
    };
    saveState();
    renderTournament();
}

function chooseTwoTeamsSeason() {
    if (!canCreateTournament()) { showToast('Sem permissão!'); return; }
    const active = getActiveSeason();
    showModal(`
        <div class="modal-title">⚔️ Torneio de 2 Times</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Jogo único, máximo de ${MAX_PLAYERS_TWO_TEAMS} jogadores por time. Em qual temporada ele entra?
        </p>
        <div class="modal-actions" style="flex-direction:column;gap:8px;">
            ${active ? `<button class="btn btn-primary btn-block" onclick="hideModal();createTournament(false, true)">📅 ${esc(seasonName(active))}</button>` : ''}
            <button class="btn btn-secondary btn-block" onclick="hideModal();createTournament(true, true)">🤝 Amistoso (fora da temporada)</button>
            <button class="btn btn-secondary btn-block" onclick="hideModal()">Cancelar</button>
        </div>
    `);
}

function resetTournament() {
    if (!canResetTournament()) { showToast('Sem permissão!'); return; }
    if (!state.currentTournament) return;
    // Save to history if there were matches played
    const t = state.currentTournament;
    if (t.matches.some(m => m.status === 'finished')) {
        state.history.push({ ...t, status: 'abandoned' });
    }
    state.currentTournament = null;
    saveState();
    renderTournament();
}

function buildTournamentHistoryEntry(tournament) {
    const standings = calculateStandingsForTournament(tournament);
    const champion = standings.length > 0 ? standings[0] : null;
    const existingEntry = state.history.find(h => h.id === tournament.id && h.status === 'finished');

    const playerSnapshot = {};
    state.players.forEach(player => { playerSnapshot[player.id] = player.name; });
    tournament.teams.forEach(team => {
        team.players.forEach(playerId => {
            if (!playerSnapshot[playerId]) playerSnapshot[playerId] = getPlayerName(playerId);
        });
    });

    return {
        ...JSON.parse(JSON.stringify(tournament)),
        finishedAt: existingEntry?.finishedAt || tournament.finishedAt || new Date().toISOString(),
        champion: champion ? {
            teamId: champion.teamId,
            teamName: champion.name,
            teamColor: champion.color,
            pts: champion.pts,
            won: champion.won,
            drawn: champion.drawn,
            lost: champion.lost,
            gf: champion.gf,
            ga: champion.ga,
            gd: champion.gd,
            playerIds: tournament.teams.find(team => team.id === champion.teamId)?.players || []
        } : null,
        playerSnapshot
    };
}

function syncTournamentHistory(tournament) {
    if (!tournament?.id) return;

    const historyEntry = buildTournamentHistoryEntry(tournament);
    state.history = state.history.filter(h => h.id !== tournament.id);
    state.history.push(historyEntry);

    db.collection('history').doc(tournament.id).set(historyEntry)
        .catch(e => console.error('Erro ao salvar histórico no Firestore:', e));

    db.collection('history').where('id', '==', tournament.id).get()
        .then(snapshot => Promise.all(
            snapshot.docs
                .filter(doc => doc.id !== tournament.id)
                .map(doc => doc.ref.delete())
        ))
        .catch(e => console.error('Erro ao limpar histórico duplicado:', e));
}

function removeTournamentHistory(tournamentId) {
    if (!tournamentId) return;

    state.history = state.history.filter(h => h.id !== tournamentId);

    db.collection('history').doc(tournamentId).delete()
        .catch(e => {
            if (e?.code !== 'not-found') {
                console.error('Erro ao excluir histórico do torneio:', e);
            }
        });

    db.collection('history').where('id', '==', tournamentId).get()
        .then(snapshot => Promise.all(snapshot.docs.map(doc => doc.ref.delete())))
        .catch(e => console.error('Erro ao excluir históricos antigos do torneio:', e));
}

function deleteCurrentTournament() {
    if (!canResetTournament()) { showToast('Sem permissão!'); return; }
    const tournament = state.currentTournament;
    if (!tournament) return;

    if (matchTimerInterval) {
        clearInterval(matchTimerInterval);
        matchTimerInterval = null;
    }

    removeTournamentHistory(tournament.id);
    state.currentTournament = null;
    saveState();
    renderCurrentView();
    showToast('🗑️ Torneio excluído.');
}

function confirmDeleteTournament() {
    const tournament = state.currentTournament;
    if (!tournament) return;

    const hasFinishedMatches = tournament.matches.some(match => match.status === 'finished');
    showModal(`
        <div class="modal-title">🗑️ Excluir Torneio?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Esta ação remove o torneio atual permanentemente.${hasFinishedMatches ? ' O histórico e os rankings vinculados a ele também serão atualizados.' : ''}
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-danger" onclick="hideModal();deleteCurrentTournament()">Excluir</button>
        </div>
    `);
}

function setTeamName(teamId, name) {
    if (!canChangeTeams()) { showToast('Sem permissão!'); return; }
    const team = getTeam(teamId);
    if (team) {
        team.name = name;
        saveState();
    }
}

function setTeamColor(teamId, color) {
    if (!canChangeTeams()) { showToast('Sem permissão!'); return; }
    const team = getTeam(teamId);
    if (team) {
        team.color = color;
        // Check if this color matches a preset team and update images
        const preset = DEFAULT_TEAMS.find(t => t.hex === color);
        if (preset) {
            team.imgLeft = preset.imgLeft;
            team.imgRight = preset.imgRight;
        }
        saveState();
        renderTournament();
    }
}

function setTeamPreset(teamId, presetIndex) {
    if (!canChangeTeams()) { showToast('Sem permissão!'); return; }
    const team = getTeam(teamId);
    const preset = DEFAULT_TEAMS[presetIndex];
    if (team && preset) {
        team.name = preset.name;
        team.color = preset.hex;
        team.imgLeft = preset.imgLeft;
        team.imgRight = preset.imgRight;
        saveState();
        renderTournament();
    }
}

function assignPlayerToTeam(playerId, teamId) {
    if (!canAssignPlayers()) { showToast('Sem permissão!'); return; }
    const t = state.currentTournament;
    if (!t) return;
    // Remove from any other team first
    t.teams.forEach(team => {
        team.players = team.players.filter(id => id !== playerId);
    });
    // Add to target team
    const team = getTeam(teamId);
    if (team && t.twoTeams && team.players.length >= MAX_PLAYERS_TWO_TEAMS) {
        showToast(`Máximo de ${MAX_PLAYERS_TWO_TEAMS} jogadores por time!`);
        renderTournament();
        return;
    }
    if (team && !team.players.includes(playerId)) {
        team.players.push(playerId);
    }
    saveState();
    renderTournament();
}

function removePlayerFromTeam(playerId, teamId) {
    if (!canAssignPlayers()) { showToast('Sem permissão!'); return; }
    const team = getTeam(teamId);
    if (team) {
        team.players = team.players.filter(id => id !== playerId);
        // If the removed player was the designated goalkeeper, clear it
        if (team.designatedGoalkeeperId === playerId) {
            team.designatedGoalkeeperId = null;
        }
        saveState();
        renderTournament();
    }
}

function setTeamDesignatedGoalkeeper(teamId, playerId) {
    if (!canAssignPlayers()) { showToast('Sem permissão!'); return; }
    const team = getTeam(teamId);
    if (team) {
        team.designatedGoalkeeperId = playerId || null;
        saveState();
        renderTournament();
    }
}

function setMatchDurationMinutes(minutesValue) {
    if (!canCreateTournament()) { showToast('Sem permissão!'); return; }
    const t = state.currentTournament;
    if (!t || t.status !== 'setup') return;
    t.matchDurationMinutes = normalizeMatchDurationMinutes(minutesValue);
    saveState();
    renderTournament();
}

function canStartTournament() {
    const t = state.currentTournament;
    if (!t) return false;
    // Each team must have at least 1 player
    if (t.twoTeams && t.teams.some(team => team.players.length > MAX_PLAYERS_TWO_TEAMS)) return false;
    return t.teams.every(team => team.players.length >= 1);
}

function startTournament() {
    if (!canStartTournamentAction()) { showToast('Sem permissão!'); return; }
    if (!canStartTournament()) {
        showToast('Cada time precisa de pelo menos 1 jogador!');
        return;
    }
    const t = state.currentTournament;
    if (t.twoTeams) {
        // Dois times, jogo único: dispensa a escolha do Jogo 1
        selectMatch1Teams(t.teams[0].id, t.teams[1].id);
        switchView('matches');
        return;
    }
    t.status = 'scheduling';
    saveState();
    switchView('matches');
}

function renderTournament() {
    const container = document.getElementById('tournament-content');
    const t = state.currentTournament;

    if (!t) {
        container.innerHTML = `
            <div class="view-header">
                <h2>🏆 Torneio</h2>
                <p class="view-subtitle">${seasonTitleHtml()}</p>
            </div>
            <div class="empty-state">
                <div class="empty-state-icon">🏆</div>
                <div class="empty-state-text">Nenhum torneio ativo.<br>${canCreateTournament() ? 'Crie um novo para começar!' : 'Aguarde o admin criar um torneio.'}</div>
            </div>
            <br>
            ${canCreateTournament() ? `
            <button class="btn btn-gold btn-block btn-lg" onclick="createTournament()">
                🏆 Novo Torneio
            </button>
            <button class="btn btn-secondary btn-block" style="margin-top:8px;" onclick="createTournament(true)">
                🤝 Novo Torneio Amistoso
            </button>
            <button class="btn btn-secondary btn-block" style="margin-top:8px;" onclick="chooseTwoTeamsSeason()">
                ⚔️ Novo Torneio de 2 Times
            </button>` : ''}
            ${state.history.some(h => getTournamentSeasonId(h) === getCurrentSeasonId()) ? renderHistorySection() : ''}
        `;
        return;
    }

    if (t.status === 'setup') {
        renderTournamentSetup(container);
    } else {
        container.innerHTML = `
            <div class="view-header">
                <h2>🏆 Torneio em Andamento</h2>
                <p class="view-subtitle">${seasonTitleHtml()}</p>
            </div>
            <div class="notice notice-info">
                ⚽ O torneio está em andamento. Vá para <strong>Partidas</strong> para continuar.
            </div>
            <button class="btn btn-secondary btn-block" onclick="switchView('matches')">
                Ir para Partidas
            </button>
            ${renderTournamentSeasonToggle(t)}
            ${canResetTournament() ? `
            <div class="divider"></div>
            <button class="btn btn-danger btn-block btn-sm" onclick="confirmResetTournament()">
                Encerrar Torneio
            </button>
            <button class="btn btn-secondary btn-block btn-sm" onclick="confirmDeleteTournament()" style="margin-top:8px;">
                Excluir Torneio
            </button>` : ''}
        `;
    }
}

function seasonTitleHtml() {
    if (state.currentTournament?.seasonId === FRIENDLY_SEASON_ID) return '🤝 Amistoso (fora de temporada)';
    const active = getActiveSeason();
    return active ? `📅 ${esc(seasonName(active))}` : '📅 Sem temporada ativa';
}

function renderHistorySection() {
    return `
        <div class="divider"></div>
        <div class="stats-section">
            <h3>📜 Histórico</h3>
            ${state.history.filter(h => getTournamentSeasonId(h) === getCurrentSeasonId()).slice(-5).reverse().map(h => `
                <div class="card" style="padding:10px 14px;margin-bottom:6px;">
                    <small style="color:var(--text-muted)">${new Date(h.createdAt).toLocaleDateString('pt-BR')}</small>
                    <div style="font-weight:600;font-size:0.85rem;">
                        ${h.teams.map(t => t.name).join(' × ')}
                        ${h.status === 'finished' ? ' ✅' : ' ⚠️ Abandonado'}
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function confirmResetTournament() {
    showModal(`
        <div class="modal-title">⚠️ Encerrar Torneio?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Todos os dados do torneio atual serão salvos no histórico e um novo poderá ser criado.
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-danger" onclick="resetTournament();hideModal();renderTournament();">Encerrar</button>
        </div>
    `);
}

function renderTournamentSetup(container) {
    const t = state.currentTournament;
    const allAssigned = new Set();
    t.teams.forEach(team => team.players.forEach(pid => allAssigned.add(pid)));
    const unassigned = state.players.filter(p => !allAssigned.has(p.id));
    const canEdit = canAssignPlayers();
    const canChangeName = canChangeTeams();
    const matchDurationMinutes = normalizeMatchDurationMinutes(t.matchDurationMinutes);

    container.innerHTML = `
        <div class="view-header">
            <h2>🏆 Configurar Torneio</h2>
            <p class="view-subtitle">${seasonTitleHtml()} · ${t.twoTeams ? `Monte os 2 times (máx. ${MAX_PLAYERS_TWO_TEAMS} jogadores por time) · jogo único` : 'Monte os 3 times e distribua os jogadores'}</p>
        </div>

        ${canCreateTournament() ? `
            <div class="card" style="margin-bottom:12px;">
                <div style="font-size:0.85rem;font-weight:700;margin-bottom:6px;">⏱️ Tempo de cada jogo</div>
                <div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:8px;">
                    Defina a duração que será aplicada para todas as partidas deste torneio.
                </div>
                <select onchange="setMatchDurationMinutes(this.value)" style="width:100%;font-size:0.9rem;">
                    ${MATCH_DURATION_OPTIONS_MINUTES.map(minutes => `
                        <option value="${minutes}" ${minutes === matchDurationMinutes ? 'selected' : ''}>${minutes} minutos</option>
                    `).join('')}
                </select>
            </div>
        ` : `
            <div class="notice notice-info">
                ⏱️ Duração das partidas: <strong>${matchDurationMinutes} min</strong>
            </div>
        `}

        ${t.teams.map((team, i) => `
            <div class="card team-card" style="border-left-color:${team.color}">
                <div class="team-header">
                    ${team.imgRight ? `<img src="${team.imgRight}" alt="${esc(team.name)}" class="team-card-avatar">` : `<div class="team-color-dot" style="background:${team.color}"></div>`}
                    ${canChangeName ? `
                    <input type="text" class="team-name-input" value="${esc(team.name)}"
                        onchange="setTeamName('${team.id}', this.value)"
                        style="background:transparent;border:none;color:var(--text-primary);padding:4px;">
                    ` : `<span style="font-weight:600;">${esc(team.name)}</span>`}
                </div>
                ${canChangeName ? `
                <div class="team-preset-selector">
                    <span style="font-size:0.75rem;color:var(--text-muted);">Time:</span>
                    ${DEFAULT_TEAMS.map((dt, dtIdx) => `
                        <button class="team-preset-btn ${team.color === dt.hex ? 'active' : ''}"
                                style="border-color:${dt.hex}"
                                onclick="setTeamPreset('${team.id}', ${dtIdx})"
                                title="${dt.name}">
                            <img src="${dt.imgRight}" alt="${dt.name}" class="team-preset-img">
                        </button>
                    `).join('')}
                </div>
                <div class="color-options">
                    ${ALL_COLORS.map(c => `
                        <div class="color-option ${team.color === c.hex ? 'selected' : ''}"
                             style="background:${c.hex}"
                             onclick="setTeamColor('${team.id}', '${c.hex}')"
                             title="${c.name}"></div>
                    `).join('')}
                </div>` : ''}
                <div style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:6px;">
                    Jogadores (${team.players.length}):
                </div>
                <ul class="team-players-list">
                    ${team.players.length === 0 ? '<li style="color:var(--text-muted);font-style:italic;">Nenhum jogador</li>' : ''}
                    ${team.players.map(pid => `
                        <li>
                            <span>${esc(getPlayerName(pid))} ${team.designatedGoalkeeperId === pid ? '🧤' : ''}</span>
                            ${canEdit ? `<button class="btn-remove" onclick="removePlayerFromTeam('${pid}','${team.id}')" title="Remover">✕</button>` : ''}
                        </li>
                    `).join('')}
                </ul>
                ${canEdit && team.players.length > 0 ? `
                    <div style="margin-top:8px;">
                        <select onchange="setTeamDesignatedGoalkeeper('${team.id}', this.value)" style="font-size:0.85rem;width:100%;">
                            <option value="">🧤 Designar goleiro do time...</option>
                            ${team.players.map(pid => `
                                <option value="${pid}" ${team.designatedGoalkeeperId === pid ? 'selected' : ''}>
                                    🧤 ${esc(getPlayerName(pid))}
                                </option>
                            `).join('')}
                        </select>
                    </div>
                ` : ''}
                ${canEdit && (unassigned.length > 0 || team.players.length === 0) && !(t.twoTeams && team.players.length >= MAX_PLAYERS_TWO_TEAMS) ? `
                    <div style="margin-top:8px;">
                        <select onchange="if(this.value)assignPlayerToTeam(this.value,'${team.id}');this.value='';">
                            <option value="">+ Adicionar jogador...</option>
                            ${unassigned.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}
                        </select>
                    </div>
                ` : ''}
            </div>
        `).join('')}

        ${unassigned.length > 0 ? `
            <div class="notice notice-warning">
                ⚠️ ${unassigned.length} jogador${unassigned.length > 1 ? 'es' : ''} sem time:
                ${unassigned.map(p => p.name).join(', ')}
            </div>
        ` : ''}

        ${renderTournamentSeasonToggle(t)}
        ${canStartTournamentAction() ? `
        <button class="btn btn-primary btn-block btn-lg" onclick="startTournament()"
                ${canStartTournament() ? '' : 'disabled'}>
            ⚽ Iniciar Torneio
        </button>` : ''}
        ${canResetTournament() ? `
        <div class="divider"></div>
        <button class="btn btn-danger btn-block btn-sm" onclick="confirmResetTournament()">
            Cancelar Torneio
        </button>
        <button class="btn btn-secondary btn-block btn-sm" onclick="confirmDeleteTournament()" style="margin-top:8px;">
            Excluir Torneio
        </button>` : ''}
    `;
}

// ═══════════════════════════════════════════════════
// MATCH SCHEDULING & PLAY
// ═══════════════════════════════════════════════════

// Flag: when true, confirmGoalkeepers also finalizes the match
let _pendingFinalizeMatch = false;

function getCurrentMatchIndex() {
    const t = state.currentTournament;
    if (!t || !t.matches.length) return -1;
    const idx = t.matches.findIndex(m => m.status === 'in_progress');
    if (idx >= 0) return idx;
    return t.matches.findIndex(m => m.status === 'pending');
}

function startNextMatch() {
    const t = state.currentTournament;
    const idx = t.matches.findIndex(m => m.status === 'pending');
    if (idx >= 0) {
        t.matches[idx].status = 'in_progress';
        saveState();
    }
}

function selectMatch1Teams(homeId, awayId) {
    const t = state.currentTournament;
    const durationSeconds = getTournamentMatchDurationSeconds(t);
    t.match1Selection = { home: homeId, away: awayId };
    t.matches = [{
        round: 1,
        homeTeamId: homeId,
        awayTeamId: awayId,
        homeScore: 0,
        awayScore: 0,
        homeGoalkeeper: null,
        awayGoalkeeper: null,
        goals: [],
        status: 'in_progress',
        timerDuration: durationSeconds,
        timerRemaining: durationSeconds,
        timerRunning: false,
        timerStartedAt: null,
        timerBaseRemaining: null
    }];
    t.status = 'in_progress';
    saveState();
    renderMatches();
}

// ── Goal management ──

function toggleGoalExtraList(listId, buttonId, showLabel, hideLabel) {
    const list = document.getElementById(listId);
    const button = document.getElementById(buttonId);
    if (!list || !button) return;

    const isHidden = list.style.display === 'none' || !list.style.display;
    list.style.display = isHidden ? 'block' : 'none';
    button.textContent = isHidden ? hideLabel : showLabel;
}

function addGoalToMatch(teamId) {
    if (!canScoreGoals()) { showToast('Sem permissão!'); return; }
    const t = state.currentTournament;
    const idx = getCurrentMatchIndex();
    if (idx < 0) return;
    const match = t.matches[idx];
    if (match.status !== 'in_progress') return;

    const team = getTeam(teamId);
    if (!team) return;

    const opponentTeamId = teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
    const opponentTeam = getTeam(opponentTeamId);

    // Get goalkeeper for this team in this match
    const goalkeeperIdForTeam = teamId === match.homeTeamId ? match.homeGoalkeeper : match.awayGoalkeeper;
    const opponentGoalkeeperId = opponentTeamId === match.homeTeamId ? match.homeGoalkeeper : match.awayGoalkeeper;

    // Build player list with unique IDs to avoid duplicates
    const playerSet = new Set(team.players);
    if (goalkeeperIdForTeam && !playerSet.has(goalkeeperIdForTeam)) {
        playerSet.add(goalkeeperIdForTeam);
    }

    const opponentPlayerSet = new Set((opponentTeam && opponentTeam.players) ? opponentTeam.players : []);
    if (opponentGoalkeeperId && !opponentPlayerSet.has(opponentGoalkeeperId)) {
        opponentPlayerSet.add(opponentGoalkeeperId);
    }

    const substituteSet = new Set();
    t.teams.forEach(tournamentTeam => {
        if (tournamentTeam.id === teamId) return;
        (tournamentTeam.players || []).forEach(pid => substituteSet.add(pid));
    });

    const playersList = Array.from(playerSet).map(pid => {
        const isGoalkeeper = pid === goalkeeperIdForTeam;
        const playerName = getPlayerName(pid);
        return `
        <li onclick="recordGoalWithContext('${teamId}', '${pid}', false, '${teamId}')" style="${isGoalkeeper ? 'background:var(--bg-input);' : ''}">
            ${esc(playerName)} ${isGoalkeeper ? '🧤' : ''}
        </li>
    `}).join('');

    const ownGoalList = Array.from(opponentPlayerSet).map(pid => {
        const isGoalkeeper = pid === opponentGoalkeeperId;
        return `
        <li onclick="recordGoalWithContext('${teamId}', '${pid}', true, '${opponentTeamId}')" style="${isGoalkeeper ? 'background:var(--bg-input);' : ''}">
            ${esc(getPlayerName(pid))} ${isGoalkeeper ? '🧤' : ''}
        </li>
    `;
    }).join('');

    const substituteList = Array.from(substituteSet)
        .filter(pid => !playerSet.has(pid))
        .map(pid => {
            const sourceTeam = t.teams.find(tm => (tm.players || []).includes(pid));
            const sourceLabel = sourceTeam ? ` - ${esc(sourceTeam.name)}` : '';
            return `
        <li onclick="recordGoalWithContext('${teamId}', '${pid}', false, '${sourceTeam ? sourceTeam.id : ''}')">
            ${esc(getPlayerName(pid))}${sourceLabel}
        </li>
    `;
        }).join('');

    showModal(`
        <div class="modal-title">⚽ Quem marcou o gol?</div>
        <div style="text-align:center;margin-bottom:12px;">
            <span style="display:inline-flex;align-items:center;gap:6px;">
                <span class="score-team-color" style="background:${team.color}"></span>
                <strong>${esc(team.name)}</strong>
            </span>
        </div>
        <ul class="modal-player-list">${playersList}</ul>
        ${ownGoalList ? `
        <div style="margin-top:8px;">
            <button id="btn-toggle-own-goal" class="btn btn-secondary btn-sm" style="width:100%;" onclick="toggleGoalExtraList('list-own-goal', 'btn-toggle-own-goal', 'Gol contra (time adversário)', 'Ocultar gol contra')">Gol contra (time adversário)</button>
            <ul id="list-own-goal" class="modal-player-list" style="display:none;margin-top:8px;">${ownGoalList}</ul>
        </div>
        ` : ''}
        ${substituteList ? `
        <div style="margin-top:8px;">
            <button id="btn-toggle-substitute-goal" class="btn btn-secondary btn-sm" style="width:100%;" onclick="toggleGoalExtraList('list-substitute-goal', 'btn-toggle-substitute-goal', 'Jogador substituto (outros times)', 'Ocultar substitutos')">Jogador substituto (outros times)</button>
            <ul id="list-substitute-goal" class="modal-player-list" style="display:none;margin-top:8px;">${substituteList}</ul>
        </div>
        ` : ''}
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
        </div>
    `);
}

function recordGoalWithContext(teamId, playerId, isOwnGoal = false, sourceTeamId = '') {
    recordGoal(teamId, playerId, { isOwnGoal, sourceTeamId });
}

function recordGoal(teamId, playerId, options = {}) {
    const t = state.currentTournament;
    const idx = getCurrentMatchIndex();
    if (idx < 0) return;
    const match = t.matches[idx];

    const isOwnGoal = !!options.isOwnGoal;
    const sourceTeamId = options.sourceTeamId || null;

    match.goals.push({ teamId, playerId, isOwnGoal, sourceTeamId });
    if (teamId === match.homeTeamId) match.homeScore++;
    else match.awayScore++;

    saveState();
    hideModal();
    renderMatches();

    const scoringTeam = getTeam(teamId);
    const sourceTeam = sourceTeamId ? getTeam(sourceTeamId) : null;
    if (isOwnGoal) {
        showToast(`⚽ Gol contra! ${getPlayerName(playerId)} marcou para ${scoringTeam ? scoringTeam.name : 'o adversário'}`);
        return;
    }

    const substituteSuffix = sourceTeam && sourceTeam.id !== teamId
        ? ` (substituto de ${sourceTeam.name})`
        : '';
    showToast(`⚽ GOL! ${getPlayerName(playerId)}${substituteSuffix}`);
}

function removeGoal(matchIdx, goalIdx) {
    if (!canScoreGoals()) { showToast('Sem permissão!'); return; }
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match || match.status === 'finished') return;

    const goal = match.goals[goalIdx];
    if (goal.teamId === match.homeTeamId) {
        match.homeScore = Math.max(0, match.homeScore - 1);
    } else {
        match.awayScore = Math.max(0, match.awayScore - 1);
    }
    match.goals.splice(goalIdx, 1);
    saveState();
    renderMatches();
}

// ── Match Timer Management ──

function resumeMatchTimerIfNeeded() {
    const t = state.currentTournament;
    if (!t || !t.matches) return;
    
    // Find active match with running timer
    const activeMatch = t.matches.find(m => m.status === 'in_progress' && m.timerRunning);
    if (!activeMatch) return;
    
    const matchIdx = t.matches.indexOf(activeMatch);

    // Resume ticking using persisted wall-clock fields.
    startMatchTimer(matchIdx, true);
}

function getMatchClockRemaining(match) {
    const fallback = Number.isFinite(match.timerRemaining) ? match.timerRemaining : (match.timerDuration || 0);
    const base = Number.isFinite(match.timerBaseRemaining) ? match.timerBaseRemaining : fallback;

    if (!match.timerRunning || !match.timerStartedAt) {
        return Math.max(0, base);
    }

    const elapsed = Math.floor((Date.now() - match.timerStartedAt) / 1000);
    return Math.max(0, base - elapsed);
}

function startMatchTimer(matchIdx, keepExistingClock = false) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match || match.status !== 'in_progress') return;

    const fallback = Number.isFinite(match.timerRemaining) ? match.timerRemaining : (match.timerDuration || getTournamentMatchDurationSeconds(t));

    if (!keepExistingClock || !match.timerRunning || !match.timerStartedAt) {
        match.timerRunning = true;
        match.timerBaseRemaining = Number.isFinite(match.timerBaseRemaining) ? match.timerBaseRemaining : fallback;
        match.timerStartedAt = Date.now();
    } else {
        if (!Number.isFinite(match.timerBaseRemaining)) {
            match.timerBaseRemaining = fallback;
        }
    }

    saveState();

    // Clear any existing interval
    if (matchTimerInterval) clearInterval(matchTimerInterval);

    updateMatchTimer(matchIdx);

    // Start interval
    matchTimerInterval = setInterval(() => {
        updateMatchTimer(matchIdx);
    }, 1000);

    renderMatches();
}

function pauseMatchTimer(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match || match.status !== 'in_progress') return;

    match.timerRemaining = getMatchClockRemaining(match);
    match.timerRunning = false;
    match.timerStartedAt = null;
    match.timerBaseRemaining = null;
    
    if (matchTimerInterval) {
        clearInterval(matchTimerInterval);
        matchTimerInterval = null;
    }

    saveState();
    renderMatches();
}

function updateMatchTimer(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match || match.status !== 'in_progress' || !match.timerRunning) return;

    const remaining = getMatchClockRemaining(match);
    if (remaining !== match.timerRemaining) {
        match.timerRemaining = remaining;
        saveState();
    }

    // Update UI without full re-render
    const timerDisplay = document.getElementById('match-timer-display');
    if (timerDisplay) {
        const minutes = Math.floor(match.timerRemaining / 60);
        const seconds = match.timerRemaining % 60;
        timerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        
        // Warning colors
        if (match.timerRemaining <= 60) {
            timerDisplay.style.color = 'var(--danger)';
        } else if (match.timerRemaining <= 180) {
            timerDisplay.style.color = 'var(--warning)';
        }
    }

    if (match.timerRemaining === 0) {
        // Timer finished - stop only because it hit zero.
        match.timerRunning = false;
        match.timerStartedAt = null;
        match.timerBaseRemaining = null;
        if (matchTimerInterval) {
            clearInterval(matchTimerInterval);
            matchTimerInterval = null;
        }
        saveState();
        renderMatches();
        playWhistleSound();
        showToast('⏱️ Tempo esgotado!');
    }
}

function resetMatchTimer(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match) return;

    match.timerRemaining = match.timerDuration || getTournamentMatchDurationSeconds(t);
    match.timerRunning = false;
    match.timerStartedAt = null;
    match.timerBaseRemaining = null;
    
    if (matchTimerInterval) {
        clearInterval(matchTimerInterval);
        matchTimerInterval = null;
    }

    saveState();
    renderMatches();
}

function resetMatchForReplay(match, status = 'pending') {
    const durationSeconds = getTournamentMatchDurationSeconds(state.currentTournament);
    match.homeScore = 0;
    match.awayScore = 0;
    match.homeGoalkeeper = null;
    match.awayGoalkeeper = null;
    match.goals = [];
    match.status = status;
    match.timerDuration = durationSeconds;
    match.timerRemaining = durationSeconds;
    match.timerRunning = false;
    match.timerStartedAt = null;
    match.timerBaseRemaining = null;
}

function playWhistleSound() {
    // Create audio context and generate realistic referee whistle sound
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const now = audioContext.currentTime;
        const duration = 2.2; // 2.2 seconds total
        
        // Main whistle tone (1900 Hz)
        const osc1 = audioContext.createOscillator();
        const gain1 = audioContext.createGain();
        osc1.connect(gain1);
        gain1.connect(audioContext.destination);
        osc1.frequency.value = 1900;
        osc1.type = 'sine';
        
        // Volume envelope: fade in/out with sustain
        gain1.gain.setValueAtTime(0, now);
        gain1.gain.linearRampToValueAtTime(0.6, now + 0.1);
        gain1.gain.linearRampToValueAtTime(0.5, now + 1.0);
        gain1.gain.linearRampToValueAtTime(0.7, now + 1.5);
        gain1.gain.linearRampToValueAtTime(0, now + duration);
        
        osc1.start(now);
        osc1.stop(now + duration);
        
        // Second harmonic (2800 Hz) for richer tone
        const osc2 = audioContext.createOscillator();
        const gain2 = audioContext.createGain();
        osc2.connect(gain2);
        gain2.connect(audioContext.destination);
        osc2.frequency.value = 2800;
        osc2.type = 'triangle';
        
        gain2.gain.setValueAtTime(0, now);
        gain2.gain.linearRampToValueAtTime(0.3, now + 0.1);
        gain2.gain.linearRampToValueAtTime(0.25, now + 1.0);
        gain2.gain.linearRampToValueAtTime(0.35, now + 1.5);
        gain2.gain.linearRampToValueAtTime(0, now + duration);
        
        osc2.start(now);
        osc2.stop(now + duration);
        
        // Frequency modulation for realistic whistle variation
        const lfo = audioContext.createOscillator();
        const lfoGain = audioContext.createGain();
        lfo.connect(lfoGain);
        lfoGain.connect(osc1.frequency);
        lfo.frequency.value = 4; // LFO at 4 Hz for natural variation
        lfoGain.gain.value = 50; // Frequency swing of ±50 Hz
        
        lfo.start(now);
        lfo.stop(now + duration);
    } catch (e) {
        console.error('Erro ao tocar som:', e);
    }
}

// ── Goalkeeper management ──

function showGoalkeeperModal(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    const homeTeam = getTeam(match.homeTeamId);
    const awayTeam = getTeam(match.awayTeamId);

    // Sort players: first goalkeepers (isGoalkeeper: true), then others
    const allPlayers = [...state.players].sort((a, b) => {
        if (a.isGoalkeeper !== b.isGoalkeeper) return b.isGoalkeeper ? 1 : -1;
        return a.name.localeCompare(b.name);
    });

    // Helper function to build options for a team
    const buildGoalkeeperOptions = (team, currentGoalkeeperValue) => {
        const teamGoalkeepers = allPlayers.filter(p => team.players.includes(p.id) && p.isGoalkeeper);
        const otherTeamPlayers = allPlayers.filter(p => team.players.includes(p.id) && !p.isGoalkeeper);
        
        let html = '';
        
        // Team goalkeepers (marked as such and in the team)
        if (teamGoalkeepers.length > 0) {
            html += `<optgroup label="🧤 Goleiros do Time">`;
            teamGoalkeepers.forEach(p => {
                html += `<option value="${p.id}" ${currentGoalkeeperValue === p.id ? 'selected' : ''}>${esc(p.name)} 🧤</option>`;
            });
            html += `</optgroup>`;
        }
        
        // Other team players (as fallback)
        if (otherTeamPlayers.length > 0) {
            html += `<optgroup label="Outros Jogadores do Time">`;
            otherTeamPlayers.forEach(p => {
                html += `<option value="${p.id}" ${currentGoalkeeperValue === p.id ? 'selected' : ''}>${esc(p.name)}</option>`;
            });
            html += `</optgroup>`;
        }
        
        // All other players (from other teams or not assigned)
        const otherPlayers = allPlayers.filter(p => !team.players.includes(p.id));
        if (otherPlayers.length > 0) {
            html += `<optgroup label="Outros Jogadores">`;
            otherPlayers.forEach(p => {
                html += `<option value="${p.id}" ${currentGoalkeeperValue === p.id ? 'selected' : ''}>${esc(p.name)}${p.isGoalkeeper ? ' 🧤' : ''}</option>`;
            });
            html += `</optgroup>`;
        }
        
        return html;
    };

    // Pre-select with designated goalkeeper or current value
    const homeGoalkeeperValue = match.homeGoalkeeper !== null ? match.homeGoalkeeper : homeTeam.designatedGoalkeeperId;
    const awayGoalkeeperValue = match.awayGoalkeeper !== null ? match.awayGoalkeeper : awayTeam.designatedGoalkeeperId;

    const homeOptions = buildGoalkeeperOptions(homeTeam, homeGoalkeeperValue);
    const awayOptions = buildGoalkeeperOptions(awayTeam, awayGoalkeeperValue);

    const totalGoalkeepers = state.players.filter(p => p.isGoalkeeper).length;
    const showSwapAlert = totalGoalkeepers === 2 && match.round >= 5;

    showModal(`
        <div class="modal-title">🧤 Goleiros da Partida</div>
        <p style="text-align:center;color:var(--text-secondary);font-size:0.85rem;margin-bottom:16px;">
            Informe o goleiro de cada time para esta partida
        </p>
        ${showSwapAlert ? `<div style="background:#fff3cd;border:1px solid #ffc107;border-radius:6px;padding:10px 14px;margin-bottom:14px;color:#856404;font-size:0.85rem;text-align:center;">⚠️ Atenção: considere inverter os goleiros para equilibrar as partidas!</div>` : ''}
        <div class="modal-gk-section">
            <div class="gk-team-label">
                <span class="score-team-color" style="background:${homeTeam.color}"></span>
                ${esc(homeTeam.name)}
            </div>
            <select id="gk-home-select">
                <option value="">Selecione o goleiro...</option>
                ${homeOptions}
            </select>
        </div>
        <div class="modal-gk-section">
            <div class="gk-team-label">
                <span class="score-team-color" style="background:${awayTeam.color}"></span>
                ${esc(awayTeam.name)}
            </div>
            <select id="gk-away-select">
                <option value="">Selecione o goleiro...</option>
                ${awayOptions}
            </select>
        </div>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal();_pendingFinalizeMatch=false;">Cancelar</button>
            <button class="btn btn-primary" onclick="confirmGoalkeepers(${matchIdx})">Confirmar</button>
        </div>
    `);
}

function confirmGoalkeepers(matchIdx) {
    const homeSelect = document.getElementById('gk-home-select');
    const awaySelect = document.getElementById('gk-away-select');

    if (!homeSelect.value || !awaySelect.value) {
        showToast('Selecione o goleiro de ambos os times!');
        return;
    }

    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    match.homeGoalkeeper = homeSelect.value;
    match.awayGoalkeeper = awaySelect.value;
    saveState();
    hideModal();

    if (_pendingFinalizeMatch) {
        _pendingFinalizeMatch = false;
        finalizeMatch(matchIdx);
    } else {
        showToast('🧤 Goleiros definidos!');
        renderMatches();
    }
}

// ── Match end flow ──

function confirmEndMatch(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match || match.status !== 'in_progress') return;

    const homeTeam = getTeam(match.homeTeamId);
    const awayTeam = getTeam(match.awayTeamId);

    showModal(`
        <div class="modal-title">⚠️ Encerrar Partida?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Confirme o encerramento da partida:
        </p>
        <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:1.2rem;font-weight:700;margin-bottom:8px;">
                <span style="color:${homeTeam.color}">${esc(homeTeam.name)}</span>
                <span style="margin:0 8px;">${match.homeScore} × ${match.awayScore}</span>
                <span style="color:${awayTeam.color}">${esc(awayTeam.name)}</span>
            </div>
            <small style="color:var(--text-muted);">Jogo ${match.round} de ${getTotalRounds(state.currentTournament)}</small>
        </div>
        <p style="text-align:center;color:var(--text-secondary);font-size:0.85rem;">
            Após encerrar, somente o Admin Geral poderá reabrir esta partida para editar o placar.
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="hideModal();endMatch(${matchIdx})">Confirmar e Encerrar</button>
        </div>
    `);
}

function confirmReopenFinishedMatch(matchIdx) {
    if (!canEditFinishedMatches()) { showToast('Sem permissão!'); return; }

    const tournament = state.currentTournament;
    const match = tournament?.matches?.[matchIdx];
    if (!match || match.status !== 'finished') return;

    const futureMatchesCount = Math.max(0, tournament.matches.length - matchIdx - 1);
    const description = matchIdx === 0
        ? `O Jogo 1 será reaberto e os jogos seguintes serão reiniciados para refazer o chaveamento do torneio.`
        : futureMatchesCount > 0
            ? `O Jogo ${match.round} será reaberto e ${futureMatchesCount === 1 ? 'o jogo seguinte será reiniciado' : `os ${futureMatchesCount} jogos seguintes serão reiniciados`}.`
            : `O Jogo ${match.round} será reaberto para edição do placar.`;

    showModal(`
        <div class="modal-title">✏️ Alterar Resultado?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            ${description}
        </p>
        <p style="text-align:center;color:var(--text-muted);font-size:0.82rem;margin-bottom:16px;">
            Depois disso, ajuste gols e goleiros normalmente e encerre a partida novamente.
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="hideModal();reopenFinishedMatch(${matchIdx})">Confirmar</button>
        </div>
    `);
}

function reopenFinishedMatch(matchIdx) {
    if (!canEditFinishedMatches()) { showToast('Sem permissão!'); return; }

    const tournament = state.currentTournament;
    const match = tournament?.matches?.[matchIdx];
    if (!match || match.status !== 'finished') return;

    if (matchTimerInterval) {
        clearInterval(matchTimerInterval);
        matchTimerInterval = null;
    }

    if (matchIdx === 0) {
        const reopenedMatch = JSON.parse(JSON.stringify(match));
        reopenedMatch.status = 'in_progress';
        reopenedMatch.timerDuration = reopenedMatch.timerDuration || getTournamentMatchDurationSeconds(tournament);
        reopenedMatch.timerRemaining = reopenedMatch.timerDuration;
        reopenedMatch.timerRunning = false;
        reopenedMatch.timerStartedAt = null;

        tournament.matches = [reopenedMatch];
        tournament.match1Selection = { home: reopenedMatch.homeTeamId, away: reopenedMatch.awayTeamId };
        tournament.stayTeam = null;
        tournament.leavingTeam = null;
        tournament.restingTeam = null;
        tournament.scheduleGenerated = false;
    } else {
        tournament.matches.forEach((item, idx) => {
            if (idx < matchIdx) return;
            if (idx === matchIdx) {
                item.status = 'in_progress';
                item.timerDuration = item.timerDuration || getTournamentMatchDurationSeconds(tournament);
                item.timerRemaining = item.timerDuration;
                item.timerRunning = false;
                item.timerStartedAt = null;
                return;
            }
            resetMatchForReplay(item, 'pending');
        });
    }

    tournament.status = 'in_progress';
    removeTournamentHistory(tournament.id);
    saveState();
    switchView('matches');
    showToast('✏️ Partida reaberta. Ajuste o resultado e encerre novamente.');
}

function endMatch(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    if (!match || match.status !== 'in_progress') return;

    if (!match.homeGoalkeeper || !match.awayGoalkeeper) {
        _pendingFinalizeMatch = true;
        showGoalkeeperModal(matchIdx);
        return;
    }

    finalizeMatch(matchIdx);
}

function finalizeMatch(matchIdx) {
    const t = state.currentTournament;
    const match = t.matches[matchIdx];
    match.status = 'finished';
    saveState();

    // After match 1: determine who stays (only if schedule not yet generated)
    if (matchIdx === 0 && !t.scheduleGenerated && !t.twoTeams) {
        if (match.homeScore > match.awayScore) {
            handleMatch1Result(match.homeTeamId, match.awayTeamId);
            return;
        } else if (match.awayScore > match.homeScore) {
            handleMatch1Result(match.awayTeamId, match.homeTeamId);
            return;
        } else {
            showStayChoiceModal(match);
            return;
        }
    }

    // Check if tournament is finished
    if (t.matches.every(m => m.status === 'finished')) {
        t.status = 'finished';
        // Save finished tournament to history with champion info
        syncTournamentHistory(t);
        saveState();
        renderMatches();
        setTimeout(() => showChampionScreen(), 800);
        return;
    }

    startNextMatch();
    saveState();
    renderMatches();
}

/**
 * Saves a finished tournament snapshot to history,
 * including champion info and player name snapshots.
 */
function saveTournamentToHistory(tournament) {
    syncTournamentHistory(tournament);
}

// ── Schedule generation after match 1 result ──

function handleMatch1Result(stayTeamId, leaveTeamId) {
    const t = state.currentTournament;
    const durationSeconds = getTournamentMatchDurationSeconds(t);

    // Save match 1 data before regenerating schedule
    const match1Data = { ...t.matches[0], goals: [...t.matches[0].goals] };

    const allIds = t.teams.map(x => x.id);
    const restingId = allIds.find(id => id !== match1Data.homeTeamId && id !== match1Data.awayTeamId);

    t.stayTeam = stayTeamId;
    t.leavingTeam = leaveTeamId;
    t.restingTeam = restingId;

    // Resting cycle: [C (rested match1), L (left match1), S (stayed match1&2)]
    const restCycle = [restingId, leaveTeamId, stayTeamId];

    // Generate all 9 matches
    t.matches = [];
    for (let round = 0; round < TOTAL_ROUNDS; round++) {
        const resting = restCycle[round % 3];
        const playing = allIds.filter(id => id !== resting);
        t.matches.push({
            round: round + 1,
            homeTeamId: playing[0],
            awayTeamId: playing[1],
            homeScore: 0,
            awayScore: 0,
            homeGoalkeeper: null,
            awayGoalkeeper: null,
            goals: [],
            status: 'pending',
            timerDuration: durationSeconds,
            timerRemaining: durationSeconds,
            timerRunning: false,
            timerStartedAt: null,
            timerBaseRemaining: null
        });
    }

    // Restore match 1 actual data
    t.matches[0] = {
        ...t.matches[0],
        ...match1Data,
        status: 'finished',
        homeTeamId: match1Data.homeTeamId,
        awayTeamId: match1Data.awayTeamId,
    };

    // Start match 2
    t.matches[1].status = 'in_progress';
    t.scheduleGenerated = true;
    saveState();
    renderMatches();
}

function showStayChoiceModal(match) {
    const homeTeam = getTeam(match.homeTeamId);
    const awayTeam = getTeam(match.awayTeamId);

    showModal(`
        <div class="modal-title">🤝 Empate!</div>
        <p style="text-align:center;color:var(--text-secondary);font-size:0.85rem;margin-bottom:16px;">
            Qual time fica na quadra para o próximo jogo?
        </p>
        <ul class="modal-player-list">
            <li onclick="chooseStayTeam('${match.homeTeamId}', '${match.awayTeamId}')">
                <span class="score-team-color" style="background:${homeTeam.color};display:inline-block;margin-right:6px;"></span>
                ${esc(homeTeam.name)}
            </li>
            <li onclick="chooseStayTeam('${match.awayTeamId}', '${match.homeTeamId}')">
                <span class="score-team-color" style="background:${awayTeam.color};display:inline-block;margin-right:6px;"></span>
                ${esc(awayTeam.name)}
            </li>
        </ul>
    `);
}

function chooseStayTeam(stayId, leaveId) {
    hideModal();
    handleMatch1Result(stayId, leaveId);
}

// ═══════════════════════════════════════════════════
// RENDER MATCHES
// ═══════════════════════════════════════════════════
function renderMatches() {
    const container = document.getElementById('matches-content');
    const t = state.currentTournament;

    if (!t) {
        container.innerHTML = `
            <div class="view-header"><h2>⚽ Partidas</h2></div>
            <div class="empty-state">
                <div class="empty-state-icon">⚽</div>
                <div class="empty-state-text">Nenhum torneio ativo.<br>Crie um torneio primeiro!</div>
            </div>
        `;
        return;
    }

    if (t.status === 'setup') {
        container.innerHTML = `
            <div class="view-header"><h2>⚽ Partidas</h2></div>
            <div class="notice notice-info">
                Configure os times na aba <strong>Torneio</strong> primeiro.
            </div>
        `;
        return;
    }

    // Scheduling phase: select teams for match 1
    if (t.status === 'scheduling' || (t.status === 'in_progress' && t.matches.length === 0)) {
        if (canStartTournamentAction()) {
            renderMatch1Selection(container);
        } else {
            container.innerHTML = `
                <div class="view-header"><h2>⚽ Partidas</h2></div>
                <div class="notice notice-info">
                    Aguardando o capitão ou admin definir o primeiro jogo.
                </div>`;
        }
        return;
    }

    // Active tournament with matches
    const currentIdx = getCurrentMatchIndex();
    const currentMatch = currentIdx >= 0 ? t.matches[currentIdx] : null;

    let html = `<div class="view-header"><h2>⚽ Partidas</h2></div>`;

    // Current match scoreboard
    if (currentMatch && currentMatch.status === 'in_progress') {
        html += renderActiveMatch(currentMatch, currentIdx);
    } else if (t.status === 'finished') {
        html += `
            <div class="notice notice-success">
                🏆 Torneio finalizado! Veja a classificação na aba <strong>Tabela</strong>.
            </div>
            <button class="btn btn-gold btn-block" onclick="showChampionScreen()">
                🏆 Ver Campeão
            </button>
            <div class="divider"></div>
        `;
    }

    // Match schedule / history
    html += renderMatchList();

    container.innerHTML = html;
}

function renderMatch1Selection(container) {
    const t = state.currentTournament;
    let selectedTeams = [];

    container.innerHTML = `
        <div class="view-header">
            <h2>⚽ Jogo 1 — Escolha os Times</h2>
            <p class="view-subtitle">Selecione os 2 times que jogam primeiro (os que chegaram antes na quadra)</p>
        </div>
        <div class="match-select">
            <div class="team-select-grid" id="team-select-grid">
                ${t.teams.map(team => `
                    <button class="team-select-btn" data-team-id="${team.id}" onclick="toggleMatch1Team('${team.id}')">
                        ${team.imgRight ? `<img src="${team.imgRight}" alt="${esc(team.name)}" class="team-select-img">` : `<span class="team-color-indicator" style="background:${team.color}"></span>`}
                        ${esc(team.name)}
                    </button>
                `).join('')}
            </div>
            <button class="btn btn-primary btn-block btn-lg" id="btn-confirm-match1" onclick="confirmMatch1()" disabled>
                Confirmar e Iniciar Jogo 1
            </button>
        </div>
    `;
}

// Track match 1 selection
let match1SelectedTeams = [];

function toggleMatch1Team(teamId) {
    const idx = match1SelectedTeams.indexOf(teamId);
    if (idx >= 0) {
        match1SelectedTeams.splice(idx, 1);
    } else {
        if (match1SelectedTeams.length >= 2) {
            match1SelectedTeams.shift();
        }
        match1SelectedTeams.push(teamId);
    }

    // Update UI
    document.querySelectorAll('.team-select-btn').forEach(btn => {
        btn.classList.toggle('selected', match1SelectedTeams.includes(btn.dataset.teamId));
    });

    const confirmBtn = document.getElementById('btn-confirm-match1');
    if (confirmBtn) {
        confirmBtn.disabled = match1SelectedTeams.length !== 2;
    }
}

function confirmMatch1() {
    if (match1SelectedTeams.length !== 2) return;
    selectMatch1Teams(match1SelectedTeams[0], match1SelectedTeams[1]);
    match1SelectedTeams = [];
}

function renderActiveMatch(match, idx) {
    const homeTeam = getTeam(match.homeTeamId);
    const awayTeam = getTeam(match.awayTeamId);
    const t = state.currentTournament;

    // Find resting team
    const playingIds = [match.homeTeamId, match.awayTeamId];
    const restingTeam = t.teams.find(team => !playingIds.includes(team.id));

    let html = `
        <div class="scoreboard">
            <div class="match-label">Jogo ${match.round} de ${getTotalRounds(t)}</div>
            <span class="match-status-badge badge-live">🔴 AO VIVO</span>

            <div class="score-display">
                <div class="score-team">
                    ${homeTeam.imgLeft ? `<img src="${homeTeam.imgLeft}" alt="${esc(homeTeam.name)}" class="score-team-img">` : ''}
                    <div class="score-team-name">
                        <span class="score-team-color" style="background:${homeTeam.color}"></span>
                        ${esc(homeTeam.name)}
                    </div>
                    <div class="score-number">${match.homeScore}</div>
                    ${canScoreGoals() ? `
                    <button class="btn-goal" style="background:${homeTeam.color};color:${getContrastColor(homeTeam.color)}"
                            onclick="addGoalToMatch('${match.homeTeamId}')">
                        ⚽ GOL
                    </button>` : ''}
                </div>

                <div class="score-vs">×</div>

                <div class="score-team">
                    ${awayTeam.imgRight ? `<img src="${awayTeam.imgRight}" alt="${esc(awayTeam.name)}" class="score-team-img">` : ''}
                    <div class="score-team-name">
                        <span class="score-team-color" style="background:${awayTeam.color}"></span>
                        ${esc(awayTeam.name)}
                    </div>
                    <div class="score-number">${match.awayScore}</div>
                    ${canScoreGoals() ? `
                    <button class="btn-goal" style="background:${awayTeam.color};color:${getContrastColor(awayTeam.color)}"
                            onclick="addGoalToMatch('${match.awayTeamId}')">
                        ⚽ GOL
                    </button>` : ''}
                </div>
            </div>

            ${restingTeam ? `<div class="score-resting">🪑 Descansando: ${esc(restingTeam.name)}</div>` : ''}
    `;

    // Goals list
    if (match.goals.length > 0) {
        let runningHome = 0, runningAway = 0;
        html += `<div class="goals-list"><div class="goals-list-title">Gols</div>`;
        match.goals.forEach((goal, gIdx) => {
            if (goal.teamId === match.homeTeamId) runningHome++;
            else runningAway++;
            const scoreStr = `${runningHome}-${runningAway}`;
            const team = getTeam(goal.teamId);
            const sourceTeam = goal.sourceTeamId ? getTeam(goal.sourceTeamId) : null;
            const ownGoalTag = goal.isOwnGoal ? ' (contra)' : '';
            const substituteTag = !goal.isOwnGoal && sourceTeam && sourceTeam.id !== goal.teamId
                ? ` - substituto de ${esc(sourceTeam.name)}`
                : '';
            html += `
                <div class="goal-item">
                    <span class="goal-icon">⚽</span>
                    <span class="goal-score">${scoreStr}</span>
                    <span class="goal-player">${esc(getPlayerName(goal.playerId))}${ownGoalTag}${substituteTag}</span>
                    <span class="goal-team" style="color:${team.color}">${esc(team.name)}</span>
                    ${canScoreGoals() ? `<button class="btn-remove-goal" onclick="removeGoal(${idx}, ${gIdx})" title="Remover gol">✕</button>` : ''}
                </div>`;
        });
        html += `</div>`;
    }

    // Goalkeeper info
    html += `<div style="margin-top:12px;display:flex;gap:10px;justify-content:center;font-size:0.8rem;">`;
    if (match.homeGoalkeeper) {
        html += `<span style="color:var(--text-secondary)">🧤 ${esc(homeTeam.name)}: <strong>${esc(getPlayerName(match.homeGoalkeeper))}</strong></span>`;
    }
    if (match.awayGoalkeeper) {
        html += `<span style="color:var(--text-secondary)">🧤 ${esc(awayTeam.name)}: <strong>${esc(getPlayerName(match.awayGoalkeeper))}</strong></span>`;
    }
    html += `</div>`;

    // Match Timer
    const minutes = Math.floor(match.timerRemaining / 60);
    const seconds = match.timerRemaining % 60;
    const timerDisplay = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    const timerClass = match.timerRemaining <= 60 ? 'timer-danger' : match.timerRemaining <= 180 ? 'timer-warning' : '';
    
    html += `
        <div style="margin-top:16px;text-align:center;">
            <div style="font-size:0.9rem;color:var(--text-secondary);margin-bottom:4px;">⏱️ Tempo de Partida</div>
            <div id="match-timer-display" style="font-size:2.5rem;font-weight:bold;margin:8px 0;" class="${timerClass}">
                ${timerDisplay}
            </div>
            <div style="display:flex;gap:8px;justify-content:center;margin-top:8px;">
                ${!match.timerRunning ? `
                    <button class="btn btn-success btn-sm" onclick="startMatchTimer(${idx})">
                        ▶️ ${match.timerRemaining === match.timerDuration ? 'Iniciar' : 'Retomar'}
                    </button>
                ` : `
                    <button class="btn btn-warning btn-sm" onclick="pauseMatchTimer(${idx})">
                        ⏸️ Pausar
                    </button>
                `}
                ${match.timerRemaining !== match.timerDuration ? `
                    <button class="btn btn-secondary btn-sm" onclick="resetMatchTimer(${idx})">
                        🔄 Resetar
                    </button>
                ` : ''}
            </div>
        </div>
    `;

    // End match button
    html += `
            <div style="margin-top:16px;display:flex;gap:8px;justify-content:center;">
                ${canSetGoalkeepers() ? `<button class="btn btn-secondary btn-sm" onclick="showGoalkeeperModal(${idx})">
                    🧤 Definir Goleiros
                </button>` : ''}
                ${canEndMatch() ? `<button class="btn btn-primary" onclick="confirmEndMatch(${idx})">
                    Encerrar Partida
                </button>` : ''}
            </div>
        </div>
    `;

    return html;
}

function renderMatchList() {
    const t = state.currentTournament;
    if (!t || !t.matches.length) return '';

    let html = `<div class="match-history"><div class="match-history-title">📋 Tabela de Jogos</div>`;

    t.matches.forEach((match, idx) => {
        const homeTeam = getTeam(match.homeTeamId);
        const awayTeam = getTeam(match.awayTeamId);
        const isCurrent = match.status === 'in_progress';
        const isFinished = match.status === 'finished';

        let winnerSide = null;
        if (isFinished) {
            if (match.homeScore > match.awayScore) winnerSide = 'home';
            else if (match.awayScore > match.homeScore) winnerSide = 'away';
        }

        html += `
            <div class="match-history-item ${isCurrent ? 'current' : ''}">
                <span class="mh-round">${match.round}</span>
                <div class="mh-teams">
                    <span class="mh-team-name mh-home ${winnerSide === 'home' ? 'mh-winner' : ''}"
                          style="${winnerSide === 'home' ? 'color:var(--accent)' : ''}">
                        ${homeTeam.imgLeft ? `<img src="${homeTeam.imgLeft}" alt="" class="mh-team-img">` : `<span class="score-team-color" style="background:${homeTeam.color};display:inline-block;vertical-align:middle;margin-right:4px;"></span>`}
                        ${esc(homeTeam.name)}
                    </span>
                    <span class="mh-score">
                        ${isFinished ? `${match.homeScore} × ${match.awayScore}` : (isCurrent ? `${match.homeScore} × ${match.awayScore}` : '– × –')}
                    </span>
                    <span class="mh-team-name mh-away ${winnerSide === 'away' ? 'mh-winner' : ''}"
                          style="${winnerSide === 'away' ? 'color:var(--accent)' : ''}">
                        ${esc(awayTeam.name)}
                        ${awayTeam.imgRight ? `<img src="${awayTeam.imgRight}" alt="" class="mh-team-img">` : `<span class="score-team-color" style="background:${awayTeam.color};display:inline-block;vertical-align:middle;margin-left:4px;"></span>`}
                    </span>
                </div>
                ${isFinished && canEditFinishedMatches() ? `
                    <div style="margin-top:8px;display:flex;justify-content:flex-end;">
                        <button class="btn btn-secondary btn-sm" onclick="confirmReopenFinishedMatch(${idx})">
                            Alterar Resultado
                        </button>
                    </div>
                ` : ''}
            </div>`;
    });

    html += `</div>`;
    return html;
}

// ═══════════════════════════════════════════════════
// STANDINGS
// ═══════════════════════════════════════════════════
function calculateStandings() {
    const t = state.currentTournament;
    if (!t) return [];
    return calculateStandingsForTournament(t);
}

/**
 * Generic standings calculator — works on any tournament object.
 */
function calculateStandingsForTournament(t) {
    if (!t) return [];

    const standings = {};
    t.teams.forEach(team => {
        standings[team.id] = {
            teamId: team.id,
            name: team.name,
            color: team.color,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            gf: 0,
            ga: 0,
            gd: 0,
            pts: 0
        };
    });

    t.matches.filter(m => m.status === 'finished').forEach(match => {
        const home = standings[match.homeTeamId];
        const away = standings[match.awayTeamId];

        home.played++;
        away.played++;
        home.gf += match.homeScore;
        home.ga += match.awayScore;
        away.gf += match.awayScore;
        away.ga += match.homeScore;

        if (match.homeScore > match.awayScore) {
            home.won++; home.pts += WIN_PTS;
            away.lost++;
        } else if (match.awayScore > match.homeScore) {
            away.won++; away.pts += WIN_PTS;
            home.lost++;
        } else {
            home.drawn++; home.pts += DRAW_PTS;
            away.drawn++; away.pts += DRAW_PTS;
        }

        home.gd = home.gf - home.ga;
        away.gd = away.gf - away.ga;
    });

    // Sort with tiebreakers
    let arr = Object.values(standings);
    arr.sort((a, b) => {
        // 1. Points
        if (b.pts !== a.pts) return b.pts - a.pts;

        // 2. Head-to-head
        const h2h = getHeadToHeadForTournament(t, a.teamId, b.teamId);
        if (h2h.aPts !== h2h.bPts) return h2h.bPts - h2h.aPts;

        // 3. Goal difference
        if (b.gd !== a.gd) return b.gd - a.gd;

        // 4. Goals scored
        return b.gf - a.gf;
    });

    return arr;
}

function getHeadToHead(teamAId, teamBId) {
    return getHeadToHeadForTournament(state.currentTournament, teamAId, teamBId);
}

function getHeadToHeadForTournament(t, teamAId, teamBId) {
    let aPts = 0, bPts = 0, aGf = 0, aGa = 0;

    t.matches.filter(m => m.status === 'finished').forEach(match => {
        const isH2H = (match.homeTeamId === teamAId && match.awayTeamId === teamBId) ||
                       (match.homeTeamId === teamBId && match.awayTeamId === teamAId);
        if (!isH2H) return;

        let aScore, bScore;
        if (match.homeTeamId === teamAId) {
            aScore = match.homeScore;
            bScore = match.awayScore;
        } else {
            aScore = match.awayScore;
            bScore = match.homeScore;
        }

        aGf += aScore;
        aGa += bScore;

        if (aScore > bScore) aPts += WIN_PTS;
        else if (bScore > aScore) bPts += WIN_PTS;
        else { aPts += DRAW_PTS; bPts += DRAW_PTS; }
    });

    return { aPts, bPts, aGf, aGa };
}

function renderStandings() {
    const container = document.getElementById('standings-content');
    const t = state.currentTournament;

    if (!t || t.matches.filter(m => m.status === 'finished').length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📊</div>
                <div class="empty-state-text">Nenhum jogo finalizado ainda.</div>
            </div>`;
        return;
    }

    const standings = calculateStandings();

    let html = `
        <div class="standings-table-wrapper">
            <table class="standings-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Time</th>
                        <th>J</th>
                        <th>V</th>
                        <th>E</th>
                        <th>D</th>
                        <th>GF</th>
                        <th>GC</th>
                        <th>SG</th>
                        <th>PTS</th>
                    </tr>
                </thead>
                <tbody>
    `;

    standings.forEach((s, i) => {
        html += `
            <tr>
                <td><span class="pos-badge pos-${i + 1}">${i + 1}</span></td>
                <td>
                    <span style="display:inline-flex;align-items:center;gap:6px;">
                        <span class="score-team-color" style="background:${s.color}"></span>
                        ${esc(s.name)}
                    </span>
                </td>
                <td>${s.played}</td>
                <td>${s.won}</td>
                <td>${s.drawn}</td>
                <td>${s.lost}</td>
                <td>${s.gf}</td>
                <td>${s.ga}</td>
                <td>${s.gd > 0 ? '+' : ''}${s.gd}</td>
                <td class="pts">${s.pts}</td>
            </tr>`;
    });

    html += `</tbody></table></div>`;

    // Head-to-head mini table
    html += renderH2HTable();

    container.innerHTML = html;
}

function renderH2HTable() {
    const t = state.currentTournament;
    if (!t) return '';

    const finishedMatches = t.matches.filter(m => m.status === 'finished');
    if (finishedMatches.length === 0) return '';

    let html = `
        <div class="h2h-section">
            <h3 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;">⚔️ Confrontos Diretos</h3>
    `;

    // Get unique pairings
    const pairs = [];
    for (let i = 0; i < t.teams.length; i++) {
        for (let j = i + 1; j < t.teams.length; j++) {
            pairs.push([t.teams[i], t.teams[j]]);
        }
    }

    pairs.forEach(([teamA, teamB]) => {
        const matches = finishedMatches.filter(m =>
            (m.homeTeamId === teamA.id && m.awayTeamId === teamB.id) ||
            (m.homeTeamId === teamB.id && m.awayTeamId === teamA.id)
        );

        if (matches.length === 0) return;

        html += `
            <div style="margin-bottom:12px;">
                <div style="font-size:0.8rem;font-weight:600;margin-bottom:4px;display:flex;align-items:center;gap:4px;">
                    <span class="score-team-color" style="background:${teamA.color}"></span>${esc(teamA.name)}
                    <span style="color:var(--text-muted)">×</span>
                    <span class="score-team-color" style="background:${teamB.color}"></span>${esc(teamB.name)}
                </div>
                ${matches.map(m => {
                    const aIsHome = m.homeTeamId === teamA.id;
                    const aScore = aIsHome ? m.homeScore : m.awayScore;
                    const bScore = aIsHome ? m.awayScore : m.homeScore;
                    return `<div style="font-size:0.8rem;color:var(--text-secondary);padding:2px 8px;">
                        Jogo ${m.round}: ${aScore} × ${bScore}
                    </div>`;
                }).join('')}
            </div>`;
    });

    html += `</div>`;
    return html;
}

// ═══════════════════════════════════════════════════
// STATISTICS — TOURNAMENT-LEVEL
// ═══════════════════════════════════════════════════
function getTopScorersForTournament(t) {
    if (!t) return [];
    const scorers = {};
    t.matches.filter(m => m.status === 'finished').forEach(match => {
        match.goals.forEach(goal => {
            if (!scorers[goal.playerId]) {
                scorers[goal.playerId] = {
                    playerId: goal.playerId,
                    name: getPlayerName(goal.playerId),
                    goals: 0,
                    teams: new Set()
                };
            }
            scorers[goal.playerId].goals++;
            scorers[goal.playerId].teams.add(goal.teamId);
        });
    });
    return Object.values(scorers)
        .sort((a, b) => b.goals - a.goals)
        .map(s => ({ ...s, teams: [...s.teams] }));
}

function getGoalkeeperStatsForTournament(t) {
    if (!t) return [];
    const gkStats = {};
    t.matches.filter(m => m.status === 'finished').forEach(match => {
        [{ gkId: match.homeGoalkeeper, ga: match.awayScore, gf: match.homeScore },
         { gkId: match.awayGoalkeeper, ga: match.homeScore, gf: match.awayScore }].forEach(({ gkId, ga, gf }) => {
            if (!gkId) return;
            if (!gkStats[gkId]) {
                gkStats[gkId] = {
                    playerId: gkId,
                    name: getPlayerName(gkId),
                    matches: 0, goalsAgainst: 0, wins: 0, draws: 0, losses: 0, cleanSheets: 0
                };
            }
            const gk = gkStats[gkId];
            gk.matches++;
            gk.goalsAgainst += ga;
            if (ga === 0) gk.cleanSheets++;
            if (gf > ga) gk.wins++;
            else if (gf < ga) gk.losses++;
            else gk.draws++;
        });
    });
    return Object.values(gkStats).sort((a, b) => {
        const avgA = a.matches ? a.goalsAgainst / a.matches : 999;
        const avgB = b.matches ? b.goalsAgainst / b.matches : 999;
        if (avgA !== avgB) return avgA - avgB;
        return b.cleanSheets - a.cleanSheets;
    });
}

function getTopScorers() { return getTopScorersForTournament(state.currentTournament); }
function getGoalkeeperStats() { return getGoalkeeperStatsForTournament(state.currentTournament); }

function getDefenderStatsForTournament(t) {
    if (!t) return [];
    const finishedMatches = t.matches.filter(m => m.status === 'finished');
    if (finishedMatches.length === 0) return [];

    const teamStats = {};
    finishedMatches.forEach(match => {
        [{ teamId: match.homeTeamId, ga: match.awayScore },
         { teamId: match.awayTeamId, ga: match.homeScore }].forEach(({ teamId, ga }) => {
            if (!teamStats[teamId]) teamStats[teamId] = { matches: 0, goalsAgainst: 0 };
            teamStats[teamId].matches++;
            teamStats[teamId].goalsAgainst += ga;
        });
    });

    const gkIds = new Set();
    finishedMatches.forEach(match => {
        if (match.homeGoalkeeper) gkIds.add(match.homeGoalkeeper);
        if (match.awayGoalkeeper) gkIds.add(match.awayGoalkeeper);
    });

    const defStats = [];
    t.teams.forEach(team => {
        const ts = teamStats[team.id];
        if (!ts) return;
        (team.players || []).forEach(playerId => {
            if (gkIds.has(playerId)) return;
            defStats.push({
                playerId,
                name: getPlayerName(playerId),
                matches: ts.matches,
                goalsAgainst: ts.goalsAgainst,
            });
        });
    });

    return defStats.sort((a, b) => {
        const avgA = a.matches ? a.goalsAgainst / a.matches : 999;
        const avgB = b.matches ? b.goalsAgainst / b.matches : 999;
        if (avgA !== avgB) return avgA - avgB;
        return a.goalsAgainst - b.goalsAgainst;
    });
}

function getAllTimeDefenderStats() {
    const finished = getFinishedHistory();
    const defStats = {};

    function addDefData(playerId, name, ga, matches) {
        if (!playerId) return;
        if (!defStats[playerId]) defStats[playerId] = { playerId, name, matches: 0, goalsAgainst: 0, tournamentsPlayed: 0 };
        defStats[playerId].matches += matches;
        defStats[playerId].goalsAgainst += ga;
        defStats[playerId].tournamentsPlayed++;
    }

    finished.forEach(t => {
        const finishedMatches = (t.matches || []).filter(m => m.status === 'finished');
        const teamStats = {};
        finishedMatches.forEach(match => {
            [{ teamId: match.homeTeamId, ga: match.awayScore },
             { teamId: match.awayTeamId, ga: match.homeScore }].forEach(({ teamId, ga }) => {
                if (!teamStats[teamId]) teamStats[teamId] = { matches: 0, goalsAgainst: 0 };
                teamStats[teamId].matches++;
                teamStats[teamId].goalsAgainst += ga;
            });
        });
        const gkIdsInTournament = new Set();
        finishedMatches.forEach(match => {
            if (match.homeGoalkeeper) gkIdsInTournament.add(match.homeGoalkeeper);
            if (match.awayGoalkeeper) gkIdsInTournament.add(match.awayGoalkeeper);
        });

        (t.teams || []).forEach(team => {
            const ts = teamStats[team.id];
            if (!ts) return;
            (team.players || []).forEach(playerId => {
                if (gkIdsInTournament.has(playerId)) return;
                const snap = (t.playerSnapshot || {});
                const playerName = snap[playerId] || getPlayerName(playerId);
                addDefData(playerId, playerName, ts.goalsAgainst, ts.matches);
            });
        });
    });

    const cur = state.currentTournament;
    if (cur && inStatsSeason(cur) && cur.status !== 'finished' && cur.matches.some(m => m.status === 'finished')) {
        getDefenderStatsForTournament(cur).forEach(d => {
            addDefData(d.playerId, d.name, d.goalsAgainst, d.matches);
        });
    }

    return Object.values(defStats)
        .filter(d => d.tournamentsPlayed >= 5)
        .sort((a, b) => {
            const avgA = a.matches ? a.goalsAgainst / a.matches : 999;
            const avgB = b.matches ? b.goalsAgainst / b.matches : 999;
            if (avgA !== avgB) return avgA - avgB;
            return a.goalsAgainst - b.goalsAgainst;
        });
}

function getDefenderStats() { return getDefenderStatsForTournament(state.currentTournament); }

// ═══════════════════════════════════════════════════
// STATISTICS — ALL-TIME AGGREGATION
// ═══════════════════════════════════════════════════

/** Resolve player name from history snapshot or current players list */
function resolvePlayerName(playerId, tournament) {
    if (tournament?.playerSnapshot?.[playerId]) return tournament.playerSnapshot[playerId];
    return getPlayerName(playerId);
}

/** Get all finished tournaments from history */
function getFinishedHistory() {
    return state.history.filter(h => h.status === 'finished' && h.champion && inStatsSeason(h));
}

/**
 * Returns players currently on a win streak (won 2+ consecutive tournaments).
 * A player's streak is preserved if they didn't participate in a tournament.
 * The streak resets only if they participated but didn't win.
 */
function computeStreakData() {
    const finished = getFinishedHistory()
        .slice()
        .sort((a, b) => getHistoryEntryTimestamp(a) - getHistoryEntryTimestamp(b));

    if (finished.length === 0) return { current: [], allTime: [] };

    const players = {};

    finished.forEach(t => {
        const winnerIds = new Set(t.champion.playerIds || []);
        const participantIds = new Set();
        (t.teams || []).forEach(team => {
            (team.players || []).forEach(pid => participantIds.add(pid));
        });

        const gkIds = new Set();
        (t.matches || []).filter(m => m.status === 'finished').forEach(m => {
            if (m.homeGoalkeeper) gkIds.add(m.homeGoalkeeper);
            if (m.awayGoalkeeper) gkIds.add(m.awayGoalkeeper);
        });

        const date = t.finishedAt ? new Date(t.finishedAt).toLocaleDateString('pt-BR') : new Date(t.createdAt).toLocaleDateString('pt-BR');
        const teamName = t.champion?.teamName || '';

        participantIds.forEach(pid => {
            if (gkIds.has(pid)) return;
            const name = resolvePlayerName(pid, t);
            if (!players[pid]) players[pid] = { playerId: pid, name, currentStreak: 0, currentStreakTournaments: [], bestStreak: 0, bestStreakTournaments: [], tournamentsPlayed: 0 };
            players[pid].tournamentsPlayed++;
            players[pid].name = name;
            if (winnerIds.has(pid)) {
                players[pid].currentStreak++;
                players[pid].currentStreakTournaments.push({ date, teamName });
                if (players[pid].currentStreak > players[pid].bestStreak) {
                    players[pid].bestStreak = players[pid].currentStreak;
                    players[pid].bestStreakTournaments = [...players[pid].currentStreakTournaments];
                }
            } else {
                players[pid].currentStreak = 0;
                players[pid].currentStreakTournaments = [];
            }
        });
    });

    const all = Object.values(players);

    return {
        current: all
            .filter(p => p.currentStreak >= 2)
            .sort((a, b) => b.currentStreak - a.currentStreak),
        allTime: all
            .filter(p => p.tournamentsPlayed > 5 && p.bestStreak >= 2)
            .sort((a, b) => b.bestStreak - a.bestStreak || b.tournamentsPlayed - a.tournamentsPlayed),
    };
}

function getWinStreakPlayers() { return computeStreakData().current; }

function showStreakDetail(playerId) {
    const { allTime } = computeStreakData();
    const player = allTime.find(p => p.playerId === playerId);
    if (!player) return;

    const rows = player.bestStreakTournaments.map((t, i) => `
        <div class="streak-detail-row">
            <span class="streak-detail-num">${i + 1}</span>
            <span class="streak-detail-info">
                <span class="streak-detail-team">🏆 ${esc(t.teamName)}</span>
                <span class="streak-detail-date">${esc(t.date)}</span>
            </span>
            <span class="streak-detail-fire">🔥</span>
        </div>
    `).join('');

    showModal(`
        <div class="modal-title">🏅 Sequência de ${esc(player.name)}</div>
        <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:2rem;font-weight:900;color:#ff8c00;">${player.bestStreak}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);">torneios consecutivos vencidos</div>
        </div>
        <div class="streak-detail-list">${rows}</div>
        <button class="btn btn-secondary" style="width:100%;margin-top:16px;" onclick="hideModal()">Fechar</button>
    `);
}

function getAllTimeChampions() {
    const finished = getFinishedHistory();
    const champions = {}; // playerId → { name, titles, tournaments[] }

    finished.forEach(t => {
        if (!t.champion) return;
        (t.champion.playerIds || []).forEach(pid => {
            const name = resolvePlayerName(pid, t);
            if (!champions[pid]) champions[pid] = { playerId: pid, name, titles: 0, teams: [] };
            champions[pid].titles++;
            champions[pid].teams.push(t.champion.teamName);
        });
    });

    return Object.values(champions).sort((a, b) => b.titles - a.titles);
}

function getAllTimeTopScorers() {
    const finished = getFinishedHistory();
    const scorers = {};

    finished.forEach(t => {
        t.matches.filter(m => m.status === 'finished').forEach(match => {
            match.goals.forEach(goal => {
                const name = resolvePlayerName(goal.playerId, t);
                if (!scorers[goal.playerId]) {
                    scorers[goal.playerId] = { playerId: goal.playerId, name, goals: 0, tournamentsPlayed: 0, goalsPerGame: 0 };
                }
                scorers[goal.playerId].goals++;
            });
        });
    });

    // Also include current tournament if it has finished matches and is not yet in history
    const cur = state.currentTournament;
    if (cur && inStatsSeason(cur) && cur.status !== 'finished' && cur.matches.some(m => m.status === 'finished')) {
        const curScorers = new Set();
        cur.matches.filter(m => m.status === 'finished').forEach(match => {
            match.goals.forEach(goal => {
                const name = getPlayerName(goal.playerId);
                if (!scorers[goal.playerId]) {
                    scorers[goal.playerId] = { playerId: goal.playerId, name, goals: 0, tournamentsPlayed: 0, goalsPerGame: 0 };
                }
                scorers[goal.playerId].goals++;
            });
        });
    }

    const tournamentsPlayedMap = new Map(getAllTimeGamesPlayed().map(player => [player.playerId, player.tournamentsPlayed]));

    return Object.values(scorers)
        .map(scorer => {
            const tournamentsPlayed = tournamentsPlayedMap.get(scorer.playerId) || 0;
            return {
                ...scorer,
                tournamentsPlayed,
                goalsPerGame: tournamentsPlayed > 0 ? scorer.goals / tournamentsPlayed : 0
            };
        })
        .sort((a, b) => {
            if (b.goals !== a.goals) return b.goals - a.goals;
            if (b.goalsPerGame !== a.goalsPerGame) return b.goalsPerGame - a.goalsPerGame;
            return b.tournamentsPlayed - a.tournamentsPlayed;
        });
}

function getAllTimeGoalkeeperStats() {
    const finished = getFinishedHistory();
    const gkStats = {};

    function addGkData(gkId, ga, gf, t) {
        if (!gkId) return;
        const name = resolvePlayerName(gkId, t);
        if (!gkStats[gkId]) {
            gkStats[gkId] = {
                playerId: gkId, name,
                matches: 0, goalsAgainst: 0, wins: 0, draws: 0, losses: 0, cleanSheets: 0
            };
        }
        const gk = gkStats[gkId];
        gk.matches++;
        gk.goalsAgainst += ga;
        if (ga === 0) gk.cleanSheets++;
        if (gf > ga) gk.wins++;
        else if (gf < ga) gk.losses++;
        else gk.draws++;
    }

    finished.forEach(t => {
        t.matches.filter(m => m.status === 'finished').forEach(match => {
            addGkData(match.homeGoalkeeper, match.awayScore, match.homeScore, t);
            addGkData(match.awayGoalkeeper, match.homeScore, match.awayScore, t);
        });
    });

    // Also include current tournament if it is not yet in history
    const cur = state.currentTournament;
    if (cur && inStatsSeason(cur) && cur.status !== 'finished') {
        cur.matches.filter(m => m.status === 'finished').forEach(match => {
            addGkData(match.homeGoalkeeper, match.awayScore, match.homeScore, null);
            addGkData(match.awayGoalkeeper, match.homeScore, match.awayScore, null);
        });
    }

    return Object.values(gkStats).sort((a, b) => {
        const avgA = a.matches ? a.goalsAgainst / a.matches : 999;
        const avgB = b.matches ? b.goalsAgainst / b.matches : 999;
        if (avgA !== avgB) return avgA - avgB;
        return b.cleanSheets - a.cleanSheets;
    });
}

function getAllTimeGamesPlayed() {
    const finished = getFinishedHistory();
    const players = {}; // playerId → { name, gamesPlayed, tournamentsPlayed }

    function countPlayerInTournament(t) {
        // A player "plays" when they're on a team in a finished match
        const playerGames = {};
        t.matches.filter(m => m.status === 'finished').forEach(match => {
            const homeTeam = t.teams.find(tm => tm.id === match.homeTeamId);
            const awayTeam = t.teams.find(tm => tm.id === match.awayTeamId);
            // Set evita contar duas vezes quem está no time e também é o goleiro da partida
            const inMatch = new Set([
                ...(homeTeam?.players || []),
                ...(awayTeam?.players || []),
                match.homeGoalkeeper,
                match.awayGoalkeeper
            ].filter(Boolean));
            inMatch.forEach(pid => {
                playerGames[pid] = (playerGames[pid] || 0) + 1;
            });
        });
        return playerGames;
    }

    finished.forEach(t => {
        const pg = countPlayerInTournament(t);
        Object.entries(pg).forEach(([pid, games]) => {
            const name = resolvePlayerName(pid, t);
            if (!players[pid]) players[pid] = { playerId: pid, name, gamesPlayed: 0, tournamentsPlayed: 0 };
            players[pid].gamesPlayed += games;
            players[pid].tournamentsPlayed++;
        });
    });

    // Current tournament (only if not yet finished and in history)
    const cur = state.currentTournament;
    if (cur && inStatsSeason(cur) && cur.status !== 'finished' && cur.matches.some(m => m.status === 'finished')) {
        const pg = countPlayerInTournament(cur);
        Object.entries(pg).forEach(([pid, games]) => {
            const name = getPlayerName(pid);
            if (!players[pid]) players[pid] = { playerId: pid, name, gamesPlayed: 0, tournamentsPlayed: 0 };
            players[pid].gamesPlayed += games;
            players[pid].tournamentsPlayed++;
        });
    }

    return Object.values(players).sort((a, b) => {
        if (b.tournamentsPlayed !== a.tournamentsPlayed) return b.tournamentsPlayed - a.tournamentsPlayed;
        return b.gamesPlayed - a.gamesPlayed;
    });
}

// ═══════════════════════════════════════════════════
// RENDER STATS — WITH SUB-TABS
// ═══════════════════════════════════════════════════
let statsSubTab = 'tournament'; // 'tournament' | 'alltime' | 'teambuilder'

function switchStatsTab(tab) {
    statsSubTab = tab;
    renderStats();
}

function renderStats() {
    const container = document.getElementById('stats-content');
    const t = state.currentTournament;
    const hasCurrentData = t && t.matches.filter(m => m.status === 'finished').length > 0;
    const hasHistoryData = getFinishedHistory().length > 0 || hasCurrentData;

    if (!hasCurrentData && statsSubTab === 'tournament') statsSubTab = 'alltime';

    let html = `
        <div class="stats-tabs">
            <button class="stats-tab ${statsSubTab === 'tournament' ? 'active' : ''}" onclick="switchStatsTab('tournament')">
                🏆 Torneio Atual
            </button>
            <button class="stats-tab ${statsSubTab === 'alltime' ? 'active' : ''}" onclick="switchStatsTab('alltime')">
                📈 Geral
            </button>
            ${isAdmin() ? `
            <button class="stats-tab ${statsSubTab === 'teambuilder' ? 'active' : ''}" onclick="switchStatsTab('teambuilder')">
                🧩 Times
            </button>` : ''}
        </div>
    `;

    if (statsSubTab === 'tournament') {
        html += renderTournamentStats(hasCurrentData);
    } else if (statsSubTab === 'alltime') {
        html += renderStatsSeasonFilter() + renderAllTimeStats(hasHistoryData);
    } else if (statsSubTab === 'teambuilder' && isAdmin()) {
        html += renderStatsSeasonFilter() + renderTeamBuilderStats();
    }

    container.innerHTML = html;
}

function renderTournamentStats(hasData) {
    if (!hasData) {
        return `
            <div class="empty-state">
                <div class="empty-state-icon">🏆</div>
                <div class="empty-state-text">Nenhum jogo finalizado no torneio atual.</div>
            </div>`;
    }

    const scorers = getTopScorers();
    const gkStats = getGoalkeeperStats();
    const defStats = getDefenderStats();
    let html = '';

    // Top scorers
    html += `
        <div class="stats-section">
            <h3>⚽ Artilharia</h3>
            ${scorers.length === 0 ? '<p style="color:var(--text-muted);font-size:0.85rem;">Nenhum gol marcado ainda.</p>' : `
                <table class="stats-table">
                    <thead><tr><th>#</th><th>Jogador</th><th>Gols</th></tr></thead>
                    <tbody>
                        ${scorers.map((s, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td>
                                    ${esc(s.name)}
                                    <div style="font-size:0.7rem;color:var(--text-muted);">
                                        ${s.teams.map(tid => esc(getTeamName(tid))).join(', ')}
                                    </div>
                                </td>
                                <td style="font-weight:800;color:var(--accent)">${s.goals}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `}
        </div>
    `;

    // Goalkeeper stats
    html += `
        <div class="stats-section">
            <h3>🧤 Goleiros</h3>
            ${gkStats.length === 0 ? '<p style="color:var(--text-muted);font-size:0.85rem;">Nenhum dado de goleiro registrado.</p>' : `
                <table class="stats-table">
                    <thead>
                        <tr><th>#</th><th>Goleiro</th><th>J</th><th>GS</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr>
                    </thead>
                    <tbody>
                        ${gkStats.map((gk, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td>${esc(gk.name)}</td>
                                <td>${gk.matches}</td>
                                <td>${gk.goalsAgainst}</td>
                                <td style="color:var(--accent)">${gk.wins}</td>
                                <td>${gk.draws}</td>
                                <td style="color:var(--danger)">${gk.losses}</td>
                                <td>${gk.cleanSheets}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                <p style="font-size:0.7rem;color:var(--text-muted);margin-top:6px;">
                    J=Jogos | GS=Gols Sofridos | V=Vitórias | E=Empates | D=Derrotas | SG=Sem Gol (Clean Sheet)
                </p>
            `}
        </div>
    `;

    // Defender stats
    html += `
        <div class="stats-section">
            <h3>🛡️ Melhores Defensores</h3>
            ${defStats.length === 0 ? '<p style="color:var(--text-muted);font-size:0.85rem;">Nenhum dado de defensor registrado.</p>' : `
                <table class="stats-table">
                    <thead>
                        <tr><th>#</th><th>Jogador</th><th>J</th><th>GS</th><th>Média</th></tr>
                    </thead>
                    <tbody>
                        ${defStats.map((d, i) => {
                            const avg = d.matches ? d.goalsAgainst / d.matches : 0;
                            const avgColor = avg <= 1 ? 'var(--accent)' : avg <= 2 ? 'var(--warning)' : 'var(--danger)';
                            return `
                            <tr>
                                <td>${i + 1}</td>
                                <td>${esc(d.name)}</td>
                                <td>${d.matches}</td>
                                <td>${d.goalsAgainst}</td>
                                <td style="font-weight:700;color:${avgColor}">${avg.toFixed(2)}</td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
                <p style="font-size:0.7rem;color:var(--text-muted);margin-top:6px;">
                    J=Jogos | GS=Gols Sofridos pelo time | Média=GS/J
                </p>
            `}
        </div>
    `;

    return html;
}

function renderAllTimeStats(hasData) {
    const finishedEntries = state.history
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => entry.status === 'finished' && entry.champion && inStatsSeason(entry))
        .sort((a, b) => getHistoryEntryTimestamp(b.entry) - getHistoryEntryTimestamp(a.entry));
    const finished = finishedEntries.map(({ entry }) => entry);

    if (!hasData) {
        return `
            <div class="empty-state">
                <div class="empty-state-icon">📈</div>
                <div class="empty-state-text">Nenhum torneio registrado ainda.<br>Complete um torneio para ver as estatísticas gerais.</div>
            </div>`;
    }

    let html = '';

    // Summary card
    html += `
        <div class="card" style="text-align:center;margin-bottom:16px;">
            <div style="font-size:2rem;font-weight:900;color:var(--accent);">${finished.length}</div>
            <div style="font-size:0.8rem;color:var(--text-secondary);">torneio${finished.length !== 1 ? 's' : ''} finalizado${finished.length !== 1 ? 's' : ''}</div>
        </div>
    `;

    const sec_titles = (() => {
        let html = '';
        // 1. Most Championships
        const champions = getAllTimeChampions();
        if (champions.length > 0) {
            const tournamentsPlayedMap = new Map(getAllTimeGamesPlayed().map(player => [player.playerId, player.tournamentsPlayed]));
            html += `
                <div class="stats-section">
                    <h3>🏆 Mais Títulos</h3>
                    <div style="max-height:320px;overflow-y:auto;overflow-x:auto;">
                    <table class="stats-table">
                        <thead><tr><th>#</th><th>Jogador</th><th>Títulos</th><th>% Aproveitamento</th></tr></thead>
                        <tbody>
                            ${champions.map((c, i) => `
                                <tr>
                                    <td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                                    <td>
                                        ${esc(c.name)}
                                        <div style="font-size:0.7rem;color:var(--text-muted);">
                                            ${c.teams.slice(-3).map(n => esc(n)).join(', ')}${c.teams.length > 3 ? '...' : ''}
                                        </div>
                                    </td>
                                    <td style="font-weight:800;color:var(--gold);">${c.titles}</td>
                                    <td style="font-weight:700;color:var(--warning);">${(() => {
                                        const tournamentsPlayed = tournamentsPlayedMap.get(c.playerId) || 0;
                                        return tournamentsPlayed > 0 ? ((c.titles / tournamentsPlayed) * 100).toFixed(1) : '0.0';
                                    })()}%</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    </div>
                </div>
            `;
        }


        return html;
    })();

    const sec_streak = (() => {
        let html = '';
        // 2. Win streak
        const { current: streakPlayers, allTime: allTimeStreaks } = computeStreakData();
        if (allTimeStreaks.length > 0) {
            const currentStreakMap = {};
            streakPlayers.forEach(p => { currentStreakMap[p.playerId] = p.currentStreak; });
            html += `
                <div class="stats-section">
                    <h3>🏅 Maiores Sequências de Vitórias</h3>
                    <div style="max-height:320px;overflow-y:auto;overflow-x:auto;">
                    <table class="stats-table">
                        <thead>
                            <tr><th>#</th><th>Jogador</th><th>Sq. Atual</th><th>Melhor</th></tr>
                        </thead>
                        <tbody>
                            ${allTimeStreaks.map((p, i) => `
                                <tr>
                                    <td>${i + 1}</td>
                                    <td>${esc(p.name)}</td>
                                    <td>${currentStreakMap[p.playerId] || 0}</td>
                                    <td>
                                        <span class="streak-best-btn" onclick="showStreakDetail('${p.playerId}')">
                                            <span style="font-weight:800;">${p.bestStreak}</span>
                                        </span>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    </div>
                    <p style="font-size:0.7rem;color:var(--text-muted);margin-top:6px;">
                        Clique na sequência para ver os torneios
                    </p>
                </div>
            `;
        }


        return html;
    })();

    const sec_games = (() => {
        let html = '';
        // 3. Most Games Played
        const gamesPlayed = getAllTimeGamesPlayed();
        if (gamesPlayed.length > 0) {
            const totalTournaments = finished.length;
            html += `
                <div class="stats-section">
                    <h3>🎮 Mais Jogos</h3>
                    <div style="max-height:320px;overflow-y:auto;overflow-x:auto;">
                    <table class="stats-table">
                        <thead><tr><th>#</th><th>Jogador</th><th>Qtd Jogos</th><th>% Participação</th></tr></thead>
                        <tbody>
                            ${gamesPlayed.map((p, i) => `
                                <tr>
                                    <td>${i + 1}</td>
                                    <td>${esc(p.name)}</td>
                                    <td style="font-weight:700;">${p.tournamentsPlayed}</td>
                                    <td style="font-weight:700;color:var(--warning);">${totalTournaments > 0 ? ((p.tournamentsPlayed / totalTournaments) * 100).toFixed(1) : '0.0'}%</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    </div>
                </div>
            `;
        }


        return html;
    })();

    const sec_scorers = (() => {
        let html = '';
        // 3. All-time Top Scorers
        const scorers = getAllTimeTopScorers();
        if (scorers.length > 0) {
            // Build record-goals-per-tournament map: playerId -> { goals, historyIndex, teamName, date }
            const bestTournamentMap = {};
            getFinishedHistory().forEach(t => {
                const hIdx = state.history.indexOf(t);
                const goalsByPlayer = {};
                t.matches.filter(m => m.status === 'finished').forEach(match => {
                    match.goals.forEach(goal => {
                        goalsByPlayer[goal.playerId] = (goalsByPlayer[goal.playerId] || 0) + 1;
                    });
                });
                const date = t.finishedAt
                    ? new Date(t.finishedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
                    : new Date(t.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
                Object.entries(goalsByPlayer).forEach(([pid, goals]) => {
                    const prev = bestTournamentMap[pid];
                    if (!prev || goals > prev.goals) {
                        const team = (t.teams || []).find(tm => (tm.players || []).includes(pid));
                        const teamName = team ? team.name : '';
                        bestTournamentMap[pid] = { goals, historyIndex: hIdx, teamName, date };
                    }
                });
            });

            html += `
                <div class="stats-section">
                    <h3>⚽ Artilharia Geral</h3>
                    <div style="max-height:320px;overflow-y:auto;overflow-x:auto;">
                    <table class="stats-table">
                        <thead><tr><th>#</th><th>Jogador</th><th>Gols</th><th>Qtd Jogos</th><th>% G/J</th><th>+GF T</th></tr></thead>
                        <tbody>
                            ${scorers.map((s, i) => {
                                const best = bestTournamentMap[s.playerId];
                                const bestCell = best
                                    ? `<td style="font-weight:700;color:var(--accent);cursor:pointer;" title="${esc(best.teamName)} • ${best.date}" onclick="showTournamentDetails(${best.historyIndex})">${best.goals}</td>`
                                    : `<td style="color:var(--text-muted);">-</td>`;
                                return `
                                <tr>
                                    <td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                                    <td>${esc(s.name)}</td>
                                    <td style="font-weight:800;color:var(--accent);">${s.goals}</td>
                                    <td style="color:var(--text-secondary);">${s.tournamentsPlayed}</td>
                                    <td style="font-weight:700;color:var(--warning);">${s.goalsPerGame.toFixed(2)}</td>
                                    ${bestCell}
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                    </div>
                    <p style="font-size:0.7rem;color:var(--text-muted);margin-top:6px;">
                        J=Jogos | % G/J=Gols por jogo | +GF T=Melhor torneio (gols)
                    </p>
                </div>
            `;
        }


        return html;
    })();

    const sec_gk = (() => {
        let html = '';
        // 4. All-time Goalkeeper stats
        const gkStats = getAllTimeGoalkeeperStats();
        if (gkStats.length > 0) {
            html += `
                <div class="stats-section">
                    <h3>🧤 Goleiros — Geral</h3>
                    <table class="stats-table">
                        <thead>
                            <tr><th>#</th><th>Goleiro</th><th>J</th><th>GS</th><th>Média</th><th>V</th><th>SG</th></tr>
                        </thead>
                        <tbody>
                            ${gkStats.slice(0, 15).map((gk, i) => `
                                <tr>
                                    <td>${i + 1}</td>
                                    <td>${esc(gk.name)}</td>
                                    <td>${gk.matches}</td>
                                    <td>${gk.goalsAgainst}</td>
                                    <td style="font-weight:700;color:${gk.matches ? (gk.goalsAgainst / gk.matches <= 1 ? 'var(--accent)' : gk.goalsAgainst / gk.matches <= 2 ? 'var(--warning)' : 'var(--danger)') : 'var(--text-muted)'}">
                                        ${gk.matches ? (gk.goalsAgainst / gk.matches).toFixed(2) : '-'}
                                    </td>
                                    <td style="color:var(--accent);">${gk.wins}</td>
                                    <td>${gk.cleanSheets}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    <p style="font-size:0.7rem;color:var(--text-muted);margin-top:6px;">
                        J=Jogos | GS=Gols Sofridos | Média=GS/J | V=Vitórias | SG=Sem Gol (Clean Sheet)
                    </p>
                </div>
            `;
        }


        return html;
    })();

    const sec_def = (() => {
        let html = '';
        // 5. All-time Defender stats
        const allDefStats = getAllTimeDefenderStats();
        if (allDefStats.length > 0) {
            const finishedForDef = getFinishedHistory();
            const defBestTournament = {};
            finishedForDef.forEach(t => {
                const finishedMatches = (t.matches || []).filter(m => m.status === 'finished');
                const teamGoalsAgainst = {};
                finishedMatches.forEach(match => {
                    [{ teamId: match.homeTeamId, ga: match.awayScore },
                     { teamId: match.awayTeamId, ga: match.homeScore }].forEach(({ teamId, ga }) => {
                        if (!teamGoalsAgainst[teamId]) teamGoalsAgainst[teamId] = 0;
                        teamGoalsAgainst[teamId] += ga;
                    });
                });
                const gkIdsInT = new Set();
                finishedMatches.forEach(match => {
                    if (match.homeGoalkeeper) gkIdsInT.add(match.homeGoalkeeper);
                    if (match.awayGoalkeeper) gkIdsInT.add(match.awayGoalkeeper);
                });
                const tIndex = state.history.indexOf(t);
                const tDate = t.finishedAt ? new Date(t.finishedAt).toLocaleDateString('pt-BR') : new Date(t.createdAt).toLocaleDateString('pt-BR');
                (t.teams || []).forEach(team => {
                    const ga = teamGoalsAgainst[team.id];
                    if (ga === undefined) return;
                    (team.players || []).forEach(playerId => {
                        if (gkIdsInT.has(playerId)) return;
                        const prev = defBestTournament[playerId];
                        if (!prev || ga < prev.goalsAgainst) {
                            defBestTournament[playerId] = { goalsAgainst: ga, historyIndex: tIndex, teamName: team.name, date: tDate };
                        }
                    });
                });
            });

            html += `
                <div class="stats-section">
                    <h3>🛡️ Melhores Defensores — Geral</h3>
                    <div style="max-height:320px;overflow-y:auto;overflow-x:auto;">
                    <table class="stats-table">
                        <thead>
                            <tr><th>#</th><th>Jogador</th><th>J</th><th>GS</th><th>Média</th><th>-GS T</th></tr>
                        </thead>
                        <tbody>
                            ${allDefStats.map((d, i) => {
                                const avg = d.matches ? d.goalsAgainst / d.matches : 0;
                                const avgColor = avg <= 1 ? 'var(--accent)' : avg <= 2 ? 'var(--warning)' : 'var(--danger)';
                                const best = defBestTournament[d.playerId];
                                const bestCell = best
                                    ? `<td style="cursor:pointer;color:var(--accent);font-weight:700;" title="${esc(best.teamName)} • ${best.date}" onclick="showTournamentDetails(${best.historyIndex})">${best.goalsAgainst}</td>`
                                    : `<td>-</td>`;
                                return `
                                <tr>
                                    <td>${i + 1}</td>
                                    <td>${esc(d.name)}</td>
                                    <td>${d.matches}</td>
                                    <td>${d.goalsAgainst}</td>
                                    <td style="font-weight:700;color:${avgColor}">${avg.toFixed(2)}</td>
                                    ${bestCell}
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                    </div>
                    <p style="font-size:0.7rem;color:var(--text-muted);margin-top:6px;">
                        J=Jogos | GS=Gols Sofridos pelo time | Média=GS/J | -GS T=Melhor torneio (gols sofridos)
                    </p>
                </div>
            `;
        }


        return html;
    })();

    const sec_records = (() => {
        let html = '';
        // 5b. Tournament records (most goals scored, least goals conceded, most points in a single tournament)
        if (finished.length > 0) {
            // Card 1: team with most goals scored in a single tournament
            let bestScorer = null;
            // Card 2: team with least goals conceded in a single tournament (min 9 matches played)
            let bestDefender = null;
            // Card 3: team with most points in a single tournament
            let bestPoints = null;

            finished.forEach(t => {
                const date = t.finishedAt ? new Date(t.finishedAt).toLocaleDateString('pt-BR') : new Date(t.createdAt).toLocaleDateString('pt-BR');
                const matches = t.matches || [];
                const teams = t.teams || [];
                const snapshot = t.playerSnapshot || {};

                // accumulate per-team stats for this tournament
                const teamStats = {};
                teams.forEach(tm => {
                    teamStats[tm.id] = { id: tm.id, name: tm.name, color: tm.color || '#888', gf: 0, ga: 0, pts: 0, played: 0, players: tm.players || [] };
                });

                matches.forEach(m => {
                    if (m.status !== 'finished') return;
                    const home = teamStats[m.homeTeamId];
                    const away = teamStats[m.awayTeamId];
                    if (!home || !away) return;
                    home.gf += m.homeScore || 0;
                    home.ga += m.awayScore || 0;
                    away.gf += m.awayScore || 0;
                    away.ga += m.homeScore || 0;
                    home.played++;
                    away.played++;
                    if (m.homeScore > m.awayScore) { home.pts += WIN_PTS; away.pts += LOSS_PTS; }
                    else if (m.homeScore < m.awayScore) { home.pts += LOSS_PTS; away.pts += WIN_PTS; }
                    else { home.pts += DRAW_PTS; away.pts += DRAW_PTS; }
                });

                Object.values(teamStats).forEach(tm => {
                    const playerNames = (tm.players || []).map(pid => snapshot[pid] || pid).filter(Boolean);

                    if (!bestScorer || tm.gf > bestScorer.gf) {
                        bestScorer = { ...tm, date, playerNames };
                    }
                    if (tm.played >= 9 && (!bestDefender || tm.ga < bestDefender.ga)) {
                        bestDefender = { ...tm, date, playerNames };
                    }
                    if (!bestPoints || tm.pts > bestPoints.pts) {
                        bestPoints = { ...tm, date, playerNames };
                    }
                });
            });

            if (bestScorer || bestDefender || bestPoints) {
                html += `
                    <div class="stats-section">
                        <h3>🏅 Records de Torneio</h3>
                        <div style="display:flex;gap:10px;flex-wrap:wrap;">
                            ${bestScorer ? `
                            <div class="card" style="flex:1;min-width:200px;padding:12px 14px;">
                                <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">⚽ Mais gols marcados</div>
                                <div style="font-weight:700;font-size:1rem;color:${bestScorer.color}">${esc(bestScorer.name)}</div>
                                <div style="font-size:1.4rem;font-weight:800;color:var(--text)">${bestScorer.gf} <span style="font-size:0.75rem;font-weight:400;color:var(--text-muted)">gols</span></div>
                                <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">${bestScorer.date}</div>
                                <div style="font-size:0.72rem;color:var(--text-muted)">${bestScorer.playerNames.map(n => esc(n)).join(', ')}</div>
                            </div>
                            ` : ''}
                            ${bestDefender ? `
                            <div class="card" style="flex:1;min-width:200px;padding:12px 14px;">
                                <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">🛡️ Menos gols sofridos</div>
                                <div style="font-weight:700;font-size:1rem;color:${bestDefender.color}">${esc(bestDefender.name)}</div>
                                <div style="font-size:1.4rem;font-weight:800;color:var(--text)">${bestDefender.ga} <span style="font-size:0.75rem;font-weight:400;color:var(--text-muted)">gols sofridos</span></div>
                                <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">${bestDefender.date}</div>
                                <div style="font-size:0.72rem;color:var(--text-muted)">${bestDefender.playerNames.map(n => esc(n)).join(', ')}</div>
                            </div>
                            ` : ''}
                            ${bestPoints ? `
                            <div class="card" style="flex:1;min-width:200px;padding:12px 14px;">
                                <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">📈 Mais pontos</div>
                                <div style="font-weight:700;font-size:1rem;color:${bestPoints.color}">${esc(bestPoints.name)}</div>
                                <div style="font-size:1.4rem;font-weight:800;color:var(--text)">${bestPoints.pts} <span style="font-size:0.75rem;font-weight:400;color:var(--text-muted)">pts</span></div>
                                <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">${bestPoints.date}</div>
                                <div style="font-size:0.72rem;color:var(--text-muted)">${bestPoints.playerNames.map(n => esc(n)).join(', ')}</div>
                            </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }
        }


        return html;
    })();

    const sec_history = (() => {
        let html = '';
        // 6. Tournament history list
        if (finished.length > 0) {
            html += `
                <div class="stats-section">
                    <h3>📜 Histórico de Torneios</h3>
                    ${finishedEntries.map(({ entry: t, index }) => {
                        const date = t.finishedAt ? new Date(t.finishedAt).toLocaleDateString('pt-BR') : new Date(t.createdAt).toLocaleDateString('pt-BR');
                        return `
                            <div class="card" style="padding:10px 14px;margin-bottom:6px;cursor:pointer;" onclick="showTournamentDetails(${index})">
                                <div style="display:flex;justify-content:space-between;align-items:center;">
                                    <div>
                                        <small style="color:var(--text-muted)">${date}</small>
                                        <div style="font-weight:600;font-size:0.85rem;">
                                            ${t.teams.map(tm => esc(tm.name)).join(' × ')}
                                        </div>
                                    </div>
                                    <div style="text-align:right;display:flex;align-items:center;gap:8px;">
                                        <div>
                                            ${t.champion ? `
                                                <div style="font-size:0.75rem;color:var(--gold);font-weight:700;">🏆 ${esc(t.champion.teamName)}</div>
                                                <div style="font-size:0.7rem;color:var(--text-muted);">${t.champion.pts}pts | ${t.champion.gf}gols</div>
                                            ` : ''}
                                        </div>
                                        <span style="font-size:1.2rem;color:var(--text-muted);">›</span>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }


        return html;
    })();

    const sec_teamwins = (() => {
        let html = '';
        // 7. Team wins
        if (finished.length > 0) {
            const teamWins = {};
            finished.forEach(t => {
                // count participations for every team in the tournament
                (t.teams || []).forEach(tm => {
                    const key = tm.name.trim().toLowerCase();
                    if (!teamWins[key]) teamWins[key] = { name: tm.name, color: tm.color || '#888', wins: 0, played: 0 };
                    teamWins[key].played++;
                    teamWins[key].color = tm.color || teamWins[key].color;
                });
                // count win for champion team
                if (t.champion) {
                    const key = t.champion.teamName.trim().toLowerCase();
                    if (teamWins[key]) teamWins[key].wins++;
                }
            });

            const sorted = Object.values(teamWins)
                .filter(t => t.played > 0)
                .sort((a, b) => b.wins - a.wins || b.played - a.played);
            const maxWins = sorted[0]?.wins || 1;

            html += `
                <div class="stats-section">
                    <h3>🥇 Vitórias por Time</h3>
                    <div class="team-wins-card">
                        ${sorted.map(t => {
                            const pct = Math.round((t.wins / maxWins) * 100);
                            const rate = t.played > 0 ? ((t.wins / t.played) * 100).toFixed(0) : 0;
                            return `
                            <div class="team-wins-row">
                                <div class="team-wins-info">
                                    <span class="team-wins-dot" style="background:${t.color}"></span>
                                    <span class="team-wins-name">${esc(t.name)}</span>
                                </div>
                                <div class="team-wins-bar-wrap">
                                    <div class="team-wins-bar" style="--bar-pct:${pct}%;background:${t.color};"></div>
                                </div>
                                <div class="team-wins-stats">
                                    <span class="team-wins-count" style="color:${t.color}">${t.wins}</span>
                                    <span class="team-wins-rate">${rate}%</span>
                                </div>
                            </div>`;
                        }).join('')}
                        <p style="font-size:0.7rem;color:var(--text-muted);margin-top:8px;">
                            Vitórias | % aproveitamento (vitórias ÷ participações)
                        </p>
                    </div>
                </div>
            `;
        }


        return html;
    })();

    html += sec_titles + sec_scorers + sec_games + sec_gk + sec_def + sec_streak + sec_records + sec_history + sec_teamwins;

    return html;
}

// ═══════════════════════════════════════════════════
// TOURNAMENT DETAILS (HISTORICAL)
// ═══════════════════════════════════════════════════
function showTournamentDetails(historyIndex) {
    const t = state.history[historyIndex];
    if (!t) return;

    const date = t.finishedAt ? new Date(t.finishedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : 
                 new Date(t.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

    // Calculate standings
    const standings = calculateStandingsForTournament(t);
    
    // Get scorers
    const scorers = getTopScorersForTournament(t);
    
    // Get goalkeeper stats
    const gkStats = getGoalkeeperStatsForTournament(t);

    // Resolve player names from snapshot
    const getPlayerNameFromTournament = (playerId) => {
        return t.playerSnapshot?.[playerId] || getPlayerName(playerId);
    };

    let html = `
        <div class="modal-title">🏆 Detalhes do Torneio</div>
        <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:4px;">${date}</div>
            <div style="font-size:1rem;font-weight:700;">${t.teams.map(tm => esc(tm.name)).join(' × ')}</div>
            ${t.champion ? `
                <div style="margin-top:8px;padding:8px;background:var(--bg-input);border-radius:8px;">
                    <div style="font-size:0.8rem;color:var(--gold);font-weight:700;">🏆 Campeão: ${esc(t.champion.teamName)}</div>
                    <div style="font-size:0.75rem;color:var(--text-secondary);">${t.champion.pts} pontos • ${t.champion.gf} gols</div>
                </div>
            ` : ''}
        </div>

        <div style="max-height:60vh;overflow-y:auto;padding:0 4px;">
    `;

    // 1. CLASSIFICAÇÃO
    if (standings.length > 0) {
        html += `
            <div style="margin-bottom:20px;">
                <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;color:var(--accent);">📊 Classificação</h4>
                <div style="overflow-x:auto;">
                    <table class="standings-table" style="font-size:0.8rem;">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Time</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>GF</th>
                                <th>GC</th>
                                <th>SG</th>
                                <th>PTS</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${standings.map((s, i) => `
                                <tr>
                                    <td><span class="pos-badge pos-${i + 1}">${i + 1}</span></td>
                                    <td>
                                        <span style="display:inline-flex;align-items:center;gap:4px;">
                                            <span class="score-team-color" style="background:${s.color}"></span>
                                            ${esc(s.name)}
                                        </span>
                                    </td>
                                    <td>${s.played}</td>
                                    <td>${s.won}</td>
                                    <td>${s.drawn}</td>
                                    <td>${s.lost}</td>
                                    <td>${s.gf}</td>
                                    <td>${s.ga}</td>
                                    <td>${s.gd > 0 ? '+' : ''}${s.gd}</td>
                                    <td class="pts">${s.pts}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    // 2. ARTILHARIA
    if (scorers.length > 0) {
        html += `
            <div style="margin-bottom:20px;">
                <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;color:var(--accent);">⚽ Artilharia</h4>
                <table class="stats-table" style="font-size:0.8rem;">
                    <thead><tr><th>#</th><th>Jogador</th><th>Gols</th></tr></thead>
                    <tbody>
                        ${scorers.slice(0, 10).map((s, i) => `
                            <tr>
                                <td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                                <td>${esc(getPlayerNameFromTournament(s.playerId))}</td>
                                <td style="font-weight:800;color:var(--accent)">${s.goals}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 3. GOLEIROS
    if (gkStats.length > 0) {
        html += `
            <div style="margin-bottom:20px;">
                <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;color:var(--accent);">🧤 Goleiros</h4>
                <table class="stats-table" style="font-size:0.8rem;">
                    <thead>
                        <tr><th>#</th><th>Goleiro</th><th>J</th><th>GS</th><th>V</th><th>SG</th></tr>
                    </thead>
                    <tbody>
                        ${gkStats.slice(0, 10).map((gk, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td>${esc(getPlayerNameFromTournament(gk.playerId))}</td>
                                <td>${gk.matches}</td>
                                <td>${gk.goalsAgainst}</td>
                                <td style="color:var(--accent)">${gk.wins}</td>
                                <td>${gk.cleanSheets}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                <p style="font-size:0.65rem;color:var(--text-muted);margin-top:4px;">
                    J=Jogos | GS=Gols Sofridos | V=Vitórias | SG=Sem Gol
                </p>
            </div>
        `;
    }

    // 4. JOGOS
    const finishedMatches = t.matches.filter(m => m.status === 'finished');
    if (finishedMatches.length > 0) {
        html += `
            <div style="margin-bottom:20px;">
                <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;color:var(--accent);">⚽ Jogos</h4>
                ${finishedMatches.map(match => {
                    const homeTeam = t.teams.find(tm => tm.id === match.homeTeamId);
                    const awayTeam = t.teams.find(tm => tm.id === match.awayTeamId);
                    const winnerSide = match.homeScore > match.awayScore ? 'home' : 
                                       match.awayScore > match.homeScore ? 'away' : null;
                    
                    return `
                        <div style="padding:8px;margin-bottom:6px;background:var(--bg-input);border-radius:6px;font-size:0.8rem;">
                            <div style="font-weight:600;margin-bottom:4px;color:var(--text-muted);">Jogo ${match.round}</div>
                            <div style="display:flex;justify-content:space-between;align-items:center;">
                                <div style="flex:1;${winnerSide === 'home' ? 'color:var(--accent);font-weight:700;' : ''}">
                                    <span class="score-team-color" style="background:${homeTeam?.color || '#888'};display:inline-block;margin-right:4px;"></span>
                                    ${esc(homeTeam?.name || '???')}
                                </div>
                                <div style="font-size:1.1rem;font-weight:800;padding:0 12px;">
                                    ${match.homeScore} × ${match.awayScore}
                                </div>
                                <div style="flex:1;text-align:right;${winnerSide === 'away' ? 'color:var(--accent);font-weight:700;' : ''}">
                                    ${esc(awayTeam?.name || '???')}
                                    <span class="score-team-color" style="background:${awayTeam?.color || '#888'};display:inline-block;margin-left:4px;"></span>
                                </div>
                            </div>
                            ${match.goals && match.goals.length > 0 ? `
                                <div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border);font-size:0.7rem;color:var(--text-secondary);">
                                    Gols: ${match.goals.map(g => esc(getPlayerNameFromTournament(g.playerId))).join(', ')}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    html += `
        </div>
        <div class="modal-actions" style="margin-top:16px;flex-direction:column;">
            ${renderTournamentSeasonToggle(t)}
            <button class="btn btn-secondary btn-block" onclick="hideModal()">Fechar</button>
        </div>
    `;

    showModal(html);
}

// ═══════════════════════════════════════════════════
// CHAMPION
// ═══════════════════════════════════════════════════
function showChampionScreen() {
    const t = state.currentTournament;
    if (!t) return;

    const standings = calculateStandings();
    if (standings.length === 0) return;

    const champion = standings[0];
    const overlay = document.getElementById('champion-overlay');
    const content = document.getElementById('champion-content');

    content.innerHTML = `
        <div class="champion-trophy">🏆</div>
        <div class="champion-title">CAMPEÃO!</div>
        <div class="champion-team-name" style="color:${champion.color}">
            ${esc(champion.name)}
        </div>
        <div class="champion-stats">
            ${champion.pts} pontos | ${champion.won}V ${champion.drawn}E ${champion.lost}D<br>
            ${champion.gf} gols feitos | ${champion.ga} gols sofridos | Saldo: ${champion.gd > 0 ? '+' : ''}${champion.gd}
        </div>
        <button class="btn btn-gold btn-lg champion-close" onclick="hideChampion()">
            Fechar
        </button>
    `;

    overlay.classList.remove('hidden');
    startConfetti();
}

function hideChampion() {
    const overlay = document.getElementById('champion-overlay');
    overlay.classList.add('hidden');
    stopConfetti();
}

// ═══════════════════════════════════════════════════
// CONFETTI ANIMATION
// ═══════════════════════════════════════════════════
let confettiAnimId = null;
let confettiPieces = [];

function startConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    confettiPieces = [];
    const colors = ['#ffd700', '#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dfe6e9', '#fd79a8', '#00b894'];

    for (let i = 0; i < 150; i++) {
        confettiPieces.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height - canvas.height,
            w: Math.random() * 10 + 5,
            h: Math.random() * 6 + 3,
            color: colors[Math.floor(Math.random() * colors.length)],
            vy: Math.random() * 3 + 2,
            vx: (Math.random() - 0.5) * 2,
            angle: Math.random() * 360,
            va: (Math.random() - 0.5) * 10,
        });
    }

    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        confettiPieces.forEach(p => {
            p.y += p.vy;
            p.x += p.vx;
            p.angle += p.va;
            if (p.y > canvas.height + 20) {
                p.y = -20;
                p.x = Math.random() * canvas.width;
            }
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate((p.angle * Math.PI) / 180);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
        });
        confettiAnimId = requestAnimationFrame(animate);
    }
    animate();
}

function stopConfetti() {
    if (confettiAnimId) {
        cancelAnimationFrame(confettiAnimId);
        confettiAnimId = null;
    }
}

// ═══════════════════════════════════════════════════
// ADMIN — USER MANAGEMENT (FIREBASE)
// ═══════════════════════════════════════════════════
async function renderAdmin() {
    const container = document.getElementById('admin-content');
    if (!isAdmin()) {
        container.innerHTML = `<div class="notice notice-warning">⚠️ Acesso restrito ao Admin.</div>`;
        return;
    }

    // Load users from Firestore
    let users = [];
    try {
        const snap = await db.collection('users').get();
        users = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    } catch (e) {
        container.innerHTML = `<div class="notice notice-warning">⚠️ Erro ao carregar usuários: ${esc(e.message)}</div>`;
        return;
    }

    container.innerHTML = `
        <div class="admin-form">
            <h3 style="margin-bottom:12px;font-size:0.95rem;">➕ Novo Usuário</h3>
            <div class="input-group">
                <input type="text" id="admin-new-displayname" placeholder="Nome de exibição" maxlength="30" autocomplete="off">
            </div>
            <div class="input-group">
                <input type="email" id="admin-new-email" placeholder="E-mail" maxlength="60" autocomplete="off">
            </div>
            <div class="input-group">
                <input type="password" id="admin-new-password" placeholder="Senha (mín. 6 caracteres)" maxlength="50" autocomplete="off">
            </div>
            <div class="input-group">
                <select id="admin-new-role">
                    <option value="user">👤 Usuário (somente visualização)</option>
                    <option value="captain">🎖️ Capitão (pode gerenciar partidas)</option>
                    <option value="admin">👑 Admin Geral (acesso total)</option>
                </select>
            </div>
            <button class="btn btn-primary btn-block" onclick="adminAddUser()">Criar Usuário</button>
        </div>

        ${renderSeasonAdminSection()}

        <div class="admin-form" style="margin-top:12px;">
            <h3 style="margin-bottom:12px;font-size:0.95rem;">🧹 Manutenção do Histórico</h3>
            <div class="notice notice-info" style="margin-bottom:10px;font-size:0.78rem;">
                Remove documentos duplicados do histórico de torneios no Firestore sem afetar os dados válidos.
            </div>
            <button class="btn btn-secondary btn-block" onclick="confirmAdminCleanupHistoryDuplicates()">Limpar Histórico Duplicado</button>
        </div>

        <h3 style="margin-bottom:10px;font-size:0.95rem;">👥 Usuários Cadastrados (${users.length})</h3>
        ${users.map(u => {
            const role = ROLES[u.role] || ROLES.user;
            const isSelf = u.uid === currentUser.uid;
            const displayName = u.displayName || u.email?.split('@')[0] || u.uid;
            return `
                <div class="admin-user-card role-${u.role || 'user'}">
                    <div class="admin-user-info">
                        <span class="admin-user-name">${esc(displayName)} ${isSelf ? '(você)' : ''}</span>
                        <span class="admin-user-role-label">${role.icon} ${role.label}</span>
                        <span style="font-size:0.7rem;color:var(--text-muted);">${esc(u.email || '')}</span>
                    </div>
                    <div class="admin-user-actions">
                        ${!isSelf ? `
                            <select onchange="adminChangeRole('${u.uid}', this.value)" style="font-size:0.75rem;padding:4px 6px;background:var(--bg-input);color:var(--text-primary);border:1px solid var(--border);border-radius:4px;">
                                <option value="user" ${u.role === 'user' ? 'selected' : ''}>Usuário</option>
                                <option value="captain" ${u.role === 'captain' ? 'selected' : ''}>Capitão</option>
                                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                            </select>
                            <button class="btn-remove" onclick="adminRemoveUser('${u.uid}', '${esc(displayName)}')" title="Remover">✕</button>
                        ` : '<span style="font-size:0.75rem;color:var(--text-muted);">—</span>'}
                    </div>
                </div>
            `;
        }).join('')}

        <div class="divider"></div>
        <div class="notice notice-info" style="font-size:0.78rem;">
            <strong>Permissões:</strong><br>
            👑 <strong>Admin Geral:</strong> Criar torneios, adicionar jogadores, editar partidas, alterar times, gerenciar usuários<br>
            🎖️ <strong>Capitão:</strong> Iniciar torneio, definir jogadores nos times, marcar gols, definir goleiros<br>
            👤 <strong>Usuário:</strong> Apenas visualizar torneios, partidas, tabela e stats
        </div>
    `;
}

async function adminAddUser() {
    if (!canManageUsers()) return;
    const displayNameEl = document.getElementById('admin-new-displayname');
    const emailEl = document.getElementById('admin-new-email');
    const passwordEl = document.getElementById('admin-new-password');
    const roleEl = document.getElementById('admin-new-role');

    const displayName = displayNameEl.value.trim();
    const email = emailEl.value.trim();
    const password = passwordEl.value;
    const role = roleEl.value;

    if (!displayName) { showToast('Informe o nome de exibição!'); return; }
    if (!email) { showToast('Informe o e-mail!'); return; }
    if (!password || password.length < 6) { showToast('Senha deve ter pelo menos 6 caracteres!'); return; }

    try {
        showToast('⏳ Criando usuário...');

        // Use a secondary Firebase app instance to create user without affecting admin's session
        const secondaryApp = firebase.initializeApp(firebase.app().options, 'SecondaryApp_' + Date.now());
        const secondaryAuth = secondaryApp.auth();

        const cred = await secondaryAuth.createUserWithEmailAndPassword(email, password);

        // Set display name
        await cred.user.updateProfile({ displayName });

        // Store user profile in Firestore
        await db.collection('users').doc(cred.user.uid).set({
            email,
            displayName,
            role,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        // Sign out and delete secondary app
        await secondaryAuth.signOut();
        await secondaryApp.delete();

        showToast(`✅ Usuário "${displayName}" criado!`);
        displayNameEl.value = '';
        emailEl.value = '';
        passwordEl.value = '';
        renderAdmin();

    } catch (e) {
        console.error('Erro ao criar usuário:', e);
        let msg = 'Erro ao criar usuário.';
        if (e.code === 'auth/email-already-in-use') msg = 'Este e-mail já está em uso!';
        else if (e.code === 'auth/weak-password') msg = 'Senha muito fraca (mín. 6 caracteres).';
        else if (e.code === 'auth/invalid-email') msg = 'E-mail inválido.';
        showToast(`❌ ${msg}`);
    }
}

function adminRemoveUser(uid, displayName) {
    if (!canManageUsers()) return;
    if (uid === currentUser.uid) { showToast('Não pode remover a si mesmo!'); return; }

    showModal(`
        <div class="modal-title">⚠️ Remover Usuário?</div>
        <p style="text-align:center;color:var(--text-secondary);margin-bottom:16px;">
            Tem certeza que deseja remover <strong>${esc(displayName)}</strong>?<br>
            <small style="color:var(--text-muted);">O perfil será removido do Firestore. O usuário não poderá mais acessar.</small>
        </p>
        <div class="modal-actions">
            <button class="btn btn-secondary" onclick="hideModal()">Cancelar</button>
            <button class="btn btn-danger" onclick="confirmAdminRemoveUser('${uid}', '${esc(displayName)}')">Remover</button>
        </div>
    `);
}

async function confirmAdminRemoveUser(uid, displayName) {
    try {
        await db.collection('users').doc(uid).delete();
        hideModal();
        showToast(`Usuário "${displayName}" removido.`);
        renderAdmin();
    } catch (e) {
        console.error('Erro ao remover:', e);
        showToast('Erro ao remover usuário.');
    }
}

async function adminChangeRole(uid, newRole) {
    if (!canManageUsers()) return;
    try {
        await db.collection('users').doc(uid).update({ role: newRole });
        showToast(`Perfil alterado para ${ROLES[newRole]?.label || newRole}.`);
        renderAdmin();
    } catch (e) {
        console.error('Erro ao alterar perfil:', e);
        showToast('Erro ao alterar perfil.');
    }
}

// ═══════════════════════════════════════════════════
// MODAL
// ═══════════════════════════════════════════════════
function showModal(html) {
    const overlay = document.getElementById('modal-overlay');
    const content = document.getElementById('modal-content');
    content.innerHTML = html;
    overlay.classList.remove('hidden');
}

function hideModal() {
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.add('hidden');
}

// ═══════════════════════════════════════════════════
// UTILITY
// ═══════════════════════════════════════════════════
function esc(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function getContrastColor(hex) {
    // Simple contrast calculation
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5 ? '#1a1a1a' : '#ffffff';
}

// ═══════════════════════════════════════════════════
// INITIALIZATION (FIREBASE)
// ═══════════════════════════════════════════════════
function init() {
    // Wire up nav buttons
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Player input
    const playerInput = document.getElementById('input-player-name');
    const addBtn = document.getElementById('btn-add-player');

    addBtn.addEventListener('click', () => {
        addPlayer(playerInput.value);
        playerInput.value = '';
        playerInput.focus();
    });

    playerInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            addPlayer(playerInput.value);
            playerInput.value = '';
        }
    });

    // Modal close on overlay click
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) hideModal();
    });

    // Login button
    document.getElementById('btn-login').addEventListener('click', handleLoginClick);
    document.getElementById('login-password').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleLoginClick();
    });
    document.getElementById('login-email').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('login-password').focus();
    });

    // Google login button
    document.getElementById('btn-google-login').addEventListener('click', async () => {
        const errorEl = document.getElementById('login-error');
        errorEl.classList.add('hidden');
        const result = await doGoogleLogin();
        if (!result.success && result.message) {
            errorEl.textContent = result.message;
            errorEl.classList.remove('hidden');
        }
    });

    // Capture redirect auth errors (if popup fallback was used)
    auth.getRedirectResult().catch((e) => {
        console.error('Google redirect result error:', e);
        const msg = getGoogleAuthErrorMessage(e);
        if (!msg) return;
        const errorEl = document.getElementById('login-error');
        errorEl.textContent = msg;
        errorEl.classList.remove('hidden');
    });

    // Logout button
    document.getElementById('btn-logout').addEventListener('click', logout);

    // Firebase Auth state observer — replaces loadSession()
    auth.onAuthStateChanged(async (firebaseUser) => {
        if (firebaseUser) {
            // User is signed in — load profile from Firestore
            try {
                const userDoc = await db.collection('users').doc(firebaseUser.uid).get();
                if (userDoc.exists) {
                    const data = userDoc.data();
                    currentUser = {
                        uid: firebaseUser.uid,
                        email: firebaseUser.email,
                        displayName: data.displayName || firebaseUser.displayName || firebaseUser.email.split('@')[0],
                        role: data.role || 'user'
                    };
                } else {
                    // Profile doc missing — auto-create as first user = admin, otherwise user
                    const snap = await db.collection('users').get();
                    const autoRole = snap.size === 0 ? 'admin' : 'user';
                    const profile = {
                        email: firebaseUser.email,
                        displayName: firebaseUser.displayName || firebaseUser.email.split('@')[0],
                        role: autoRole,
                        createdAt: firebase.firestore.FieldValue.serverTimestamp()
                    };
                    await db.collection('users').doc(firebaseUser.uid).set(profile);
                    currentUser = { uid: firebaseUser.uid, email: firebaseUser.email, displayName: profile.displayName, role: autoRole };
                }

                await loadState();
                resumeMatchTimerIfNeeded();
                await migrateLocalStorageToFirestore();
                startRealtimeSync();
                showAppScreen();

            } catch (e) {
                console.error('Erro ao carregar perfil do usuário:', e);
                // Fallback — keep basic info
                currentUser = {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email,
                    displayName: firebaseUser.displayName || firebaseUser.email.split('@')[0],
                    role: 'user'
                };
                await loadState();
                resumeMatchTimerIfNeeded();
                showAppScreen();
            }
        } else {
            // User is signed out
            currentUser = null;
            stopRealtimeSync();
            showLoginScreen();
        }
    });
}

async function handleLoginClick() {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');

    if (!email || !password) {
        errorEl.textContent = 'Preencha e-mail e senha.';
        errorEl.classList.remove('hidden');
        return;
    }

    errorEl.classList.add('hidden');

    const result = await doLogin(email, password);
    if (!result.success) {
        errorEl.textContent = result.message;
        errorEl.classList.remove('hidden');
    }
    // If successful, onAuthStateChanged fires automatically and handles the rest
}

// Start the app
document.addEventListener('DOMContentLoaded', init);
