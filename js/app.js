import { DEFAULT_ROOM_ID, JERSEY_THEMES, MODALITIES, PITCH_SURFACES, TEAM_CRESTS } from './config.js';
import { autoPickBestLineup, autoPickMixedLineup, drawBalancedTeams, formatDrawForWhatsApp } from './draw.js';
import { exportLineupPng, exportPlayerCardPng } from './export.js';
import { createCloudSync } from './firebase.js';
import { formatTimer, playWhistleSound } from './match.js';
import {
    addSavedRoom,
    ensureRoomInProfile,
    generateUniqueRoomId,
    loadUserProfile,
    removeSavedRoom,
    removeSharedRoom,
    saveUserProfile,
    sanitizeProfile
} from './profile.js';
import {
    buildRoomShareUrl,
    calcPlayerAvg,
    calcTeamAvg,
    compressImageFileToDataUrl,
    createDefaultSkills,
    escapeHtml,
    getActiveModality,
    getActiveSlots,
    getDefaultState,
    getFormationKey,
    getPlayerSkills,
    getPlayerStats,
    getRoomIdFromUrl,
    getSampleState,
    getSkillDefs,
    getSlotPosition,
    getSortedRanking,
    isNaturalGoalkeeper,
    isReadOnlyFromUrl,
    loadLegacyBackupState,
    loadLocalState,
    normalizePositions,
    normalizeSkills,
    recordPlayerStat,
    resolvePitchSurface,
    sanitizeRoomId,
    sanitizeState,
    saveLocalState,
    setRoomInUrl
} from './state.js';

(function () {
    'use strict';

    let currentRoomId = getRoomIdFromUrl();
    const isReadOnly = isReadOnlyFromUrl();
    let activeTab = 'pitch';
    let state = loadLocalState(currentRoomId);
    let userProfile = ensureRoomInProfile(loadUserProfile(), currentRoomId, state.teamName);
    let newTeamDraft = { modality: '11', jerseyTheme: 'royal', base: 'empty' };
    let editingContext = null;
    let viewingCardContext = null;
    let shareTargetContext = null;
    let shareReadOnlyFlag = false;
    let confirmCallback = null;
    let toastTimer = null;
    let drawSelection = new Set();
    let lastDrawResult = null;
    let dragState = null;

    // Estado do Modo Jogo & Ranking
    let matchPresetSeconds = 600;
    let matchTimerSeconds = 600;
    let matchIntervalId = null;
    let matchScore = { A: 0, B: 0, log: [] };
    let pendingGoalTeam = null;
    let rankingSortBy = 'mvp';

    // Prancheta Tática
    let tacticMode = false;
    let tacticTool = 'move';
    let arrowDraft = null;
    let ballPos = { x: 50, y: 50 };
    let ballDrag = false;

    const el = {
        teamCrestBadge: document.getElementById('teamCrestBadge'),
        teamNameInput: document.getElementById('teamNameInput'),
        readOnlyBanner: document.getElementById('readOnlyBanner'),
        legacyRecoveryBanner: document.getElementById('legacyRecoveryBanner'),
        legacyBannerText: document.getElementById('legacyBannerText'),
        btnBannerRecoverLegacy: document.getElementById('btnBannerRecoverLegacy'),
        btnDismissLegacyBanner: document.getElementById('btnDismissLegacyBanner'),
        statusDot: document.getElementById('statusDot'),
        statusText: document.getElementById('statusText'),
        btnRoomChip: document.getElementById('btnRoomChip'),
        roomChipLabel: document.getElementById('roomChipLabel'),
        countText: document.getElementById('countText'),
        overallRating: document.getElementById('overallRating'),
        btnUserProfile: document.getElementById('btnUserProfile'),
        headerProfileContent: document.getElementById('headerProfileContent'),
        btnJerseyPicker: document.getElementById('btnJerseyPicker'),
        btnExportPng: document.getElementById('btnExportPng'),
        btnShareRoom: document.getElementById('btnShareRoom'),
        modalityBar: document.getElementById('modalityBar'),
        formationBar: document.getElementById('formationBar'),

        pitchContainer: document.getElementById('pitchContainer'),
        tacticOverlay: document.getElementById('tacticOverlay'),
        tacticBall: document.getElementById('tacticBall'),
        tacticSideDock: document.getElementById('tacticSideDock'),
        pitchPlayers: document.getElementById('pitchPlayers'),
        btnAutoBest: document.getElementById('btnAutoBest'),
        btnAutoMixed: document.getElementById('btnAutoMixed'),
        btnTacticMode: document.getElementById('btnTacticMode'),
        tacticToolbar: document.getElementById('tacticToolbar'),
        btnClearArrows: document.getElementById('btnClearArrows'),
        btnResetPositions: document.getElementById('btnResetPositions'),

        reservesTitle: document.getElementById('reservesTitle'),
        reservesList: document.getElementById('reservesList'),
        btnAddReserve: document.getElementById('btnAddReserve'),

        drawCountTitle: document.getElementById('drawCountTitle'),
        btnSelectAllDraw: document.getElementById('btnSelectAllDraw'),
        btnClearAllDraw: document.getElementById('btnClearAllDraw'),
        drawChecklist: document.getElementById('drawChecklist'),
        btnRunDraw: document.getElementById('btnRunDraw'),
        drawResultBox: document.getElementById('drawResultBox'),
        drawTeamsGrid: document.getElementById('drawTeamsGrid'),
        btnCopyDraw: document.getElementById('btnCopyDraw'),

        // Match & Ranking
        timerPresets: document.getElementById('timerPresets'),
        matchTimerDisplay: document.getElementById('matchTimerDisplay'),
        btnTimerToggle: document.getElementById('btnTimerToggle'),
        btnTimerReset: document.getElementById('btnTimerReset'),
        btnWhistle: document.getElementById('btnWhistle'),
        btnResetMatch: document.getElementById('btnResetMatch'),
        scoreAVal: document.getElementById('scoreAVal'),
        scoreBVal: document.getElementById('scoreBVal'),
        matchGoalLog: document.getElementById('matchGoalLog'),
        rankingSortBar: document.getElementById('rankingSortBar'),
        rankingList: document.getElementById('rankingList'),
        btnAddPresence: document.getElementById('btnAddPresence'),
        btnResetRanking: document.getElementById('btnResetRanking'),

        squadStartersTitle: document.getElementById('squadStartersTitle'),
        squadStartersList: document.getElementById('squadStartersList'),
        squadReservesList: document.getElementById('squadReservesList'),
        btnBackToPitch: document.getElementById('btnBackToPitch'),
        btnNewTeam: document.getElementById('btnNewTeam'),
        teamsPageList: document.getElementById('teamsPageList'),
        sharedTeamsSection: document.getElementById('sharedTeamsSection'),
        sharedTeamsList: document.getElementById('sharedTeamsList'),
        btnExportJson: document.getElementById('btnExportJson'),
        btnImportJson: document.getElementById('btnImportJson'),
        inputImportJson: document.getElementById('inputImportJson'),
        btnRecoverLegacy: document.getElementById('btnRecoverLegacy'),
        btnResetDefault: document.getElementById('btnResetDefault'),
        btnClearAll: document.getElementById('btnClearAll'),

        // Player Sheet
        playerSheet: document.getElementById('playerSheet'),
        sheetTitle: document.getElementById('sheetTitle'),
        sheetSubtitle: document.getElementById('sheetSubtitle'),
        btnOpenCardFromEdit: document.getElementById('btnOpenCardFromEdit'),
        playerPhotoPreview: document.getElementById('playerPhotoPreview'),
        btnPickPlayerPhoto: document.getElementById('btnPickPlayerPhoto'),
        btnRemovePlayerPhoto: document.getElementById('btnRemovePlayerPhoto'),
        inputPlayerPhoto: document.getElementById('inputPlayerPhoto'),
        inputPlayerName: document.getElementById('inputPlayerName'),
        inputPlayerNumber: document.getElementById('inputPlayerNumber'),
        captainToggleRow: document.getElementById('captainToggleRow'),
        inputIsCaptain: document.getElementById('inputIsCaptain'),
        reserveRoleGroup: document.getElementById('reserveRoleGroup'),
        roleSelector: document.getElementById('roleSelector'),
        footSelector: document.getElementById('footSelector'),
        inputPlayerBio: document.getElementById('inputPlayerBio'),
        skillsBoxTitle: document.getElementById('skillsBoxTitle'),
        sheetAvgBadge: document.getElementById('sheetAvgBadge'),
        skillsEditorList: document.getElementById('skillsEditorList'),
        btnSwapFromStarter: document.getElementById('btnSwapFromStarter'),
        btnRemovePlayer: document.getElementById('btnRemovePlayer'),
        btnSavePlayer: document.getElementById('btnSavePlayer'),

        // Player Card Sheet
        playerCardSheet: document.getElementById('playerCardSheet'),
        playerCardSheetSub: document.getElementById('playerCardSheetSub'),
        playerCardContent: document.getElementById('playerCardContent'),
        btnEditFromCard: document.getElementById('btnEditFromCard'),
        btnExportCardPng: document.getElementById('btnExportCardPng'),

        // Profile Sheet
        profileSheet: document.getElementById('profileSheet'),
        profileCloudLoggedOut: document.getElementById('profileCloudLoggedOut'),
        profileCloudLoggedIn: document.getElementById('profileCloudLoggedIn'),
        inputProfileHandle: document.getElementById('inputProfileHandle'),
        inputProfilePin: document.getElementById('inputProfilePin'),
        btnProfileCloudLogin: document.getElementById('btnProfileCloudLogin'),
        profileCloudBadge: document.getElementById('profileCloudBadge'),
        btnProfileCloudLogout: document.getElementById('btnProfileCloudLogout'),
        coachPhotoPreview: document.getElementById('coachPhotoPreview'),
        inputCoachName: document.getElementById('inputCoachName'),
        btnPickCoachPhoto: document.getElementById('btnPickCoachPhoto'),
        btnRemoveCoachPhoto: document.getElementById('btnRemoveCoachPhoto'),
        inputCoachPhoto: document.getElementById('inputCoachPhoto'),
        googleAuthInfo: document.getElementById('googleAuthInfo'),
        btnGoogleAuth: document.getElementById('btnGoogleAuth'),
        btnSaveCurrentRoom: document.getElementById('btnSaveCurrentRoom'),
        savedRoomsList: document.getElementById('savedRoomsList'),

        // Share Profile Sheet
        shareProfileSheet: document.getElementById('shareProfileSheet'),
        shareProfileSub: document.getElementById('shareProfileSub'),
        inputTargetHandle: document.getElementById('inputTargetHandle'),
        sharePermissionGroup: document.getElementById('sharePermissionGroup'),
        btnConfirmShareProfile: document.getElementById('btnConfirmShareProfile'),

        // Swap Sheet
        swapSheet: document.getElementById('swapSheet'),
        swapTitle: document.getElementById('swapTitle'),
        swapSubtitle: document.getElementById('swapSubtitle'),
        swapList: document.getElementById('swapList'),

        // Room Sheet
        roomSheet: document.getElementById('roomSheet'),
        roomCurrentName: document.getElementById('roomCurrentName'),
        btnCopyRoomLink: document.getElementById('btnCopyRoomLink'),
        btnCopyReadOnlyLink: document.getElementById('btnCopyReadOnlyLink'),
        btnForceSyncCloud: document.getElementById('btnForceSyncCloud'),
        inputRoomCode: document.getElementById('inputRoomCode'),
        btnJoinRoom: document.getElementById('btnJoinRoom'),
        btnRandomRoom: document.getElementById('btnRandomRoom'),

        // Visual Sheet (Uniforme, Piso, Escudo)
        jerseySheet: document.getElementById('jerseySheet'),
        jerseyOptionsGrid: document.getElementById('jerseyOptionsGrid'),
        surfaceOptionsGrid: document.getElementById('surfaceOptionsGrid'),
        crestOptionsGrid: document.getElementById('crestOptionsGrid'),

        // Goal Sheet
        goalSheet: document.getElementById('goalSheet'),
        goalSheetSubtitle: document.getElementById('goalSheetSubtitle'),
        selectGoalScorer: document.getElementById('selectGoalScorer'),
        selectGoalAssist: document.getElementById('selectGoalAssist'),
        btnSaveGoal: document.getElementById('btnSaveGoal'),

        // New Team Sheet
        newTeamSheet: document.getElementById('newTeamSheet'),
        inputNewTeamName: document.getElementById('inputNewTeamName'),
        newTeamModality: document.getElementById('newTeamModality'),
        newTeamJerseyGrid: document.getElementById('newTeamJerseyGrid'),
        newTeamBase: document.getElementById('newTeamBase'),
        btnCreateNewTeam: document.getElementById('btnCreateNewTeam'),

        // Confirm Sheet
        confirmSheet: document.getElementById('confirmSheet'),
        confirmTitle: document.getElementById('confirmTitle'),
        confirmDesc: document.getElementById('confirmDesc'),
        btnConfirmAction: document.getElementById('btnConfirmAction'),

        toast: document.getElementById('toast')
    };

    function handleRemoteProfile(remoteData) {
        if (!remoteData) return;
        const prevSharedLen = (userProfile.sharedWithMe || []).length;
        userProfile = saveUserProfile({
            ...remoteData,
            handle: userProfile.handle || remoteData.handle,
            pin: userProfile.pin || remoteData.pin
        });
        renderHeaderProfile();
        if (activeTab === 'teams') renderTeamsPage();
        if (el.profileSheet.classList.contains('open')) openProfileSheet();
        if ((userProfile.sharedWithMe || []).length > prevSharedLen) {
            showToast('Você recebeu uma nova escalação compartilhada!');
        }
    }

    const cloudSync = createCloudSync({
        getLocalState: () => state,
        onRemoteState: (remoteData) => {
            state = sanitizeState(remoteData);
            saveLocalState(currentRoomId, state);
            syncDrawSelectionWithSquad();
            renderAll();
        },
        onStatus: setStatus,
        onReady: () => {
            if (userProfile.handle) {
                cloudSync.subscribeCloudProfile(userProfile.handle, handleRemoteProfile);
            }
        }
    });

    // =========================================================================
    // UTILITÁRIOS DE UI
    // =========================================================================
    function starIconSvg(size = 12) {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`;
    }

    let svgUidCounter = 0;
    function renderJerseySvg({ theme, isGk = false, isEmpty = false, number = '', size = 48 }) {
        if (isEmpty) {
            return `
                <svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
                    <path d="M21 10 L26 14 Q32 18 38 14 L43 10 L56 18 L51 31 L45 28 L45 55 L19 55 L19 28 L13 31 L8 18 Z"
                          fill="rgba(15, 23, 42, 0.72)" stroke="rgba(255, 255, 255, 0.6)" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"/>
                    <text x="32" y="39" text-anchor="middle" fill="rgba(255,255,255,0.88)" font-size="22" font-weight="800">+</text>
                </svg>
            `;
        }

        const uid = ++svgUidCounter;
        const activeTheme = isGk
            ? { start: '#f59e0b', end: '#b45309', border: '#fef3c7', text: '#ffffff', collar: '#111827', pattern: 'solid', stripeColor: '#d97706' }
            : (theme || JERSEY_THEMES.emerald);

        const shirtPath = 'M21 10 L26 14 Q32 18 38 14 L43 10 L56 18 L51 31 L45 28 L45 55 L19 55 L19 28 L13 31 L8 18 Z';
        let patternMarkup = '';
        if (activeTheme.pattern === 'hoops') {
            patternMarkup = `
                <rect x="6" y="21" width="52" height="7" fill="${activeTheme.stripeColor}" opacity="0.92"/>
                <rect x="6" y="35" width="52" height="7" fill="${activeTheme.stripeColor}" opacity="0.92"/>
                <rect x="6" y="49" width="52" height="7" fill="${activeTheme.stripeColor}" opacity="0.92"/>
            `;
        } else if (activeTheme.pattern === 'stripes') {
            patternMarkup = `
                <rect x="19" y="8" width="6" height="50" fill="${activeTheme.stripeColor}" opacity="0.9"/>
                <rect x="29" y="8" width="6" height="50" fill="${activeTheme.stripeColor}" opacity="0.9"/>
                <rect x="39" y="8" width="6" height="50" fill="${activeTheme.stripeColor}" opacity="0.9"/>
            `;
        } else if (activeTheme.pattern === 'sash') {
            patternMarkup = `
                <polygon points="10,14 22,10 50,55 38,55" fill="${activeTheme.stripeColor}" opacity="0.88"/>
            `;
        }

        const displayNum = escapeHtml(String(number));
        const hasDarkNum = activeTheme.text === '#0f172a' || activeTheme.text === '#082f49';
        const numStroke = hasDarkNum ? 'rgba(255,255,255,0.6)' : 'rgba(9,13,22,0.75)';

        return `
            <svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
                <defs>
                    <linearGradient id="jgrad-${uid}" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="${activeTheme.start}"/>
                        <stop offset="100%" stop-color="${activeTheme.end}"/>
                    </linearGradient>
                    <clipPath id="jclip-${uid}">
                        <path d="${shirtPath}"/>
                    </clipPath>
                </defs>
                <g clip-path="url(#jclip-${uid})">
                    <rect x="0" y="0" width="64" height="64" fill="url(#jgrad-${uid})"/>
                    ${patternMarkup}
                    <path d="M8 18 L32 8 L32 56 L8 56 Z" fill="rgba(255,255,255,0.08)"/>
                </g>
                <path d="${shirtPath}" fill="none" stroke="${activeTheme.border}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M21 10 L26 14 Q32 19 38 14 L43 10" fill="none" stroke="${activeTheme.collar}" stroke-width="3" stroke-linecap="round"/>
                ${displayNum ? `
                    <text x="32" y="39" text-anchor="middle" dominant-baseline="middle"
                          fill="${activeTheme.text}" stroke="${numStroke}" stroke-width="2.5" paint-order="stroke"
                          font-size="16" font-weight="900" font-family="-apple-system, BlinkMacSystemFont, sans-serif">${displayNum}</text>
                ` : ''}
            </svg>
        `;
    }

    function showToast(msg) {
        el.toast.textContent = msg;
        el.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            el.toast.classList.remove('show');
        }, 2300);
    }

    function setStatus(mode, text) {
        el.statusDot.className = 'status-dot' + (mode ? ' ' + mode : '');
        el.statusText.textContent = text;
    }

    function applyJerseyTheme() {
        const theme = JERSEY_THEMES[state.jerseyTheme] || JERSEY_THEMES.emerald;
        const root = document.documentElement.style;
        root.setProperty('--jersey-start', theme.start);
        root.setProperty('--jersey-end', theme.end);
        root.setProperty('--jersey-border', theme.border);
        root.setProperty('--jersey-text', theme.text);
    }

    function guardEditable() {
        if (!isReadOnly) return true;
        showToast('Modo somente leitura');
        return false;
    }

    function persistState({ cloud = 'now' } = {}) {
        if (isReadOnly) return;
        state.updatedAt = Date.now();
        saveLocalState(currentRoomId, state);
        const prevRoomsJson = JSON.stringify(userProfile.savedRooms);
        userProfile = ensureRoomInProfile(userProfile, currentRoomId, state.teamName);
        if (userProfile.handle && JSON.stringify(userProfile.savedRooms) !== prevRoomsJson) {
            cloudSync.saveCloudProfile(userProfile);
        }
        if (cloud === 'now') {
            cloudSync.pushNow(state);
        } else if (cloud === 'debounce') {
            cloudSync.schedulePush(state, 500);
        }
    }

    // =========================================================================
    // RENDERIZAÇÃO
    // =========================================================================
    function renderHeader() {
        if (document.activeElement !== el.teamNameInput) {
            el.teamNameInput.value = state.teamName;
        }

        const mod = getActiveModality(state);
        let startersCount = 0;
        for (let i = 0; i < mod.count; i++) {
            if (state.starters[i] && state.starters[i].name) startersCount++;
        }

        el.teamCrestBadge.textContent = (TEAM_CRESTS[state.teamCrest] || TEAM_CRESTS.shield).symbol;
        el.roomChipLabel.textContent = currentRoomId === DEFAULT_ROOM_ID ? 'Principal' : currentRoomId;
        el.countText.textContent = `${startersCount}/${mod.count} • ${state.reserves.length} res`;
        el.overallRating.textContent = calcTeamAvg(state).toFixed(1);

        el.modalityBar.querySelectorAll('.modality-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.modality === mod.id);
        });

        const formations = Object.keys(mod.formations);
        el.formationBar.innerHTML = formations.map(form => `
            <button type="button" class="formation-btn ${form === state.formation ? 'active' : ''}" data-formation="${form}">
                ${form}
            </button>
        `).join('');
    }

    function renderTacticOverlay() {
        const markerDef = `
            <defs>
                <marker id="tacticArrowHead" markerWidth="4" markerHeight="4" refX="2.8" refY="2" orient="auto">
                    <polygon points="0 0, 4 2, 0 4" fill="#fbbf24"/>
                </marker>
            </defs>
        `;
        const linesHtml = (state.tacticArrows || []).map(a => `
            <line x1="${a.x1}" y1="${a.y1}" x2="${a.x2}" y2="${a.y2}"
                  stroke="${a.color || '#fbbf24'}" stroke-width="1.2"
                  stroke-dasharray="2.2 1.4" stroke-linecap="round"
                  marker-end="url(#tacticArrowHead)"/>
        `).join('');

        const draftHtml = arrowDraft
            ? `<line id="tacticDraftLine" x1="${arrowDraft.x1}" y1="${arrowDraft.y1}" x2="${arrowDraft.x2}" y2="${arrowDraft.y2}"
                  stroke="${arrowDraft.color || '#fbbf24'}" stroke-width="1.2"
                  stroke-dasharray="2.2 1.4" stroke-linecap="round"
                  marker-end="url(#tacticArrowHead)"/>`
            : '';

        el.tacticOverlay.innerHTML = markerDef + linesHtml + draftHtml;
        el.tacticOverlay.classList.toggle('drawing-mode', tacticMode && tacticTool === 'arrow');
        el.tacticBall.style.display = tacticMode ? 'flex' : 'none';
        el.tacticBall.style.left = `${ballPos.x}%`;
        el.tacticBall.style.top = `${ballPos.y}%`;
        el.tacticToolbar.style.display = tacticMode ? 'flex' : 'none';
        el.btnTacticMode.classList.toggle('active', tacticMode);
    }

    function renderPitch() {
        const slots = getActiveSlots(state);
        const theme = JERSEY_THEMES[state.jerseyTheme] || JERSEY_THEMES.emerald;
        el.pitchContainer.dataset.modality = state.modality || '11';
        el.pitchContainer.dataset.surface = resolvePitchSurface(state);
        let html = '';

        slots.forEach((slot, idx) => {
            const pos = getSlotPosition(state, idx);
            const player = state.starters[idx];
            const isGk = idx === 0;
            const hasPlayer = Boolean(player && player.name);
            const avg = hasPlayer ? calcPlayerAvg(player, isGk).toFixed(1) : '';
            const num = hasPlayer ? (player.number || (idx + 1)) : '';

            html += `
                <button
                    type="button"
                    class="player-node"
                    style="left:${pos.x}%;top:${pos.y}%;"
                    data-starter-index="${idx}"
                    aria-label="${hasPlayer ? escapeHtml(player.name) : 'Adicionar ' + slot.label}"
                >
                    <div class="player-shirt-wrap">
                        ${renderJerseySvg({ theme, isGk, isEmpty: !hasPlayer, number: num, size: 50 })}
                        ${hasPlayer && player.isCaptain ? '<span class="captain-badge" title="Capitão">C</span>' : ''}
                        ${hasPlayer ? `<span class="player-star-pill">${starIconSvg(9)}${avg}</span>` : ''}
                    </div>
                    <div class="player-tag">
                        <span class="player-tag-name">${hasPlayer ? escapeHtml(player.name) : 'Vazio'}</span>
                        <span class="player-tag-role">${slot.role}</span>
                    </div>
                </button>
            `;
        });

        el.pitchPlayers.innerHTML = html;
        renderTacticOverlay();
    }

    function renderReserves() {
        el.reservesTitle.textContent = `Banco de Reservas (${state.reserves.length})`;

        if (state.reserves.length === 0) {
            el.reservesList.innerHTML = `
                <div class="empty-box">
                    Nenhum jogador no banco de reservas.<br>
                    Toque em <strong>+ Adicionar Reserva</strong> acima para cadastrar.
                </div>
            `;
            return;
        }

        el.reservesList.innerHTML = state.reserves.map((res, idx) => {
            const isGk = isNaturalGoalkeeper(res);
            const avg = calcPlayerAvg(res, isGk).toFixed(1);
            const posLabel = normalizePositions(res.positions, isGk, res.prefRole).join(' / ');
            return `
                <div class="player-card">
                    <div class="card-top">
                        <div class="card-avatar ${isGk ? 'is-gk' : ''}">${escapeHtml(res.number || '--')}</div>
                        <div class="card-info">
                            <div class="card-name">${escapeHtml(res.name)}</div>
                            <div class="card-sub">
                                <span class="role-chip ${isGk ? 'is-gk' : ''}">${escapeHtml(posLabel)}</span>
                                <span>${isGk ? 'Goleiro' : 'Jogador de Linha'}</span>
                            </div>
                        </div>
                        <div class="card-avg">${starIconSvg(13)} ${avg}</div>
                    </div>
                    <div class="card-actions">
                        <button type="button" class="btn-card accent" data-escalar-reserve="${idx}">Escalar</button>
                        <button type="button" class="btn-card" data-card-reserve="${idx}">Carta</button>
                        <button type="button" class="btn-card" data-edit-reserve="${idx}">Editar</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function buildSkillsGridHtml(player, isGk) {
        const defs = getSkillDefs(isGk);
        const skills = getPlayerSkills(player, isGk);
        return `
            <div class="skills-grid">
                ${defs.map(s => {
            const val = skills[s.key];
            const pct = (val / 5) * 100;
            return `
                        <div class="skill-mini">
                            <div class="skill-mini-head">
                                <span>${s.label}</span>
                                <span class="skill-mini-val">${val}★</span>
                            </div>
                            <div class="skill-bar-bg">
                                <div class="skill-bar-fill ${isGk ? 'is-gk' : ''}" style="width:${pct}%"></div>
                            </div>
                        </div>
                    `;
        }).join('')}
            </div>
        `;
    }

    function renderSquad() {
        const slots = getActiveSlots(state);
        const mod = getActiveModality(state);
        el.squadStartersTitle.textContent = `${mod.count} Titulares (${mod.label})`;

        el.squadStartersList.innerHTML = slots.map((slot, idx) => {
            const p = state.starters[idx];
            const isGk = idx === 0;
            if (!p || !p.name) {
                return `
                    <div class="player-card" style="opacity:0.75;">
                        <div class="card-top">
                            <div class="card-avatar ${isGk ? 'is-gk' : ''}">+</div>
                            <div class="card-info">
                                <div class="card-name">Posição vazia</div>
                                <div class="card-sub">
                                    <span class="role-chip ${isGk ? 'is-gk' : ''}">${slot.role}</span>
                                    <span>${slot.label}</span>
                                </div>
                            </div>
                            <button type="button" class="btn-card accent" style="flex:0 0 auto;padding:7px 12px;" data-starter-index="${idx}">Escalar</button>
                        </div>
                    </div>
                `;
            }

            const avg = calcPlayerAvg(p, isGk).toFixed(1);
            const posList = normalizePositions(p.positions, isGk, slot.role).join(' / ');
            return `
                <div class="player-card" data-starter-index="${idx}" style="cursor:pointer;">
                    <div class="card-top">
                        <div class="card-avatar ${isGk ? 'is-gk' : ''}">${escapeHtml(p.number || (idx + 1))}</div>
                        <div class="card-info">
                            <div class="card-name">${escapeHtml(p.name)}</div>
                            <div class="card-sub">
                                <span class="role-chip ${isGk ? 'is-gk' : ''}">${slot.role}</span>
                                ${p.isCaptain ? '<span class="captain-chip">CAP</span>' : ''}
                                <span>${escapeHtml(posList)}</span>
                            </div>
                        </div>
                        <div class="card-avg">${starIconSvg(13)} ${avg}</div>
                    </div>
                    ${buildSkillsGridHtml(p, isGk)}
                </div>
            `;
        }).join('');

        if (state.reserves.length === 0) {
            el.squadReservesList.innerHTML = `<div class="empty-box">Nenhum reserva cadastrado.</div>`;
        } else {
            el.squadReservesList.innerHTML = state.reserves.map((res, idx) => {
                const isGk = isNaturalGoalkeeper(res);
                const avg = calcPlayerAvg(res, isGk).toFixed(1);
                const posList = normalizePositions(res.positions, isGk, res.prefRole).join(' / ');
                return `
                    <div class="player-card" data-edit-reserve="${idx}" style="cursor:pointer;">
                        <div class="card-top">
                            <div class="card-avatar ${isGk ? 'is-gk' : ''}">${escapeHtml(res.number || '--')}</div>
                            <div class="card-info">
                                <div class="card-name">${escapeHtml(res.name)}</div>
                                <div class="card-sub">
                                    <span class="role-chip ${isGk ? 'is-gk' : ''}">${escapeHtml(posList)}</span>
                                    <span>Banco de Reservas</span>
                                </div>
                            </div>
                            <div class="card-avg">${starIconSvg(13)} ${avg}</div>
                        </div>
                        ${buildSkillsGridHtml(res, isGk)}
                    </div>
                `;
            }).join('');
        }
    }

    // =========================================================================
    // ABA SORTEIO (PRESENÇA + BALANCEAMENTO)
    // =========================================================================
    function getAllSquadPool() {
        const mod = getActiveModality(state);
        const pool = [];
        for (let i = 0; i < mod.count; i++) {
            const p = state.starters[i];
            if (p && p.name) {
                const isGk = i === 0;
                pool.push({
                    uid: `s-${i}`,
                    name: p.name,
                    number: p.number || (i + 1),
                    isGk,
                    avg: calcPlayerAvg(p, isGk)
                });
            }
        }
        state.reserves.forEach((r, idx) => {
            if (r && r.name) {
                const isGk = r.prefRole === 'GOL';
                pool.push({
                    uid: `r-${r.id || idx}`,
                    name: r.name,
                    number: r.number || 12,
                    isGk,
                    avg: calcPlayerAvg(r, isGk)
                });
            }
        });
        return pool;
    }

    function syncDrawSelectionWithSquad() {
        const pool = getAllSquadPool();
        if (drawSelection.size === 0) {
            pool.forEach(p => drawSelection.add(p.uid));
            return;
        }
        const validIds = new Set(pool.map(p => p.uid));
        for (const id of [...drawSelection]) {
            if (!validIds.has(id)) drawSelection.delete(id);
        }
    }

    function renderDraw() {
        const pool = getAllSquadPool();
        const selectedCount = pool.filter(p => drawSelection.has(p.uid)).length;
        el.drawCountTitle.textContent = `Presentes (${selectedCount}/${pool.length})`;

        if (pool.length === 0) {
            el.drawChecklist.innerHTML = `<div class="empty-box" style="grid-column:1/-1;">Cadastre jogadores no campo ou reservas para sortear.</div>`;
            return;
        }

        el.drawChecklist.innerHTML = pool.map(p => {
            const checked = drawSelection.has(p.uid);
            return `
                <label class="draw-check-item ${checked ? 'checked' : ''}">
                    <span class="draw-check-left">
                        <input type="checkbox" data-draw-uid="${escapeHtml(p.uid)}" ${checked ? 'checked' : ''}>
                        <span class="draw-check-name">${escapeHtml(p.name)}</span>
                    </span>
                    <span style="font-size:11px;font-weight:800;color:${p.isGk ? '#fbbf24' : '#94a3b8'};">
                        ${p.isGk ? 'GOL ' : ''}${p.avg.toFixed(1)}★
                    </span>
                </label>
            `;
        }).join('');
    }

    function renderDrawResult() {
        if (!lastDrawResult) {
            el.drawResultBox.style.display = 'none';
            return;
        }
        el.drawResultBox.style.display = 'flex';
        const renderTeamCard = (title, color, players, avg) => `
            <div class="draw-team-card">
                <div class="draw-team-header">
                    <span style="color:${color};">${title}</span>
                    <span style="color:#fbbf24;">★ ${avg.toFixed(1)}</span>
                </div>
                ${players.map(p => `
                    <div class="draw-team-row">
                        <span>${escapeHtml(p.name)}${p.isGk ? ' (G)' : ''}</span>
                        <span style="color:#94a3b8;font-weight:700;">${p.avg.toFixed(1)}</span>
                    </div>
                `).join('')}
            </div>
        `;
        el.drawTeamsGrid.innerHTML =
            renderTeamCard('Time A', '#34d399', lastDrawResult.teamA, lastDrawResult.avgA) +
            renderTeamCard('Time B', '#60a5fa', lastDrawResult.teamB, lastDrawResult.avgB);
    }

    function renderMatch() {
        el.matchTimerDisplay.textContent = formatTimer(matchTimerSeconds);
        el.btnTimerToggle.textContent = matchIntervalId ? 'Pausar' : 'Iniciar';
        el.scoreAVal.textContent = String(matchScore.A);
        el.scoreBVal.textContent = String(matchScore.B);

        if (matchScore.log.length === 0) {
            el.matchGoalLog.innerHTML = '';
        } else {
            el.matchGoalLog.innerHTML = matchScore.log.slice(-6).reverse().map(item => `
                <div>⚽ <strong>Time ${item.team}</strong> (${item.time}) — ${escapeHtml(item.scorer)}${item.assist ? ` (Assist: ${escapeHtml(item.assist)})` : ''}</div>
            `).join('');
        }
    }

    function renderRanking() {
        const rows = getSortedRanking(state, rankingSortBy);
        el.rankingSortBar.querySelectorAll('[data-rank-sort]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.rankSort === rankingSortBy);
        });

        if (rows.length === 0) {
            el.rankingList.innerHTML = `<div class="empty-box" style="padding:16px;">Nenhum dado registrado ainda. Marque gols no placar ou clique em <strong>+ Presença Hoje</strong>.</div>`;
            return;
        }

        const medals = ['🥇', '🥈', '🥉'];
        el.rankingList.innerHTML = rows.map((r, i) => `
            <div class="ranking-row">
                <div class="ranking-left">
                    <span class="ranking-pos">${medals[i] || `${i + 1}º`}</span>
                    <span style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.name)}</span>
                </div>
                <div class="ranking-stats">${r.goals}G • ${r.assists}A • ${r.games}J • <span style="color:#fbbf24;">${r.mvp}pts</span></div>
            </div>
        `).join('');
    }

    function renderHeaderProfile() {
        const googleUser = cloudSync.getCurrentUser();
        const photo = userProfile.coachPhoto || googleUser?.photoURL || '';
        if (photo) {
            el.headerProfileContent.innerHTML = `<img src="${escapeHtml(photo)}" alt="Perfil">`;
        } else {
            el.headerProfileContent.textContent = '👤';
        }
    }

    function renderTeamsPage() {
        const rooms = userProfile.savedRooms || [];
        if (rooms.length === 0) {
            el.teamsPageList.innerHTML = `<div class="empty-box">Nenhum time cadastrado ainda.</div>`;
            return;
        }

        el.teamsPageList.innerHTML = rooms.map(r => {
            const isActive = r.roomId === currentRoomId;
            const tState = isActive ? state : loadLocalState(r.roomId);
            const mod = getActiveModality(tState);
            const theme = JERSEY_THEMES[tState.jerseyTheme] || JERSEY_THEMES.emerald;
            const crest = TEAM_CRESTS[tState.teamCrest] || TEAM_CRESTS.shield;
            const avg = calcTeamAvg(tState).toFixed(1);
            let activeStarters = 0;
            for (let i = 0; i < mod.count; i++) {
                if (tState.starters[i] && tState.starters[i].name) activeStarters++;
            }

            return `
                <div class="team-page-card ${isActive ? 'is-active' : ''}">
                    <div class="card-top">
                        <div class="team-crest-circle" style="background:linear-gradient(145deg,${theme.start},${theme.end});">
                            <span>${crest.symbol}</span>
                        </div>
                        <div class="card-info">
                            <div class="card-name">
                                ${escapeHtml(tState.teamName || r.teamName)}
                                ${isActive ? '<span class="team-page-badge" style="margin-left:6px;">ATIVO</span>' : ''}
                            </div>
                            <div class="card-sub">
                                <span>${mod.label} • ${tState.formation}</span>
                                <span>•</span>
                                <span>${activeStarters}/${mod.count} + ${tState.reserves.length} res</span>
                            </div>
                        </div>
                        <div class="card-avg">${starIconSvg(12)} ${avg}</div>
                    </div>
                    <div class="card-actions">
                        <button type="button" class="btn-card ${isActive ? '' : 'accent'}" data-team-open="${escapeHtml(r.roomId)}">${isActive ? 'Ver Campo' : 'Abrir'}</button>
                        ${!isReadOnly ? `<button type="button" class="btn-card" data-team-dup="${escapeHtml(r.roomId)}">Duplicar</button>` : ''}
                        <button type="button" class="btn-card" data-team-share="${escapeHtml(r.roomId)}">Enviar</button>
                        <button type="button" class="btn-card" data-team-link="${escapeHtml(r.roomId)}">Link</button>
                        ${(!isReadOnly && rooms.length > 1) ? `<button type="button" class="btn-card" style="color:#fca5a5;" data-team-del="${escapeHtml(r.roomId)}">Excluir</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');

        const sharedList = userProfile.sharedWithMe || [];
        if (sharedList.length === 0) {
            el.sharedTeamsSection.style.display = 'none';
        } else {
            el.sharedTeamsSection.style.display = 'flex';
            el.sharedTeamsList.innerHTML = sharedList.map(s => `
                <div class="team-page-card">
                    <div class="card-top">
                        <div class="card-info">
                            <div class="card-name">
                                ${escapeHtml(s.teamName)}
                                <span class="shared-meta-tag" style="margin-left:6px;">${s.readOnly ? 'Somente Leitura' : 'Colaborador'}</span>
                            </div>
                            <div class="card-sub">
                                <span>Enviado por ${s.fromHandle ? `@${escapeHtml(s.fromHandle)}` : escapeHtml(s.fromName || 'Amigo')}</span>
                            </div>
                        </div>
                    </div>
                    <div class="card-actions">
                        <button type="button" class="btn-card accent" data-shared-open="${escapeHtml(s.roomId)}" data-shared-ro="${s.readOnly ? '1' : '0'}">Abrir</button>
                        <button type="button" class="btn-card" data-shared-copy="${escapeHtml(s.roomId)}" data-shared-name="${escapeHtml(s.teamName)}">Copiar p/ Mim</button>
                        <button type="button" class="btn-card" style="color:#fca5a5;" data-shared-del="${escapeHtml(s.roomId)}">×</button>
                    </div>
                </div>
            `).join('');
        }
    }

    function setActiveTab(tab) {
        activeTab = tab;
        document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
        document.querySelectorAll('.tab-view').forEach(v => v.classList.toggle('active', v.id === `view-${tab}`));
        renderActiveTab();
    }

    function renderActiveTab() {
        if (activeTab === 'pitch') renderPitch();
        else if (activeTab === 'reserves') renderReserves();
        else if (activeTab === 'draw') renderDraw();
        else if (activeTab === 'match') {
            renderMatch();
            renderRanking();
        } else if (activeTab === 'squad') renderSquad();
        else if (activeTab === 'teams') renderTeamsPage();
    }

    function renderAll() {
        applyJerseyTheme();
        renderHeaderProfile();
        renderHeader();
        renderActiveTab();
    }

    // =========================================================================
    // CONTROLE DOS BOTTOM SHEETS
    // =========================================================================
    function showSheet(sheetEl) {
        sheetEl.classList.add('open');
    }

    function hideSheet(sheetEl) {
        sheetEl.classList.remove('open');
    }

    function closeAllSheets() {
        document.querySelectorAll('.sheet-backdrop.open').forEach(hideSheet);
    }

    function renderSkillsEditor() {
        if (!editingContext) return;
        const isGk = editingContext.isGk;
        const defs = getSkillDefs(isGk);
        const currentSkills = normalizeSkills(
            isGk ? editingContext.draftSkillsGk : editingContext.draftSkillsOutfield,
            isGk
        );

        el.skillsBoxTitle.textContent = isGk
            ? 'Habilidades de Goleiro (1 a 5 ★)'
            : 'Habilidades de Linha (1 a 5 ★)';

        let sum = 0;
        el.skillsEditorList.innerHTML = defs.map(def => {
            const val = currentSkills[def.key];
            sum += val;
            let starsHtml = '';
            for (let i = 1; i <= 5; i++) {
                starsHtml += `
                    <button
                        type="button"
                        class="star-btn ${i <= val ? 'filled' : ''}"
                        data-skill-key="${def.key}"
                        data-star-val="${i}"
                        aria-label="${def.label}: ${i} estrela${i > 1 ? 's' : ''}"
                    >${starIconSvg(18)}</button>
                `;
            }
            return `
                <div class="star-row">
                    <span class="star-row-label">${def.label}</span>
                    <div class="stars-group">${starsHtml}</div>
                </div>
            `;
        }).join('');

        el.sheetAvgBadge.textContent = `★ ${(sum / defs.length).toFixed(1)}`;
    }

    function updateRoleButtons() {
        if (!editingContext) return;
        const selected = editingContext.draftPositions || [];
        el.roleSelector.querySelectorAll('.role-opt').forEach(btn => {
            const role = btn.dataset.role;
            const active = selected.includes(role);
            btn.classList.toggle('active', active);
            btn.classList.toggle('is-gk', active && role === 'GOL');
        });
    }

    function mapPosToReserveRole(pos) {
        if (pos === 'GOL') return 'GOL';
        if (pos === 'ZAG' || pos === 'LAT') return 'DEF';
        if (pos === 'ATA') return 'ATA';
        return 'MEI';
    }

    function updateFootButtons() {
        if (!editingContext) return;
        const foot = editingContext.draftFoot || 'Destro';
        el.footSelector.querySelectorAll('[data-foot]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.foot === foot);
        });
    }

    function updatePlayerPhotoPreview() {
        if (!editingContext) return;
        const photo = editingContext.draftPhoto || '';
        if (photo) {
            el.playerPhotoPreview.innerHTML = `<img src="${escapeHtml(photo)}" alt="Foto do jogador">`;
            el.btnRemovePlayerPhoto.style.display = 'inline-block';
        } else {
            el.playerPhotoPreview.textContent = '👤';
            el.btnRemovePlayerPhoto.style.display = 'none';
        }
    }

    function renderRadarSvg(player, isGk) {
        const defs = getSkillDefs(isGk);
        const skills = getPlayerSkills(player, isGk);
        const cx = 130;
        const cy = 110;
        const rMax = 72;

        const rings = [1, 2, 3, 4, 5].map(ring => {
            const rr = (rMax * ring) / 5;
            const pts = defs.map((_, i) => {
                const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
                return `${(cx + rr * Math.cos(ang)).toFixed(1)},${(cy + rr * Math.sin(ang)).toFixed(1)}`;
            }).join(' ');
            return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,${ring === 5 ? 0.25 : 0.1})" stroke-width="1"/>`;
        }).join('');

        const polyPts = defs.map((def, i) => {
            const val = skills[def.key] || 3;
            const rr = (rMax * val) / 5;
            const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
            return `${(cx + rr * Math.cos(ang)).toFixed(1)},${(cy + rr * Math.sin(ang)).toFixed(1)}`;
        }).join(' ');

        const labels = defs.map((def, i) => {
            const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
            const lx = (cx + (rMax + 26) * Math.cos(ang)).toFixed(1);
            const ly = (cy + (rMax + 18) * Math.sin(ang)).toFixed(1);
            const val = skills[def.key] || 3;
            return `<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" fill="#cbd5e1" font-size="9.5" font-weight="700">${escapeHtml(def.label.slice(0, 8))} (${val})</text>`;
        }).join('');

        return `
            <svg width="260" height="220" viewBox="0 0 260 220" aria-hidden="true">
                ${rings}
                <polygon points="${polyPts}" fill="rgba(16, 185, 129, 0.32)" stroke="#34d399" stroke-width="2"/>
                ${labels}
            </svg>
        `;
    }

    function openPlayerCard(type, index) {
        const slots = getActiveSlots(state);
        const player = type === 'starter' ? state.starters[index] : state.reserves[index];
        if (!player || !player.name) return;

        const isGk = type === 'starter' ? index === 0 : isNaturalGoalkeeper(player);
        const slotRole = type === 'starter' ? (slots[index]?.role || 'MEI') : (player.prefRole || 'MEI');
        const positions = normalizePositions(player.positions, isGk, slotRole);
        const avg = calcPlayerAvg(player, isGk);
        const stats = getPlayerStats(state, player.name);
        const theme = JERSEY_THEMES[state.jerseyTheme] || JERSEY_THEMES.emerald;
        const tierClass = avg >= 4.0 ? 'tier-gold' : (avg >= 3.0 ? 'tier-emerald' : '');

        viewingCardContext = { type, index, player, isGk, slotRole };
        el.playerCardSheetSub.textContent = type === 'starter' ? `Titular • ${slotRole}` : 'Banco de Reservas';
        el.btnEditFromCard.style.display = isReadOnly ? 'none' : 'inline-block';

        const avatarHtml = player.photo
            ? `<img src="${escapeHtml(player.photo)}" alt="${escapeHtml(player.name)}">`
            : renderJerseySvg({ theme, isGk, number: player.number || 10, size: 68 });

        el.playerCardContent.innerHTML = `
            <div class="fifa-card ${tierClass}">
                <div class="fifa-card-top">
                    <div class="fifa-ovr-col">
                        <div class="fifa-ovr-val">${avg.toFixed(1)}</div>
                        <div class="fifa-ovr-pos">${escapeHtml(positions.slice(0, 3).join(' • '))}</div>
                        <div class="fifa-ovr-meta">#${escapeHtml(player.number || 10)} ★</div>
                    </div>
                    <div class="fifa-avatar-box">${avatarHtml}</div>
                </div>
                <div class="fifa-name-block">
                    <div class="fifa-player-name">${escapeHtml(player.name)}</div>
                    <div class="fifa-player-sub">${escapeHtml(player.foot || 'Destro')}${player.bio ? ` • ${escapeHtml(player.bio)}` : ''}</div>
                </div>
                <div class="fifa-radar-wrap">${renderRadarSvg(player, isGk)}</div>
                <div class="fifa-stats-row">
                    <div><div class="fifa-stat-val">${stats.goals}</div><div class="fifa-stat-lbl">GOLS</div></div>
                    <div><div class="fifa-stat-val">${stats.assists}</div><div class="fifa-stat-lbl">ASSISTS</div></div>
                    <div><div class="fifa-stat-val">${stats.games}</div><div class="fifa-stat-lbl">JOGOS</div></div>
                    <div><div class="fifa-stat-val" style="color:#fbbf24;">${stats.mvp}</div><div class="fifa-stat-lbl">MVP</div></div>
                </div>
            </div>
        `;
        showSheet(el.playerCardSheet);
    }

    function openStarterEditor(index) {
        if (!guardEditable()) return;
        const slot = getActiveSlots(state)[index];
        const player = state.starters[index];
        const naturalGk = player ? isNaturalGoalkeeper(player) : (index === 0);
        const draftPositions = player
            ? normalizePositions(player.positions, naturalGk, slot.role)
            : normalizePositions(null, index === 0, slot.role);

        editingContext = {
            type: 'starter',
            index,
            isGk: draftPositions.includes('GOL'),
            draftRole: slot.role,
            draftPositions,
            draftPhoto: player?.photo || '',
            draftFoot: player?.foot || 'Destro',
            draftBio: player?.bio || '',
            draftSkillsOutfield: player ? getPlayerSkills(player, false) : createDefaultSkills(false, 3),
            draftSkillsGk: player ? getPlayerSkills(player, true) : createDefaultSkills(true, 3)
        };

        el.sheetTitle.textContent = player ? 'Editar Titular' : 'Escalar Jogador';
        el.sheetSubtitle.textContent = `${slot.role} — ${slot.label}`;
        el.btnOpenCardFromEdit.style.display = player ? 'inline-block' : 'none';
        el.inputPlayerName.value = player ? player.name : '';
        el.inputPlayerNumber.value = player ? (player.number || (index + 1)) : (index + 1);
        el.inputPlayerBio.value = editingContext.draftBio;
        el.captainToggleRow.style.display = 'flex';
        el.inputIsCaptain.checked = Boolean(player && player.isCaptain);
        el.reserveRoleGroup.style.display = 'flex';
        el.btnRemovePlayer.style.display = player ? 'block' : 'none';
        el.btnRemovePlayer.textContent = 'Tirar do Campo';
        el.btnSwapFromStarter.style.display = state.reserves.length > 0 ? 'block' : 'none';

        updatePlayerPhotoPreview();
        updateFootButtons();
        updateRoleButtons();
        renderSkillsEditor();
        showSheet(el.playerSheet);
    }

    function openReserveEditor(index) {
        if (!guardEditable()) return;
        const isNew = index === null || index === undefined;
        const res = isNew ? null : state.reserves[index];
        const prefRole = res ? res.prefRole : 'MEI';
        const naturalGk = res ? isNaturalGoalkeeper(res) : false;
        const draftPositions = res
            ? normalizePositions(res.positions, naturalGk, prefRole)
            : normalizePositions(null, false, 'MEI');

        editingContext = {
            type: isNew ? 'new-reserve' : 'reserve',
            index: isNew ? -1 : index,
            isGk: draftPositions.includes('GOL'),
            draftRole: prefRole,
            draftPositions,
            draftPhoto: res?.photo || '',
            draftFoot: res?.foot || 'Destro',
            draftBio: res?.bio || '',
            draftSkillsOutfield: res ? getPlayerSkills(res, false) : createDefaultSkills(false, 3),
            draftSkillsGk: res ? getPlayerSkills(res, true) : createDefaultSkills(true, 3)
        };

        el.sheetTitle.textContent = isNew ? 'Novo Reserva' : 'Editar Reserva';
        el.sheetSubtitle.textContent = 'Banco de Reservas';
        el.btnOpenCardFromEdit.style.display = isNew ? 'none' : 'inline-block';
        el.inputPlayerName.value = res ? res.name : '';
        el.inputPlayerNumber.value = res ? (res.number || 12) : (12 + state.reserves.length);
        el.inputPlayerBio.value = editingContext.draftBio;
        el.captainToggleRow.style.display = 'none';
        el.inputIsCaptain.checked = false;
        el.reserveRoleGroup.style.display = 'flex';
        el.btnRemovePlayer.style.display = isNew ? 'none' : 'block';
        el.btnRemovePlayer.textContent = 'Excluir Reserva';
        el.btnSwapFromStarter.style.display = 'none';

        updatePlayerPhotoPreview();
        updateFootButtons();
        updateRoleButtons();
        renderSkillsEditor();
        showSheet(el.playerSheet);
    }

    function saveEditingPlayer() {
        if (!editingContext) return;
        const name = el.inputPlayerName.value.trim();
        if (!name) {
            el.inputPlayerName.focus();
            showToast('Digite o nome do jogador');
            return;
        }

        const numRaw = parseInt(el.inputPlayerNumber.value, 10);
        const number = (numRaw >= 1 && numRaw <= 99) ? numRaw : 10;
        const positions = [...(editingContext.draftPositions || ['MEI'])];
        const isGkPos = positions.includes('GOL');
        const photo = editingContext.draftPhoto || '';
        const foot = editingContext.draftFoot || 'Destro';
        const bio = el.inputPlayerBio.value.trim().slice(0, 60);

        if (editingContext.type === 'starter') {
            const isCaptain = Boolean(el.inputIsCaptain.checked);
            if (isCaptain) {
                state.starters.forEach((p, idx) => {
                    if (p && idx !== editingContext.index) p.isCaptain = false;
                });
            }
            state.starters[editingContext.index] = {
                name,
                number,
                isGk: isGkPos || editingContext.index === 0,
                isCaptain,
                positions,
                photo,
                foot,
                bio,
                skillsOutfield: normalizeSkills(editingContext.draftSkillsOutfield, false),
                skillsGk: normalizeSkills(editingContext.draftSkillsGk, true)
            };
            showToast(`${name} salvo no campo!`);
        } else {
            const prefRole = mapPosToReserveRole(positions[0]);
            const existing = editingContext.type === 'reserve' ? state.reserves[editingContext.index] : null;
            const record = {
                id: existing ? existing.id : ('res-' + Date.now()),
                name,
                number,
                prefRole,
                isGk: isGkPos,
                isCaptain: false,
                positions,
                photo,
                foot,
                bio,
                skillsOutfield: normalizeSkills(editingContext.draftSkillsOutfield, false),
                skillsGk: normalizeSkills(editingContext.draftSkillsGk, true)
            };

            if (editingContext.type === 'new-reserve') {
                state.reserves.push(record);
                showToast(`${name} adicionado aos reservas!`);
            } else {
                state.reserves[editingContext.index] = record;
                showToast(`${name} atualizado!`);
            }
        }

        syncDrawSelectionWithSquad();
        persistState({ cloud: 'now' });
        renderAll();
        hideSheet(el.playerSheet);
    }

    function removeEditingPlayer() {
        if (!editingContext) return;
        if (editingContext.type === 'starter') {
            state.starters[editingContext.index] = null;
            showToast('Jogador removido do campo');
        } else if (editingContext.type === 'reserve') {
            state.reserves.splice(editingContext.index, 1);
            showToast('Reserva removido');
        }
        syncDrawSelectionWithSquad();
        persistState({ cloud: 'now' });
        renderAll();
        hideSheet(el.playerSheet);
    }

    // =========================================================================
    // SUBSTITUIÇÕES & TROCA DE POSIÇÃO NO CAMPO
    // =========================================================================
    function swapStarters(idxA, idxB) {
        if (idxA === idxB) return;
        const playerA = state.starters[idxA];
        const playerB = state.starters[idxB];

        state.starters[idxA] = playerB
            ? { ...playerB, isGk: idxA === 0 }
            : null;
        state.starters[idxB] = playerA
            ? { ...playerA, isGk: idxB === 0 }
            : null;

        persistState({ cloud: 'now' });
        renderAll();
        showToast('Posições trocadas!');
    }

    function openSwapForStarter(starterIndex) {
        const slot = getActiveSlots(state)[starterIndex];
        const current = state.starters[starterIndex];
        el.swapTitle.textContent = `Substituir ${slot.role}`;
        el.swapSubtitle.textContent = current
            ? `Quem entra no lugar de ${current.name}?`
            : `Escolha um reserva para entrar como ${slot.label}`;

        el.swapList.innerHTML = state.reserves.map((res, resIdx) => {
            const isGk = res.prefRole === 'GOL';
            const avg = calcPlayerAvg(res, isGk).toFixed(1);
            return `
                <button type="button" class="swap-option" data-do-swap-starter="${starterIndex}" data-do-swap-reserve="${resIdx}">
                    <div>
                        <div class="card-name">${escapeHtml(res.name)} <span style="color:#94a3b8;font-size:12px;">#${escapeHtml(res.number || '')}</span></div>
                        <div class="card-sub"><span class="role-chip ${isGk ? 'is-gk' : ''}">${res.prefRole}</span></div>
                    </div>
                    <div class="card-avg">${starIconSvg(12)} ${avg}</div>
                </button>
            `;
        }).join('');

        hideSheet(el.playerSheet);
        showSheet(el.swapSheet);
    }

    function openSwapForReserve(reserveIndex) {
        if (!guardEditable()) return;
        const res = state.reserves[reserveIndex];
        if (!res) return;
        const slots = getActiveSlots(state);

        el.swapTitle.textContent = `Escalar ${res.name}`;
        el.swapSubtitle.textContent = 'Toque na posição do campo onde ele vai entrar';

        el.swapList.innerHTML = slots.map((slot, sIdx) => {
            const starter = state.starters[sIdx];
            const isGk = sIdx === 0;
            return `
                <button type="button" class="swap-option" data-do-swap-starter="${sIdx}" data-do-swap-reserve="${reserveIndex}">
                    <div>
                        <div class="card-name">
                            <span class="role-chip ${isGk ? 'is-gk' : ''}" style="margin-right:6px;">${slot.role}</span>
                            ${starter ? escapeHtml(starter.name) : 'Posição Vazia'}
                        </div>
                        <div class="card-sub">${slot.label}</div>
                    </div>
                    <span style="font-size:11px;font-weight:700;color:#34d399;">Entrar</span>
                </button>
            `;
        }).join('');

        showSheet(el.swapSheet);
    }

    function performSwap(starterIndex, reserveIndex) {
        const res = state.reserves[reserveIndex];
        if (!res) return;
        const outgoingStarter = state.starters[starterIndex];
        const targetIsGk = starterIndex === 0;
        const slots = getActiveSlots(state);

        state.starters[starterIndex] = {
            name: res.name,
            number: res.number,
            isGk: targetIsGk,
            isCaptain: outgoingStarter ? Boolean(outgoingStarter.isCaptain) : false,
            skillsOutfield: getPlayerSkills(res, false),
            skillsGk: getPlayerSkills(res, true)
        };

        if (outgoingStarter && outgoingStarter.name) {
            const slotRole = slots[starterIndex]?.role || 'MEI';
            const outRole = starterIndex === 0
                ? 'GOL'
                : (['ZAG', 'LE', 'LD', 'ALA', 'FIX'].includes(slotRole)
                    ? 'DEF'
                    : (['ATA', 'PE', 'PD', 'PIV'].includes(slotRole) ? 'ATA' : 'MEI'));
            state.reserves[reserveIndex] = {
                id: 'res-' + Date.now(),
                name: outgoingStarter.name,
                number: outgoingStarter.number,
                prefRole: outRole,
                isGk: outRole === 'GOL',
                isCaptain: false,
                skillsOutfield: getPlayerSkills(outgoingStarter, false),
                skillsGk: getPlayerSkills(outgoingStarter, true)
            };
            showToast(`${res.name} entrou no lugar de ${outgoingStarter.name}`);
        } else {
            state.reserves.splice(reserveIndex, 1);
            showToast(`${res.name} escalado como titular!`);
        }

        syncDrawSelectionWithSquad();
        persistState({ cloud: 'now' });
        renderAll();
        hideSheet(el.swapSheet);
    }

    // =========================================================================
    // SALAS & UNIFORME
    // =========================================================================
    function openRoomSheet() {
        el.roomCurrentName.textContent = currentRoomId;
        el.inputRoomCode.value = '';
        showSheet(el.roomSheet);
    }

    function switchToRoom(rawCode) {
        const nextRoom = sanitizeRoomId(rawCode);
        if (nextRoom === currentRoomId) {
            hideSheet(el.roomSheet);
            return;
        }
        currentRoomId = nextRoom;
        setRoomInUrl(currentRoomId);
        state = loadLocalState(currentRoomId);
        userProfile = ensureRoomInProfile(userProfile, currentRoomId, state.teamName);
        drawSelection.clear();
        syncDrawSelectionWithSquad();
        lastDrawResult = null;
        renderDrawResult();
        renderAll();
        cloudSync.switchRoom(currentRoomId);
        hideSheet(el.roomSheet);
        showToast(`Time ativo: ${state.teamName}`);
    }

    function openNewTeamSheet() {
        if (!guardEditable()) return;
        newTeamDraft = {
            modality: state.modality || '11',
            jerseyTheme: 'royal',
            base: 'empty'
        };
        el.inputNewTeamName.value = '';
        el.newTeamModality.querySelectorAll('[data-new-mod]').forEach(b => {
            b.classList.toggle('active', b.dataset.newMod === newTeamDraft.modality);
        });
        el.newTeamBase.querySelectorAll('[data-new-base]').forEach(b => {
            b.classList.toggle('active', b.dataset.newBase === newTeamDraft.base);
        });
        el.newTeamJerseyGrid.innerHTML = Object.values(JERSEY_THEMES).map(theme => `
            <button type="button" class="jersey-option ${theme.id === newTeamDraft.jerseyTheme ? 'active' : ''}" data-new-jersey="${theme.id}">
                <span class="jersey-mini-svg">${renderJerseySvg({ theme, number: '10', size: 30 })}</span>
                <span>${theme.label}</span>
            </button>
        `).join('');
        showSheet(el.newTeamSheet);
    }

    async function copyTextToClipboard(text, successMsg) {
        try {
            await navigator.clipboard.writeText(text);
            showToast(successMsg);
        } catch {
            showToast('Não foi possível copiar automaticamente');
        }
    }

    function openJerseySheet() {
        if (!guardEditable()) return;
        el.jerseyOptionsGrid.innerHTML = Object.values(JERSEY_THEMES).map(theme => `
            <button type="button" class="jersey-option ${theme.id === state.jerseyTheme ? 'active' : ''}" data-jersey-id="${theme.id}">
                <span class="jersey-mini-svg">${renderJerseySvg({ theme, number: '10', size: 34 })}</span>
                <span>${theme.label}</span>
            </button>
        `).join('');

        el.surfaceOptionsGrid.innerHTML = Object.values(PITCH_SURFACES).map(surf => `
            <button type="button" class="jersey-option ${(state.pitchSurface || 'auto') === surf.id ? 'active' : ''}" data-surface-id="${surf.id}">
                <span>${surf.label}</span>
            </button>
        `).join('');

        el.crestOptionsGrid.innerHTML = Object.values(TEAM_CRESTS).map(crest => `
            <button type="button" class="crest-option ${(state.teamCrest || 'shield') === crest.id ? 'active' : ''}" data-crest-id="${crest.id}">
                <span style="font-size:20px;">${crest.symbol}</span>
                <span>${crest.label}</span>
            </button>
        `).join('');

        showSheet(el.jerseySheet);
    }

    function openProfileSheet() {
        if (userProfile.handle) {
            el.profileCloudLoggedOut.style.display = 'none';
            el.profileCloudLoggedIn.style.display = 'flex';
            el.profileCloudBadge.textContent = `@${userProfile.handle}`;
        } else {
            el.profileCloudLoggedOut.style.display = 'flex';
            el.profileCloudLoggedIn.style.display = 'none';
        }

        const googleUser = cloudSync.getCurrentUser();
        el.inputCoachName.value = userProfile.coachName || googleUser?.displayName || 'Técnico';
        const photo = userProfile.coachPhoto || googleUser?.photoURL || '';
        if (photo) {
            el.coachPhotoPreview.innerHTML = `<img src="${escapeHtml(photo)}" alt="Técnico">`;
            el.btnRemoveCoachPhoto.style.display = userProfile.coachPhoto ? 'inline-block' : 'none';
        } else {
            el.coachPhotoPreview.textContent = '👤';
            el.btnRemoveCoachPhoto.style.display = 'none';
        }

        if (googleUser) {
            el.googleAuthInfo.textContent = `Conectado: ${googleUser.displayName || googleUser.email || 'Conta Google'}`;
            el.btnGoogleAuth.textContent = 'Sair da Conta Google';
        } else {
            el.googleAuthInfo.textContent = 'Perfil salvo localmente no dispositivo';
            el.btnGoogleAuth.textContent = 'Entrar com Google';
        }

        if (!userProfile.savedRooms || userProfile.savedRooms.length === 0) {
            el.savedRoomsList.innerHTML = `<div class="empty-box" style="padding:14px;">Nenhuma sala salva ainda. Clique em <strong>+ Salvar Atual</strong> para guardar este time.</div>`;
        } else {
            el.savedRoomsList.innerHTML = userProfile.savedRooms.map(r => `
                <div class="saved-room-row">
                    <div style="min-width:0;">
                        <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.teamName)}</div>
                        <div style="font-size:10px;color:#94a3b8;">${escapeHtml(r.roomId)}</div>
                    </div>
                    <div style="display:flex;gap:6px;flex-shrink:0;">
                        <button type="button" class="btn-mini" data-open-saved-room="${escapeHtml(r.roomId)}">Abrir</button>
                        <button type="button" class="btn-mini" data-del-saved-room="${escapeHtml(r.roomId)}">×</button>
                    </div>
                </div>
            `).join('');
        }
        showSheet(el.profileSheet);
    }

    function openConfirm(title, desc, onConfirm) {
        el.confirmTitle.textContent = title;
        el.confirmDesc.textContent = desc;
        confirmCallback = onConfirm;
        showSheet(el.confirmSheet);
    }

    // =========================================================================
    // DRAG & DROP NO CAMPO (POINTER EVENTS)
    // =========================================================================
    function findDropTargetNode(clientX, clientY, sourceIndex) {
        const elements = document.elementsFromPoint(clientX, clientY);
        for (const elem of elements) {
            const node = elem.closest && elem.closest('.player-node');
            if (node && Number(node.dataset.starterIndex) !== sourceIndex) {
                return node;
            }
        }
        return null;
    }

    el.pitchPlayers.addEventListener('pointerdown', (e) => {
        const node = e.target.closest('.player-node');
        if (!node || e.button !== 0) return;
        if (isReadOnly) {
            openPlayerCard('starter', Number(node.dataset.starterIndex));
            return;
        }

        const index = Number(node.dataset.starterIndex);
        const slots = getActiveSlots(state);
        const slot = slots[index];
        if (!slot) return;

        dragState = {
            index,
            node,
            startX: e.clientX,
            startY: e.clientY,
            pitchRect: el.pitchContainer.getBoundingClientRect(),
            rafPending: false,
            moved: false,
            targetNode: null
        };
        node.setPointerCapture(e.pointerId);
    });

    el.pitchPlayers.addEventListener('pointermove', (e) => {
        if (!dragState) return;
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;

        if (!dragState.moved && Math.hypot(dx, dy) >= 10) {
            dragState.moved = true;
            dragState.node.classList.add('is-dragging');
        }

        if (dragState.moved) {
            dragState.lastClientX = e.clientX;
            dragState.lastClientY = e.clientY;
            if (dragState.rafPending) return;
            dragState.rafPending = true;

            requestAnimationFrame(() => {
                if (!dragState) return;
                dragState.rafPending = false;
                const rect = dragState.pitchRect;
                const pctX = Math.max(6, Math.min(94, ((dragState.lastClientX - rect.left) / rect.width) * 100));
                const pctY = Math.max(8, Math.min(92, ((dragState.lastClientY - rect.top) / rect.height) * 100));
                dragState.node.style.left = `${pctX}%`;
                dragState.node.style.top = `${pctY}%`;
                dragState.lastX = pctX;
                dragState.lastY = pctY;

                if (!(tacticMode && tacticTool === 'move')) {
                    const target = findDropTargetNode(dragState.lastClientX, dragState.lastClientY, dragState.index);
                    if (dragState.targetNode && dragState.targetNode !== target) {
                        dragState.targetNode.classList.remove('drag-target');
                    }
                    if (target) {
                        target.classList.add('drag-target');
                    }
                    dragState.targetNode = target;
                }
            });
        }
    });

    function finishDrag(e, cancelled = false) {
        if (!dragState) return;
        const currentDrag = dragState;
        dragState = null;

        currentDrag.node.classList.remove('is-dragging');
        if (currentDrag.targetNode) {
            currentDrag.targetNode.classList.remove('drag-target');
        }

        if (!currentDrag.moved && !cancelled) {
            openStarterEditor(currentDrag.index);
            return;
        }

        if (!cancelled && currentDrag.moved) {
            if (tacticMode && tacticTool === 'move') {
                const fkey = getFormationKey(state);
                if (!state.customPositions || typeof state.customPositions !== 'object') {
                    state.customPositions = {};
                }
                if (!state.customPositions[fkey]) {
                    state.customPositions[fkey] = {};
                }
                state.customPositions[fkey][String(currentDrag.index)] = {
                    x: Number(currentDrag.lastX.toFixed(1)),
                    y: Number(currentDrag.lastY.toFixed(1))
                };
                persistState({ cloud: 'now' });
                renderPitch();
                return;
            }

            const target = findDropTargetNode(e.clientX, e.clientY, currentDrag.index);
            if (target) {
                swapStarters(currentDrag.index, Number(target.dataset.starterIndex));
                return;
            }
        }
        renderPitch();
    }

    el.pitchPlayers.addEventListener('pointerup', (e) => finishDrag(e, false));
    el.pitchPlayers.addEventListener('pointercancel', (e) => finishDrag(e, true));

    // Desenho de setas na Prancheta Tática
    function getPitchCoords(clientX, clientY) {
        const rect = el.pitchContainer.getBoundingClientRect();
        return {
            x: Number(Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100)).toFixed(1)),
            y: Number(Math.max(2, Math.min(98, ((clientY - rect.top) / rect.height) * 100)).toFixed(1))
        };
    }

    el.tacticOverlay.addEventListener('pointerdown', (e) => {
        if (!tacticMode || tacticTool !== 'arrow' || e.button !== 0) return;
        const pt = getPitchCoords(e.clientX, e.clientY);
        arrowDraft = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color: '#fbbf24' };
        el.tacticOverlay.setPointerCapture(e.pointerId);
        renderTacticOverlay();
    });

    el.tacticOverlay.addEventListener('pointermove', (e) => {
        if (!arrowDraft) return;
        const pt = getPitchCoords(e.clientX, e.clientY);
        arrowDraft.x2 = pt.x;
        arrowDraft.y2 = pt.y;
        const draftLine = document.getElementById('tacticDraftLine');
        if (draftLine) {
            draftLine.setAttribute('x2', String(pt.x));
            draftLine.setAttribute('y2', String(pt.y));
        } else {
            renderTacticOverlay();
        }
    });

    function finishArrow(cancelled = false) {
        if (!arrowDraft) return;
        const draft = arrowDraft;
        arrowDraft = null;
        if (!cancelled && Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) >= 4) {
            if (!Array.isArray(state.tacticArrows)) state.tacticArrows = [];
            if (state.tacticArrows.length >= 20) state.tacticArrows.shift();
            state.tacticArrows.push(draft);
            persistState({ cloud: 'now' });
        }
        renderTacticOverlay();
    }

    el.tacticOverlay.addEventListener('pointerup', () => finishArrow(false));
    el.tacticOverlay.addEventListener('pointercancel', () => finishArrow(true));

    // Arrastar bola tática
    el.tacticBall.addEventListener('pointerdown', (e) => {
        if (!tacticMode || e.button !== 0) return;
        ballDrag = true;
        el.tacticBall.setPointerCapture(e.pointerId);
    });

    el.tacticBall.addEventListener('pointermove', (e) => {
        if (!ballDrag) return;
        ballPos = getPitchCoords(e.clientX, e.clientY);
        el.tacticBall.style.left = `${ballPos.x}%`;
        el.tacticBall.style.top = `${ballPos.y}%`;
    });

    el.tacticBall.addEventListener('pointerup', () => { ballDrag = false; });
    el.tacticBall.addEventListener('pointercancel', () => { ballDrag = false; });

    // =========================================================================
    // EVENTOS GERAIS
    // =========================================================================
    el.teamNameInput.addEventListener('input', () => {
        if (!guardEditable()) return;
        state.teamName = el.teamNameInput.value || 'Meu Time FC';
        persistState({ cloud: 'debounce' });
    });

    el.modalityBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.modality-btn');
        if (!btn || !guardEditable()) return;
        const nextMod = btn.dataset.modality;
        if (!MODALITIES[nextMod] || state.modality === nextMod) return;
        state.modality = nextMod;
        state.formation = MODALITIES[nextMod].defaultFormation;
        syncDrawSelectionWithSquad();
        persistState({ cloud: 'now' });
        renderAll();
        showToast(`${MODALITIES[nextMod].label} (${state.formation})`);
    });

    el.formationBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.formation-btn');
        if (!btn || !guardEditable()) return;
        const form = btn.dataset.formation;
        const mod = getActiveModality(state);
        if (mod.formations[form] && state.formation !== form) {
            state.formation = form;
            persistState({ cloud: 'now' });
            renderAll();
            showToast(`Formação alterada para ${form}`);
        }
    });

    el.btnAutoBest.addEventListener('click', () => {
        if (!guardEditable()) return;
        state = autoPickBestLineup(state);
        syncDrawSelectionWithSquad();
        persistState({ cloud: 'now' });
        renderAll();
        showToast('Melhor time escalado automaticamente!');
    });

    el.btnAutoMixed.addEventListener('click', () => {
        if (!guardEditable()) return;
        state = autoPickMixedLineup(state);
        syncDrawSelectionWithSquad();
        persistState({ cloud: 'now' });
        renderAll();
        showToast('Time mesclado escalado!');
    });

    el.tacticSideDock.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
    });

    el.btnTacticMode.addEventListener('click', () => {
        if (!guardEditable()) return;
        tacticMode = !tacticMode;
        renderTacticOverlay();
        showToast(tacticMode ? 'Prancheta Tática ativada' : 'Prancheta Tática desativada');
    });

    el.tacticToolbar.addEventListener('click', (e) => {
        const toolBtn = e.target.closest('[data-tactic-tool]');
        if (!toolBtn) return;
        tacticTool = toolBtn.dataset.tacticTool;
        el.tacticToolbar.querySelectorAll('[data-tactic-tool]').forEach(b => {
            b.classList.toggle('active', b === toolBtn);
        });
        renderTacticOverlay();
    });

    el.btnClearArrows.addEventListener('click', () => {
        if (!guardEditable()) return;
        state.tacticArrows = [];
        persistState({ cloud: 'now' });
        renderTacticOverlay();
        showToast('Setas limpas');
    });

    el.btnResetPositions.addEventListener('click', () => {
        if (!guardEditable()) return;
        const fkey = getFormationKey(state);
        if (state.customPositions && state.customPositions[fkey]) {
            delete state.customPositions[fkey];
        }
        ballPos = { x: 50, y: 50 };
        persistState({ cloud: 'now' });
        renderPitch();
        showToast('Posições da formação restauradas');
    });

    // Navegação inferior
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', () => {
            setActiveTab(btn.dataset.tab);
        });
    });

    // Página Meus Times
    el.btnRoomChip.addEventListener('click', () => setActiveTab('teams'));
    el.btnBackToPitch.addEventListener('click', () => setActiveTab('pitch'));
    el.btnNewTeam.addEventListener('click', openNewTeamSheet);

    el.newTeamModality.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-new-mod]');
        if (!btn) return;
        newTeamDraft.modality = btn.dataset.newMod;
        el.newTeamModality.querySelectorAll('[data-new-mod]').forEach(b => b.classList.toggle('active', b === btn));
    });

    el.newTeamBase.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-new-base]');
        if (!btn) return;
        newTeamDraft.base = btn.dataset.newBase;
        el.newTeamBase.querySelectorAll('[data-new-base]').forEach(b => b.classList.toggle('active', b === btn));
    });

    el.newTeamJerseyGrid.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-new-jersey]');
        if (!opt) return;
        newTeamDraft.jerseyTheme = opt.dataset.newJersey;
        el.newTeamJerseyGrid.querySelectorAll('[data-new-jersey]').forEach(b => b.classList.toggle('active', b === opt));
    });

    el.btnCreateNewTeam.addEventListener('click', () => {
        const name = el.inputNewTeamName.value.trim() || 'Time B';
        const newRoomId = generateUniqueRoomId(name, userProfile.savedRooms);
        const mod = MODALITIES[newTeamDraft.modality] || MODALITIES['11'];

        let newState;
        if (newTeamDraft.base === 'copy') {
            newState = sanitizeState({
                ...JSON.parse(JSON.stringify(state)),
                teamName: name,
                modality: mod.id,
                formation: mod.defaultFormation,
                jerseyTheme: newTeamDraft.jerseyTheme,
                updatedAt: Date.now()
            });
        } else if (newTeamDraft.base === 'default') {
            newState = sanitizeState({
                ...getSampleState(),
                teamName: name,
                modality: mod.id,
                formation: mod.defaultFormation,
                jerseyTheme: newTeamDraft.jerseyTheme,
                updatedAt: Date.now()
            });
        } else {
            newState = sanitizeState({
                teamName: name,
                modality: mod.id,
                formation: mod.defaultFormation,
                jerseyTheme: newTeamDraft.jerseyTheme,
                pitchSurface: 'auto',
                teamCrest: 'shield',
                starters: Array(11).fill(null),
                reserves: [],
                stats: {},
                customPositions: {},
                tacticArrows: [],
                updatedAt: Date.now()
            });
        }

        saveLocalState(newRoomId, newState);
        userProfile = addSavedRoom(userProfile, newRoomId, name);
        cloudSync.saveCloudProfile(userProfile);
        hideSheet(el.newTeamSheet);
        switchToRoom(newRoomId);
        cloudSync.pushNow(newState, newRoomId);
        setActiveTab('pitch');
    });

    function openShareProfileSheet(roomId, teamName) {
        shareTargetContext = { roomId, teamName };
        shareReadOnlyFlag = false;
        el.shareProfileSub.textContent = teamName || roomId;
        el.inputTargetHandle.value = '';
        el.sharePermissionGroup.querySelectorAll('[data-share-ro]').forEach(b => {
            b.classList.toggle('active', b.dataset.shareRo === '0');
        });
        showSheet(el.shareProfileSheet);
    }

    el.teamsPageList.addEventListener('click', (e) => {
        const openBtn = e.target.closest('[data-team-open]');
        if (openBtn) {
            const roomId = openBtn.dataset.teamOpen;
            if (roomId !== currentRoomId) switchToRoom(roomId);
            setActiveTab('pitch');
            return;
        }

        const shareBtn = e.target.closest('[data-team-share]');
        if (shareBtn) {
            const rid = shareBtn.dataset.teamShare;
            const tState = rid === currentRoomId ? state : loadLocalState(rid);
            openShareProfileSheet(rid, tState.teamName || rid);
            return;
        }

        const linkBtn = e.target.closest('[data-team-link]');
        if (linkBtn) {
            const rid = linkBtn.dataset.teamLink;
            const targetState = rid === currentRoomId ? state : loadLocalState(rid);
            if (!isReadOnly) {
                cloudSync.pushNow(targetState, rid).then((r) => {
                    if (!r?.ok) showToast('Aviso: não foi possível sincronizar na nuvem');
                });
            }
            copyTextToClipboard(buildRoomShareUrl(rid, { readOnly: false }), 'Link do time copiado!');
            return;
        }

        const dupBtn = e.target.closest('[data-team-dup]');
        if (dupBtn) {
            const srcId = dupBtn.dataset.teamDup;
            const srcState = srcId === currentRoomId ? state : loadLocalState(srcId);
            const copyName = `${srcState.teamName || 'Time'} (Cópia)`.slice(0, 28);
            const newId = generateUniqueRoomId(copyName, userProfile.savedRooms);
            const cloned = sanitizeState({
                ...JSON.parse(JSON.stringify(srcState)),
                teamName: copyName,
                updatedAt: Date.now()
            });
            saveLocalState(newId, cloned);
            userProfile = addSavedRoom(userProfile, newId, copyName);
            cloudSync.saveCloudProfile(userProfile);
            switchToRoom(newId);
            cloudSync.pushNow(cloned, newId);
            setActiveTab('pitch');
            return;
        }

        const delBtn = e.target.closest('[data-team-del]');
        if (delBtn) {
            const targetId = delBtn.dataset.teamDel;
            openConfirm('Remover Time da Lista', 'O time será removido da sua lista de Meus Times.', () => {
                userProfile = removeSavedRoom(userProfile, targetId);
                cloudSync.saveCloudProfile(userProfile);
                if (targetId === currentRoomId && userProfile.savedRooms.length > 0) {
                    switchToRoom(userProfile.savedRooms[0].roomId);
                }
                renderTeamsPage();
                showToast('Time removido da lista');
            });
        }
    });

    el.sharedTeamsList.addEventListener('click', (e) => {
        const openBtn = e.target.closest('[data-shared-open]');
        if (openBtn) {
            const roomId = openBtn.dataset.sharedOpen;
            const ro = openBtn.dataset.sharedRo === '1';
            if (ro) {
                window.location.href = buildRoomShareUrl(roomId, { readOnly: true });
                return;
            }
            switchToRoom(roomId);
            setActiveTab('pitch');
            return;
        }

        const copyBtn = e.target.closest('[data-shared-copy]');
        if (copyBtn) {
            const srcId = copyBtn.dataset.sharedCopy;
            const baseName = `${copyBtn.dataset.sharedName || 'Time'} (Meu)`.slice(0, 28);
            const newId = generateUniqueRoomId(baseName, userProfile.savedRooms);
            const srcState = loadLocalState(srcId);
            const cloned = sanitizeState({
                ...JSON.parse(JSON.stringify(srcState)),
                teamName: baseName,
                updatedAt: Date.now()
            });
            saveLocalState(newId, cloned);
            userProfile = addSavedRoom(userProfile, newId, baseName);
            cloudSync.saveCloudProfile(userProfile);
            switchToRoom(newId);
            cloudSync.pushNow(cloned, newId);
            setActiveTab('pitch');
            showToast('Time copiado para Meus Times!');
            return;
        }

        const delBtn = e.target.closest('[data-shared-del]');
        if (delBtn) {
            const rid = delBtn.dataset.sharedDel;
            userProfile = removeSharedRoom(userProfile, rid);
            if (userProfile.handle) {
                cloudSync.removeSharedFromCloudProfile(userProfile.handle, rid);
            }
            renderTeamsPage();
            showToast('Removido de Compartilhados');
        }
    });

    el.sharePermissionGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-share-ro]');
        if (!btn) return;
        shareReadOnlyFlag = btn.dataset.shareRo === '1';
        el.sharePermissionGroup.querySelectorAll('[data-share-ro]').forEach(b => {
            b.classList.toggle('active', b === btn);
        });
    });

    el.btnConfirmShareProfile.addEventListener('click', async () => {
        if (!shareTargetContext) return;
        const target = el.inputTargetHandle.value.trim();
        if (!target) {
            showToast('Digite o @apelido do amigo');
            return;
        }
        const rid = shareTargetContext.roomId;
        const targetState = rid === currentRoomId ? state : loadLocalState(rid);
        if (!isReadOnly) {
            const pushed = await cloudSync.pushNow(targetState, rid);
            if (!pushed?.ok) {
                showToast('Sem conexão para salvar jogadores na nuvem');
                return;
            }
        }
        const res = await cloudSync.shareTeamWithProfile({
            targetHandle: target,
            roomId: shareTargetContext.roomId,
            teamName: shareTargetContext.teamName,
            fromHandle: userProfile.handle,
            fromName: userProfile.coachName,
            readOnly: shareReadOnlyFlag
        });
        if (res.ok) {
            hideSheet(el.shareProfileSheet);
            showToast(`Escalação enviada para @${res.targetHandle}!`);
        } else {
            showToast(res.message || 'Erro ao enviar');
        }
    });

    el.squadStartersList.addEventListener('click', (e) => {
        const card = e.target.closest('[data-starter-index]');
        if (card) openStarterEditor(Number(card.dataset.starterIndex));
    });

    el.btnAddReserve.addEventListener('click', () => openReserveEditor(null));

    el.reservesList.addEventListener('click', (e) => {
        const escBtn = e.target.closest('[data-escalar-reserve]');
        if (escBtn) {
            openSwapForReserve(Number(escBtn.dataset.escalarReserve));
            return;
        }
        const cardBtn = e.target.closest('[data-card-reserve]');
        if (cardBtn) {
            openPlayerCard('reserve', Number(cardBtn.dataset.cardReserve));
            return;
        }
        const editBtn = e.target.closest('[data-edit-reserve]');
        if (editBtn) {
            openReserveEditor(Number(editBtn.dataset.editReserve));
        }
    });

    el.squadReservesList.addEventListener('click', (e) => {
        const card = e.target.closest('[data-edit-reserve]');
        if (card) openReserveEditor(Number(card.dataset.editReserve));
    });

    // Alternar posição (GOL exclusivo; linha permite marcar várias)
    el.roleSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.role-opt');
        if (!btn || !editingContext) return;
        const clicked = btn.dataset.role;

        if (clicked === 'GOL') {
            editingContext.draftPositions = ['GOL'];
            editingContext.isGk = true;
            editingContext.draftRole = 'GOL';
        } else {
            let current = (editingContext.draftPositions || []).filter(p => p !== 'GOL');
            if (current.includes(clicked)) {
                if (current.length > 1) {
                    current = current.filter(p => p !== clicked);
                }
            } else {
                current.push(clicked);
            }
            if (current.length === 0) current = [clicked];
            editingContext.draftPositions = current;
            editingContext.isGk = false;
            editingContext.draftRole = mapPosToReserveRole(current[0]);
        }

        updateRoleButtons();
        renderSkillsEditor();
    });

    el.skillsEditorList.addEventListener('click', (e) => {
        const btn = e.target.closest('.star-btn');
        if (!btn || !editingContext) return;
        const key = btn.dataset.skillKey;
        const val = Number(btn.dataset.starVal);
        if (key && val >= 1 && val <= 5) {
            if (editingContext.isGk) {
                editingContext.draftSkillsGk[key] = val;
            } else {
                editingContext.draftSkillsOutfield[key] = val;
            }
            renderSkillsEditor();
        }
    });

    el.btnSavePlayer.addEventListener('click', saveEditingPlayer);
    el.btnRemovePlayer.addEventListener('click', removeEditingPlayer);
    el.btnSwapFromStarter.addEventListener('click', () => {
        if (editingContext && editingContext.type === 'starter') {
            openSwapForStarter(editingContext.index);
        }
    });

    // Foto, Pé dominante e Carta do Jogador
    el.btnPickPlayerPhoto.addEventListener('click', () => el.inputPlayerPhoto.click());
    el.inputPlayerPhoto.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file || !editingContext) return;
        try {
            const compressed = await compressImageFileToDataUrl(file);
            if (!compressed) {
                showToast('Não foi possível processar a imagem');
                return;
            }
            editingContext.draftPhoto = compressed;
            updatePlayerPhotoPreview();
            showToast('Foto carregada!');
        } catch {
            showToast('Erro ao carregar foto');
        } finally {
            el.inputPlayerPhoto.value = '';
        }
    });

    el.btnRemovePlayerPhoto.addEventListener('click', () => {
        if (!editingContext) return;
        editingContext.draftPhoto = '';
        updatePlayerPhotoPreview();
    });

    el.footSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-foot]');
        if (!btn || !editingContext) return;
        editingContext.draftFoot = btn.dataset.foot;
        updateFootButtons();
    });

    el.btnOpenCardFromEdit.addEventListener('click', () => {
        if (!editingContext || editingContext.type === 'new-reserve') return;
        const { type, index } = editingContext;
        hideSheet(el.playerSheet);
        openPlayerCard(type, index);
    });

    el.btnEditFromCard.addEventListener('click', () => {
        if (!viewingCardContext) return;
        const { type, index } = viewingCardContext;
        hideSheet(el.playerCardSheet);
        if (type === 'starter') openStarterEditor(index);
        else openReserveEditor(index);
    });

    el.btnExportCardPng.addEventListener('click', async () => {
        if (!viewingCardContext) return;
        try {
            showToast('Gerando carta PNG...');
            const res = await exportPlayerCardPng({ ...viewingCardContext, state });
            if (res?.downloaded) showToast('Carta PNG baixada!');
            else if (res?.shared) showToast('Carta compartilhada!');
        } catch {
            showToast('Erro ao gerar carta PNG');
        }
    });

    // Perfil do Técnico / Usuário
    el.btnUserProfile.addEventListener('click', openProfileSheet);
    el.btnProfileCloudLogin.addEventListener('click', async () => {
        const handle = el.inputProfileHandle.value.trim();
        const pin = el.inputProfilePin.value.trim();
        const res = await cloudSync.loginCloudProfile({
            handle,
            pin,
            localProfile: userProfile,
            onRemoteProfile: handleRemoteProfile
        });
        if (!res.ok) {
            showToast(res.message || 'Erro ao entrar no perfil');
            return;
        }
        userProfile = saveUserProfile(sanitizeProfile({
            ...res.profile,
            pin: pin || res.profile.pin || ''
        }));
        el.inputProfileHandle.value = '';
        el.inputProfilePin.value = '';
        renderHeaderProfile();
        openProfileSheet();
        if (activeTab === 'teams') renderTeamsPage();
        showToast(res.isNew ? `Perfil @${userProfile.handle} criado na nuvem!` : `Bem-vindo, @${userProfile.handle}!`);
    });

    el.btnProfileCloudLogout.addEventListener('click', () => {
        cloudSync.logoutCloudProfile();
        userProfile = saveUserProfile({ ...userProfile, handle: '', pin: '', sharedWithMe: [] });
        renderHeaderProfile();
        openProfileSheet();
        if (activeTab === 'teams') renderTeamsPage();
        showToast('Desconectado do perfil na nuvem');
    });

    el.inputCoachName.addEventListener('input', () => {
        userProfile = saveUserProfile({ ...userProfile, coachName: el.inputCoachName.value || 'Técnico' });
        cloudSync.saveCloudProfile(userProfile);
    });

    el.btnPickCoachPhoto.addEventListener('click', () => el.inputCoachPhoto.click());
    el.inputCoachPhoto.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const compressed = await compressImageFileToDataUrl(file);
            if (!compressed) {
                showToast('Imagem muito grande');
                return;
            }
            userProfile = saveUserProfile({ ...userProfile, coachPhoto: compressed });
            renderHeaderProfile();
            openProfileSheet();
            showToast('Foto do perfil atualizada!');
        } catch {
            showToast('Erro ao carregar foto');
        } finally {
            el.inputCoachPhoto.value = '';
        }
    });

    el.btnRemoveCoachPhoto.addEventListener('click', () => {
        userProfile = saveUserProfile({ ...userProfile, coachPhoto: '' });
        renderHeaderProfile();
        openProfileSheet();
    });

    el.btnGoogleAuth.addEventListener('click', async () => {
        const current = cloudSync.getCurrentUser();
        if (current) {
            await cloudSync.signOutGoogle();
            renderHeaderProfile();
            openProfileSheet();
            showToast('Desconectado do Google');
            return;
        }
        const res = await cloudSync.signInWithGoogle();
        if (res.ok) {
            if (!userProfile.coachPhoto && res.user.photoURL) {
                userProfile = saveUserProfile({
                    ...userProfile,
                    coachName: res.user.displayName || userProfile.coachName
                });
            }
            renderHeaderProfile();
            openProfileSheet();
            showToast('Conectado com Google!');
        } else {
            showToast(res.message || 'Erro ao entrar com Google');
        }
    });

    el.btnSaveCurrentRoom.addEventListener('click', () => {
        userProfile = addSavedRoom(userProfile, currentRoomId, state.teamName);
        openProfileSheet();
        showToast('Sala salva nos seus favoritos!');
    });

    el.savedRoomsList.addEventListener('click', (e) => {
        const openBtn = e.target.closest('[data-open-saved-room]');
        if (openBtn) {
            hideSheet(el.profileSheet);
            switchToRoom(openBtn.dataset.openSavedRoom);
            return;
        }
        const delBtn = e.target.closest('[data-del-saved-room]');
        if (delBtn) {
            userProfile = removeSavedRoom(userProfile, delBtn.dataset.delSavedRoom);
            openProfileSheet();
            showToast('Sala removida dos favoritos');
        }
    });

    el.swapList.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-do-swap-starter]');
        if (!opt) return;
        performSwap(Number(opt.dataset.doSwapStarter), Number(opt.dataset.doSwapReserve));
    });

    // Salas & Compartilhamento
    el.btnShareRoom.addEventListener('click', openRoomSheet);
    el.btnForceSyncCloud.addEventListener('click', async () => {
        if (!guardEditable()) return;
        state.updatedAt = Date.now();
        saveLocalState(currentRoomId, state);
        const res = await cloudSync.pushNow(state, currentRoomId);
        if (res?.ok) {
            showToast('Escalação sincronizada na nuvem!');
        } else {
            showToast(res?.message || 'Erro ao sincronizar na nuvem');
        }
    });

    el.btnCopyRoomLink.addEventListener('click', async () => {
        if (!isReadOnly) {
            const pushed = await cloudSync.pushNow(state, currentRoomId);
            if (!pushed?.ok) showToast(pushed?.message || 'Aviso: não foi possível sincronizar na nuvem');
        }
        copyTextToClipboard(buildRoomShareUrl(currentRoomId, { readOnly: false }), 'Link de edição copiado!');
    });
    el.btnCopyReadOnlyLink.addEventListener('click', async () => {
        if (!isReadOnly) {
            const pushed = await cloudSync.pushNow(state, currentRoomId);
            if (!pushed?.ok) showToast(pushed?.message || 'Aviso: não foi possível sincronizar na nuvem');
        }
        copyTextToClipboard(buildRoomShareUrl(currentRoomId, { readOnly: true }), 'Link somente leitura copiado!');
    });
    el.btnJoinRoom.addEventListener('click', () => {
        const val = el.inputRoomCode.value.trim();
        if (!val) {
            showToast('Digite um código de sala');
            return;
        }
        switchToRoom(val);
    });
    el.btnRandomRoom.addEventListener('click', () => {
        const code = 'racha-' + Math.random().toString(36).slice(2, 7);
        switchToRoom(code);
    });

    // Uniforme, Piso e Escudo
    el.btnJerseyPicker.addEventListener('click', openJerseySheet);
    el.jerseyOptionsGrid.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-jersey-id]');
        if (!opt) return;
        const id = opt.dataset.jerseyId;
        if (JERSEY_THEMES[id]) {
            state.jerseyTheme = id;
            persistState({ cloud: 'now' });
            renderAll();
            openJerseySheet();
            showToast(`Uniforme: ${JERSEY_THEMES[id].label}`);
        }
    });

    el.surfaceOptionsGrid.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-surface-id]');
        if (!opt) return;
        const id = opt.dataset.surfaceId;
        if (PITCH_SURFACES[id]) {
            state.pitchSurface = id;
            persistState({ cloud: 'now' });
            renderAll();
            openJerseySheet();
            showToast(`Piso: ${PITCH_SURFACES[id].label}`);
        }
    });

    el.crestOptionsGrid.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-crest-id]');
        if (!opt) return;
        const id = opt.dataset.crestId;
        if (TEAM_CRESTS[id]) {
            state.teamCrest = id;
            persistState({ cloud: 'now' });
            renderAll();
            openJerseySheet();
            showToast(`Escudo: ${TEAM_CRESTS[id].label}`);
        }
    });

    // Modo Jogo (Cronômetro, Placar, Gols e Ranking)
    el.timerPresets.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-timer-min]');
        if (!btn) return;
        const mins = Number(btn.dataset.timerMin);
        if (!mins) return;
        clearInterval(matchIntervalId);
        matchIntervalId = null;
        matchPresetSeconds = mins * 60;
        matchTimerSeconds = matchPresetSeconds;
        el.timerPresets.querySelectorAll('[data-timer-min]').forEach(b => b.classList.toggle('active', b === btn));
        renderMatch();
    });

    el.btnTimerToggle.addEventListener('click', () => {
        if (matchIntervalId) {
            clearInterval(matchIntervalId);
            matchIntervalId = null;
            renderMatch();
            return;
        }
        if (matchTimerSeconds <= 0) {
            matchTimerSeconds = matchPresetSeconds;
        }
        matchIntervalId = setInterval(() => {
            matchTimerSeconds = Math.max(0, matchTimerSeconds - 1);
            renderMatch();
            if (matchTimerSeconds === 0) {
                clearInterval(matchIntervalId);
                matchIntervalId = null;
                playWhistleSound();
                renderMatch();
                showToast('Fim de jogo!');
            }
        }, 1000);
        renderMatch();
    });

    el.btnTimerReset.addEventListener('click', () => {
        clearInterval(matchIntervalId);
        matchIntervalId = null;
        matchTimerSeconds = matchPresetSeconds;
        renderMatch();
    });

    el.btnWhistle.addEventListener('click', () => {
        playWhistleSound();
    });

    document.querySelectorAll('[data-score-team]').forEach(btn => {
        btn.addEventListener('click', () => {
            const team = btn.dataset.scoreTeam;
            const delta = Number(btn.dataset.scoreDelta);
            if (delta < 0) {
                matchScore[team] = Math.max(0, matchScore[team] + delta);
                renderMatch();
                return;
            }
            if (!guardEditable()) return;
            pendingGoalTeam = team;
            el.goalSheetSubtitle.textContent = `Time ${team}`;
            const pool = getAllSquadPool();
            const opts = ['<option value="">Gol sem autor</option>']
                .concat(pool.map(p => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`))
                .join('');
            el.selectGoalScorer.innerHTML = opts;
            el.selectGoalAssist.innerHTML = '<option value="">Sem assistência</option>' +
                pool.map(p => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join('');
            showSheet(el.goalSheet);
        });
    });

    el.btnSaveGoal.addEventListener('click', () => {
        if (!pendingGoalTeam) return;
        const scorer = el.selectGoalScorer.value;
        const assist = el.selectGoalAssist.value;
        matchScore[pendingGoalTeam] += 1;
        matchScore.log.push({
            team: pendingGoalTeam,
            time: formatTimer(matchTimerSeconds),
            scorer: scorer || 'Gol da equipe',
            assist: assist && assist !== scorer ? assist : ''
        });
        if (scorer) {
            recordPlayerStat(state, scorer, { goals: 1 });
        }
        if (assist && assist !== scorer) {
            recordPlayerStat(state, assist, { assists: 1 });
        }
        if (scorer || assist) {
            persistState({ cloud: 'now' });
        }
        pendingGoalTeam = null;
        hideSheet(el.goalSheet);
        renderMatch();
        renderRanking();
        showToast('Gol registrado!');
    });

    el.btnResetMatch.addEventListener('click', () => {
        matchScore = { A: 0, B: 0, log: [] };
        renderMatch();
        showToast('Placar zerado');
    });

    el.rankingSortBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rank-sort]');
        if (!btn) return;
        rankingSortBy = btn.dataset.rankSort;
        renderRanking();
    });

    el.btnAddPresence.addEventListener('click', () => {
        if (!guardEditable()) return;
        const pool = getAllSquadPool().filter(p => drawSelection.has(p.uid));
        const list = pool.length > 0 ? pool : getAllSquadPool();
        if (list.length === 0) {
            showToast('Nenhum jogador cadastrado');
            return;
        }
        list.forEach(p => recordPlayerStat(state, p.name, { games: 1 }));
        persistState({ cloud: 'now' });
        renderRanking();
        showToast(`Presença registrada para ${list.length} jogadores!`);
    });

    el.btnResetRanking.addEventListener('click', () => {
        if (!guardEditable()) return;
        openConfirm(
            'Zerar Ranking da Pelada',
            'Todos os gols, assistências e presenças registrados serão apagados.',
            () => {
                state.stats = {};
                persistState({ cloud: 'now' });
                renderRanking();
                showToast('Ranking zerado');
            }
        );
    });

    // Exportar PNG
    el.btnExportPng.addEventListener('click', async () => {
        try {
            showToast('Gerando imagem...');
            const res = await exportLineupPng(state);
            if (res?.downloaded) showToast('Imagem PNG baixada!');
            else if (res?.shared) showToast('Escalação compartilhada!');
        } catch {
            showToast('Erro ao gerar imagem');
        }
    });

    // Sorteio
    el.drawChecklist.addEventListener('change', (e) => {
        const cb = e.target.closest('[data-draw-uid]');
        if (!cb) return;
        const uid = cb.dataset.drawUid;
        if (cb.checked) drawSelection.add(uid);
        else drawSelection.delete(uid);
        renderDraw();
    });

    el.btnSelectAllDraw.addEventListener('click', () => {
        getAllSquadPool().forEach(p => drawSelection.add(p.uid));
        renderDraw();
    });

    el.btnClearAllDraw.addEventListener('click', () => {
        drawSelection.clear();
        renderDraw();
    });

    el.btnRunDraw.addEventListener('click', () => {
        const pool = getAllSquadPool().filter(p => drawSelection.has(p.uid));
        if (pool.length < 2) {
            showToast('Selecione pelo menos 2 jogadores');
            return;
        }
        lastDrawResult = drawBalancedTeams(pool, { shuffle: true });
        renderDrawResult();
        showToast('Times sorteados com equilíbrio!');
    });

    el.btnCopyDraw.addEventListener('click', () => {
        if (!lastDrawResult) return;
        copyTextToClipboard(formatDrawForWhatsApp(lastDrawResult, state.teamName), 'Sorteio copiado para o WhatsApp!');
    });

    // Backup JSON
    el.btnExportJson.addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `escalacao-${currentRoomId}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Backup JSON exportado!');
    });

    el.btnImportJson.addEventListener('click', () => el.inputImportJson.click());
    el.inputImportJson.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            state = sanitizeState(parsed);
            syncDrawSelectionWithSquad();
            persistState({ cloud: 'now' });
            renderAll();
            showToast('Elenco importado com sucesso!');
        } catch {
            showToast('Arquivo JSON inválido');
        } finally {
            el.inputImportJson.value = '';
        }
    });

    async function recoverLegacyLineup() {
        if (!guardEditable()) return;
        const legacy = loadLegacyBackupState();
        if (!legacy) {
            showToast('Nenhuma escalação antiga encontrada neste aparelho');
            return;
        }
        state = { ...legacy, updatedAt: Date.now() };
        saveLocalState(currentRoomId, state);
        userProfile = ensureRoomInProfile(userProfile, currentRoomId, state.teamName);
        if (userProfile.handle) cloudSync.saveCloudProfile(userProfile);
        drawSelection.clear();
        syncDrawSelectionWithSquad();
        renderAll();
        el.legacyRecoveryBanner.style.display = 'none';
        const pushed = await cloudSync.pushNow(state, currentRoomId);
        if (pushed?.ok) {
            showToast(`"${state.teamName}" recuperado e salvo na nuvem!`);
        } else {
            showToast(`"${state.teamName}" recuperado localmente!`);
        }
    }

    el.btnRecoverLegacy.addEventListener('click', recoverLegacyLineup);
    el.btnBannerRecoverLegacy.addEventListener('click', recoverLegacyLineup);
    el.btnDismissLegacyBanner.addEventListener('click', () => {
        el.legacyRecoveryBanner.style.display = 'none';
    });

    // Restaurar / Limpar
    el.btnResetDefault.addEventListener('click', () => {
        if (!guardEditable()) return;
        openConfirm(
            'Carregar Elenco de Exemplo',
            'Isso vai substituir o time atual pelos 11 titulares e 5 reservas de exemplo.',
            () => {
                state = getSampleState();
                drawSelection.clear();
                syncDrawSelectionWithSquad();
                persistState({ cloud: 'now' });
                renderAll();
                showToast('Elenco de exemplo carregado');
            }
        );
    });

    el.btnClearAll.addEventListener('click', () => {
        if (!guardEditable()) return;
        openConfirm(
            'Limpar Toda a Escalação',
            'Todos os titulares e reservas serão removidos.',
            () => {
                state.starters = Array(11).fill(null);
                state.reserves = [];
                drawSelection.clear();
                lastDrawResult = null;
                renderDrawResult();
                persistState({ cloud: 'now' });
                renderAll();
                showToast('Escalação limpa');
            }
        );
    });

    el.btnConfirmAction.addEventListener('click', () => {
        if (typeof confirmCallback === 'function') confirmCallback();
        confirmCallback = null;
        hideSheet(el.confirmSheet);
    });

    // Fechar sheets (botão X, fundo escuro ou tecla Escape)
    document.querySelectorAll('[data-close]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.close);
            if (target) hideSheet(target);
        });
    });

    [el.playerSheet, el.playerCardSheet, el.profileSheet, el.shareProfileSheet, el.newTeamSheet, el.swapSheet, el.roomSheet, el.jerseySheet, el.goalSheet, el.confirmSheet].forEach(sheet => {
        sheet.addEventListener('click', (e) => {
            if (e.target === sheet) hideSheet(sheet);
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllSheets();
        }
    });

    // =========================================================================
    // PWA SERVICE WORKER & INICIALIZAÇÃO
    // =========================================================================
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
        navigator.serviceWorker.register('./sw.js').catch(() => { });
    }

    if (isReadOnly) {
        el.readOnlyBanner.style.display = 'block';
        el.teamNameInput.readOnly = true;
        el.btnAutoBest.style.display = 'none';
        el.btnAutoMixed.style.display = 'none';
        el.tacticSideDock.style.display = 'none';
        el.btnNewTeam.style.display = 'none';
        el.btnForceSyncCloud.style.display = 'none';
        el.btnAddReserve.style.display = 'none';
        el.btnImportJson.style.display = 'none';
        el.btnRecoverLegacy.style.display = 'none';
        el.btnResetDefault.style.display = 'none';
        el.btnClearAll.style.display = 'none';
        el.btnAddPresence.style.display = 'none';
        el.btnResetRanking.style.display = 'none';
    }

    syncDrawSelectionWithSquad();
    renderAll();

    if (!isReadOnly) {
        const legacy = loadLegacyBackupState();
        if (legacy && legacy.teamName && legacy.teamName !== state.teamName) {
            el.legacyBannerText.textContent = `Escalação antiga encontrada: ${legacy.teamName}`;
            el.legacyRecoveryBanner.style.display = 'flex';
        }
    }

    cloudSync.init(currentRoomId);
})();
