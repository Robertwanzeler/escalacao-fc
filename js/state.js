import {
    DEFAULT_ROOM_ID,
    GK_SKILLS,
    JERSEY_THEMES,
    LEGACY_LOCAL_STORAGE_KEY,
    LOCAL_STORAGE_PREFIX,
    MODALITIES,
    OUTFIELD_SKILLS,
    PITCH_SURFACES,
    PLAYER_POSITIONS,
    TEAM_CRESTS,
    mapSlotRoleToPosition
} from './config.js';

export function getSkillDefs(isGk) {
    return isGk ? GK_SKILLS : OUTFIELD_SKILLS;
}

export function createDefaultSkills(isGk, base = 3) {
    const defs = getSkillDefs(isGk);
    const obj = {};
    defs.forEach(s => { obj[s.key] = base; });
    return obj;
}

export function normalizeSkills(skills, isGk) {
    const defs = getSkillDefs(isGk);
    const result = {};
    defs.forEach(def => {
        const val = skills && Number(skills[def.key]);
        result[def.key] = (val >= 1 && val <= 5) ? val : 3;
    });
    return result;
}

export function getPlayerSkills(player, isGk) {
    if (!player) return createDefaultSkills(isGk, 3);
    if (isGk) {
        return normalizeSkills(player.skillsGk || (player.isGk ? player.skills : null), true);
    }
    return normalizeSkills(player.skillsOutfield || (!player.isGk ? player.skills : null), false);
}

export function calcPlayerAvg(player, isGk) {
    if (!player || !player.name) return 0;
    const defs = getSkillDefs(isGk);
    const skills = getPlayerSkills(player, isGk);
    const sum = defs.reduce((acc, s) => acc + skills[s.key], 0);
    return sum / defs.length;
}

export function getActiveModality(state) {
    return MODALITIES[state?.modality] || MODALITIES['11'];
}

export function getActiveSlots(state) {
    const mod = getActiveModality(state);
    return mod.formations[state?.formation] || mod.formations[mod.defaultFormation];
}

export function calcTeamAvg(state) {
    const mod = getActiveModality(state);
    let total = 0;
    let count = 0;
    for (let idx = 0; idx < mod.count; idx++) {
        const p = state.starters[idx];
        if (p && p.name && p.name.trim()) {
            total += calcPlayerAvg(p, idx === 0);
            count++;
        }
    }
    return count > 0 ? total / count : 0;
}

export function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function isNaturalGoalkeeper(player) {
    if (!player) return false;
    if (Array.isArray(player.positions) && player.positions.includes('GOL')) return true;
    if (player.prefRole === 'GOL') return true;
    if (player.isGk === true) return true;
    // Resgate automático de goleiros que ficaram salvos em slots de linha (notas GK customizadas e linha no padrão 3.0)
    const gkAvg = calcPlayerAvg(player, true);
    const outAvg = calcPlayerAvg(player, false);
    if (gkAvg > 3.01 && Math.abs(outAvg - 3) < 0.01) return true;
    return false;
}

export function normalizePositions(positions, fallbackIsGk = false, fallbackRole = 'MEI') {
    if (fallbackIsGk) return ['GOL'];
    const validLine = PLAYER_POSITIONS.filter(p => p !== 'GOL');
    if (Array.isArray(positions)) {
        const filtered = [...new Set(positions.filter(p => validLine.includes(p)))];
        if (filtered.length > 0) return filtered;
    }
    if (fallbackRole === 'DEF') return ['ZAG', 'LAT'];
    if (fallbackRole === 'MEI') return ['VOL', 'MEI'];
    if (fallbackRole === 'ATA') return ['ATA'];
    const mapped = mapSlotRoleToPosition(fallbackRole);
    return validLine.includes(mapped) ? [mapped] : ['MEI'];
}

function makePlayerRecord({ name, number, isGk, isCaptain = false, positions, fallbackRole = 'MEI', photo = '', foot = 'Destro', bio = '', skillsOutfield, skillsGk, skills }) {
    const out = normalizeSkills(skillsOutfield || (!isGk ? skills : null), false);
    const gk = normalizeSkills(skillsGk || (isGk ? skills : null), true);
    const temp = { name, isGk: Boolean(isGk), positions, skillsOutfield: out, skillsGk: gk };
    const naturalGk = isNaturalGoalkeeper(temp);
    const finalPositions = normalizePositions(positions, naturalGk, fallbackRole);
    const cleanPhoto = typeof photo === 'string' && photo.startsWith('data:image/') && photo.length <= 46000 ? photo : '';
    const cleanFoot = ['Destro', 'Canhoto', 'Ambidestro'].includes(foot) ? foot : 'Destro';
    const cleanBio = typeof bio === 'string' ? bio.trim().slice(0, 60) : '';
    return {
        name: String(name).slice(0, 24),
        number: number ? Number(number) : 10,
        isGk: Boolean(isGk),
        isCaptain: Boolean(isCaptain),
        positions: finalPositions,
        photo: cleanPhoto,
        foot: cleanFoot,
        bio: cleanBio,
        skillsOutfield: out,
        skillsGk: gk
    };
}

export function getDefaultState() {
    return {
        teamName: 'Meu Time',
        modality: '11',
        formation: '4-3-3',
        jerseyTheme: 'emerald',
        pitchSurface: 'auto',
        teamCrest: 'shield',
        stats: {},
        customPositions: {},
        tacticArrows: [],
        starters: Array(11).fill(null),
        reserves: [],
        updatedAt: 0
    };
}

export function getSampleState() {
    return {
        teamName: 'Resenha FC',
        modality: '11',
        formation: '4-3-3',
        jerseyTheme: 'emerald',
        pitchSurface: 'auto',
        teamCrest: 'shield',
        stats: {},
        customPositions: {},
        tacticArrows: [],
        starters: [
            makePlayerRecord({ name: 'Alisson', number: 1, isGk: true, positions: ['GOL'], skillsGk: { ref: 5, ela: 5, man: 4, rep: 4, pos: 5, sai: 4 } }),
            makePlayerRecord({ name: 'Guilherme', number: 6, isGk: false, positions: ['LAT', 'MEI'], skillsOutfield: { vel: 4, chu: 3, pas: 4, dri: 4, def: 4, fis: 3 } }),
            makePlayerRecord({ name: 'Marquinhos', number: 4, isGk: false, isCaptain: true, positions: ['ZAG', 'VOL'], skillsOutfield: { vel: 4, chu: 2, pas: 4, dri: 3, def: 5, fis: 4 } }),
            makePlayerRecord({ name: 'Gabriel', number: 3, isGk: false, positions: ['ZAG'], skillsOutfield: { vel: 3, chu: 2, pas: 3, dri: 2, def: 5, fis: 5 } }),
            makePlayerRecord({ name: 'Danilo', number: 2, isGk: false, positions: ['LAT', 'ZAG'], skillsOutfield: { vel: 4, chu: 3, pas: 4, dri: 3, def: 4, fis: 4 } }),
            makePlayerRecord({ name: 'Paquetá', number: 8, isGk: false, positions: ['MEI', 'VOL'], skillsOutfield: { vel: 4, chu: 4, pas: 5, dri: 5, def: 3, fis: 4 } }),
            makePlayerRecord({ name: 'Bruno G.', number: 5, isGk: false, positions: ['VOL', 'MEI'], skillsOutfield: { vel: 3, chu: 3, pas: 5, dri: 4, def: 4, fis: 5 } }),
            makePlayerRecord({ name: 'Andreas', number: 10, isGk: false, positions: ['MEI', 'ATA'], skillsOutfield: { vel: 4, chu: 4, pas: 5, dri: 4, def: 3, fis: 3 } }),
            makePlayerRecord({ name: 'Vini Jr', number: 7, isGk: false, positions: ['ATA', 'MEI'], skillsOutfield: { vel: 5, chu: 4, pas: 4, dri: 5, def: 2, fis: 4 } }),
            makePlayerRecord({ name: 'Pedro', number: 9, isGk: false, positions: ['ATA'], skillsOutfield: { vel: 3, chu: 5, pas: 4, dri: 4, def: 2, fis: 4 } }),
            makePlayerRecord({ name: 'Raphinha', number: 11, isGk: false, positions: ['ATA', 'MEI'], skillsOutfield: { vel: 5, chu: 4, pas: 4, dri: 5, def: 3, fis: 4 } })
        ],
        reserves: [
            { id: 'res-1', prefRole: 'GOL', ...makePlayerRecord({ name: 'Bento', number: 12, isGk: true, positions: ['GOL'], skillsGk: { ref: 4, ela: 4, man: 4, rep: 4, pos: 4, sai: 3 } }) },
            { id: 'res-2', prefRole: 'DEF', ...makePlayerRecord({ name: 'Militão', number: 14, isGk: false, positions: ['ZAG', 'LAT'], skillsOutfield: { vel: 5, chu: 2, pas: 3, dri: 3, def: 5, fis: 4 } }) },
            { id: 'res-3', prefRole: 'MEI', ...makePlayerRecord({ name: 'Gerson', number: 15, isGk: false, positions: ['VOL', 'MEI'], skillsOutfield: { vel: 3, chu: 3, pas: 4, dri: 4, def: 4, fis: 5 } }) },
            { id: 'res-4', prefRole: 'ATA', ...makePlayerRecord({ name: 'Rodrygo', number: 17, isGk: false, positions: ['ATA', 'MEI'], skillsOutfield: { vel: 5, chu: 4, pas: 4, dri: 5, def: 2, fis: 3 } }) },
            { id: 'res-5', prefRole: 'ATA', ...makePlayerRecord({ name: 'Endrick', number: 19, isGk: false, positions: ['ATA'], skillsOutfield: { vel: 5, chu: 4, pas: 3, dri: 4, def: 2, fis: 5 } }) }
        ],
        updatedAt: 0
    };
}

export function sanitizeState(raw) {
    const fallback = getDefaultState();
    if (!raw || typeof raw !== 'object') return fallback;

    const modality = MODALITIES[raw.modality] ? raw.modality : '11';
    const modDef = MODALITIES[modality];
    const formation = modDef.formations[raw.formation] ? raw.formation : modDef.defaultFormation;
    const jerseyTheme = JERSEY_THEMES[raw.jerseyTheme] ? raw.jerseyTheme : 'emerald';
    const pitchSurface = PITCH_SURFACES[raw.pitchSurface] ? raw.pitchSurface : 'auto';
    const teamCrest = TEAM_CRESTS[raw.teamCrest] ? raw.teamCrest : 'shield';

    const stats = {};
    if (raw.stats && typeof raw.stats === 'object') {
        Object.entries(raw.stats).forEach(([key, val]) => {
            if (!val || typeof val !== 'object' || !val.name) return;
            const cleanKey = String(key).slice(0, 32);
            stats[cleanKey] = {
                name: String(val.name).slice(0, 24),
                goals: Math.max(0, parseInt(val.goals, 10) || 0),
                assists: Math.max(0, parseInt(val.assists, 10) || 0),
                games: Math.max(0, parseInt(val.games, 10) || 0)
            };
        });
    }

    const rawSlots = modDef.formations[formation] || [];
    const rawStarters = Array.isArray(raw.starters) ? raw.starters : [];
    const starters = Array.from({ length: 11 }, (_, idx) => {
        const p = rawStarters[idx];
        if (!p || !p.name) {
            return idx < fallback.starters.length && rawStarters.length === 0 ? fallback.starters[idx] : null;
        }
        const isGk = idx === 0;
        return makePlayerRecord({
            name: p.name,
            number: p.number || (idx + 1),
            isGk,
            isCaptain: p.isCaptain,
            positions: p.positions,
            fallbackRole: rawSlots[idx]?.role || 'MEI',
            photo: p.photo,
            foot: p.foot,
            bio: p.bio,
            skillsOutfield: p.skillsOutfield,
            skillsGk: p.skillsGk,
            skills: p.skills
        });
    });

    // Garante no máximo 1 capitão entre os titulares
    let foundCaptain = false;
    starters.forEach((p) => {
        if (!p) return;
        if (p.isCaptain) {
            if (foundCaptain) p.isCaptain = false;
            else foundCaptain = true;
        }
    });

    const reserves = Array.isArray(raw.reserves)
        ? raw.reserves.filter(r => r && r.name).map((r, i) => {
            const prefRole = ['GOL', 'DEF', 'MEI', 'ATA'].includes(r.prefRole) ? r.prefRole : 'MEI';
            const isGk = prefRole === 'GOL';
            const rec = makePlayerRecord({
                name: r.name,
                number: r.number || (12 + i),
                isGk,
                isCaptain: false,
                positions: r.positions,
                fallbackRole: prefRole,
                photo: r.photo,
                foot: r.foot,
                bio: r.bio,
                skillsOutfield: r.skillsOutfield,
                skillsGk: r.skillsGk,
                skills: r.skills
            });
            return {
                id: r.id || ('res-' + Date.now() + '-' + i),
                prefRole: rec.positions.includes('GOL') ? 'GOL' : prefRole,
                ...rec
            };
        })
        : fallback.reserves;

    const customPositions = {};
    if (raw.customPositions && typeof raw.customPositions === 'object') {
        Object.entries(raw.customPositions).forEach(([fkey, posMap]) => {
            if (!posMap || typeof posMap !== 'object') return;
            const cleanMap = {};
            Object.entries(posMap).forEach(([idxKey, coords]) => {
                if (!coords || typeof coords !== 'object') return;
                const x = Number(coords.x);
                const y = Number(coords.y);
                if (Number.isFinite(x) && Number.isFinite(y)) {
                    cleanMap[String(idxKey)] = {
                        x: Math.max(6, Math.min(94, x)),
                        y: Math.max(8, Math.min(92, y))
                    };
                }
            });
            if (Object.keys(cleanMap).length > 0) {
                customPositions[String(fkey).slice(0, 32)] = cleanMap;
            }
        });
    }

    const tacticArrows = Array.isArray(raw.tacticArrows)
        ? raw.tacticArrows
            .filter(a => a && Number.isFinite(Number(a.x1)) && Number.isFinite(Number(a.y1)) && Number.isFinite(Number(a.x2)) && Number.isFinite(Number(a.y2)))
            .slice(0, 20)
            .map(a => ({
                x1: Math.max(0, Math.min(100, Number(a.x1))),
                y1: Math.max(0, Math.min(100, Number(a.y1))),
                x2: Math.max(0, Math.min(100, Number(a.x2))),
                y2: Math.max(0, Math.min(100, Number(a.y2))),
                color: typeof a.color === 'string' ? a.color.slice(0, 20) : '#fbbf24'
            }))
        : [];

    return {
        teamName: typeof raw.teamName === 'string' && raw.teamName.trim() ? raw.teamName.slice(0, 28) : fallback.teamName,
        modality,
        formation,
        jerseyTheme,
        pitchSurface,
        teamCrest,
        stats,
        customPositions,
        tacticArrows,
        starters,
        reserves,
        updatedAt: Number(raw.updatedAt) || 0
    };
}

export function getFormationKey(state) {
    return `${state?.modality || '11'}:${state?.formation || '4-3-3'}`;
}

export function getSlotPosition(state, idx) {
    const slots = getActiveSlots(state);
    const base = slots[idx] || { x: 50, y: 50 };
    const key = getFormationKey(state);
    const custom = state?.customPositions?.[key]?.[String(idx)];
    if (custom && Number.isFinite(custom.x) && Number.isFinite(custom.y)) {
        return { x: custom.x, y: custom.y };
    }
    return { x: base.x, y: base.y };
}

export function resolvePitchSurface(state) {
    if (state?.pitchSurface && state.pitchSurface !== 'auto' && PITCH_SURFACES[state.pitchSurface]) {
        return state.pitchSurface;
    }
    if (state?.modality === '5') return 'futsal-blue';
    if (state?.modality === '7') return 'society';
    return 'stadium';
}

export function isReadOnlyFromUrl() {
    if (typeof window === 'undefined') return false;
    try {
        const val = new URLSearchParams(window.location.search).get('view');
        return val === '1' || val === 'true';
    } catch {
        return false;
    }
}

export function recordPlayerStat(state, playerName, { goals = 0, assists = 0, games = 0 } = {}) {
    if (!state || !playerName || !String(playerName).trim()) return;
    if (!state.stats || typeof state.stats !== 'object') state.stats = {};
    const cleanName = String(playerName).trim().slice(0, 24);
    const key = cleanName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
    if (!key) return;
    const current = state.stats[key] || { name: cleanName, goals: 0, assists: 0, games: 0 };
    current.name = cleanName;
    current.goals = Math.max(0, current.goals + goals);
    current.assists = Math.max(0, current.assists + assists);
    current.games = Math.max(0, current.games + games);
    state.stats[key] = current;
}

export function getSortedRanking(state, sortBy = 'mvp') {
    const entries = Object.entries(state?.stats || {}).map(([key, item]) => ({
        key,
        name: item.name,
        goals: item.goals || 0,
        assists: item.assists || 0,
        games: item.games || 0,
        mvp: (item.goals || 0) * 3 + (item.assists || 0) * 2 + (item.games || 0)
    }));

    return entries.sort((a, b) => {
        if (b[sortBy] !== a[sortBy]) return b[sortBy] - a[sortBy];
        if (b.mvp !== a.mvp) return b.mvp - a.mvp;
        return a.name.localeCompare(b.name, 'pt-BR');
    });
}

export function getPlayerStats(state, playerName) {
    if (!state?.stats || !playerName) return { goals: 0, assists: 0, games: 0, mvp: 0 };
    const key = String(playerName).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
    const item = state.stats[key];
    if (!item) return { goals: 0, assists: 0, games: 0, mvp: 0 };
    const goals = item.goals || 0;
    const assists = item.assists || 0;
    const games = item.games || 0;
    return { goals, assists, games, mvp: goals * 3 + assists * 2 + games };
}

export async function compressImageFileToDataUrl(file, maxSize = 160, quality = 0.76) {
    if (!file) return '';
    const imgUrl = URL.createObjectURL(file);
    try {
        const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = imgUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');

        // Crop central quadrado
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSize, maxSize);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 45000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        return dataUrl.length <= 46000 ? dataUrl : '';
    } finally {
        URL.revokeObjectURL(imgUrl);
    }
}

export function sanitizeRoomId(raw) {
    if (!raw || typeof raw !== 'string') return DEFAULT_ROOM_ID;
    const cleaned = raw
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32);
    return cleaned || DEFAULT_ROOM_ID;
}

export function getRoomIdFromUrl() {
    if (typeof window === 'undefined') return DEFAULT_ROOM_ID;
    try {
        const params = new URLSearchParams(window.location.search);
        const raw = params.get('sala');
        return sanitizeRoomId(raw);
    } catch {
        return DEFAULT_ROOM_ID;
    }
}

export function setRoomInUrl(roomId) {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    const clean = sanitizeRoomId(roomId);
    const url = new URL(window.location.href);
    if (clean === DEFAULT_ROOM_ID) {
        url.searchParams.delete('sala');
    } else {
        url.searchParams.set('sala', clean);
    }
    window.history.replaceState({}, '', url.toString());
}

export function buildRoomShareUrl(roomId, { readOnly = false } = {}) {
    if (typeof window === 'undefined') {
        const clean = sanitizeRoomId(roomId);
        const params = new URLSearchParams();
        if (clean !== DEFAULT_ROOM_ID) params.set('sala', clean);
        if (readOnly) params.set('view', '1');
        const q = params.toString();
        return q ? `?${q}` : '?';
    }
    const clean = sanitizeRoomId(roomId);
    const url = new URL(window.location.href);
    if (clean === DEFAULT_ROOM_ID) {
        url.searchParams.delete('sala');
    } else {
        url.searchParams.set('sala', clean);
    }
    if (readOnly) {
        url.searchParams.set('view', '1');
    } else {
        url.searchParams.delete('view');
    }
    return url.toString();
}

export function loadLocalState(roomId = DEFAULT_ROOM_ID) {
    if (typeof localStorage === 'undefined') return getDefaultState();
    const cleanRoom = sanitizeRoomId(roomId);
    const key = `${LOCAL_STORAGE_PREFIX}${cleanRoom}`;

    try {
        const fromLocal = localStorage.getItem(key);
        if (fromLocal) return sanitizeState(JSON.parse(fromLocal));

        // Migração automática do formato legado v2 apenas para a sala principal
        if (cleanRoom === DEFAULT_ROOM_ID) {
            const legacy = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
            if (legacy) return sanitizeState(JSON.parse(legacy));
        }
    } catch {
        // Ignora erro em WebViews restritas
    }
    return getDefaultState();
}

export function saveLocalState(roomId, state) {
    if (typeof localStorage === 'undefined') return;
    const cleanRoom = sanitizeRoomId(roomId);
    const key = `${LOCAL_STORAGE_PREFIX}${cleanRoom}`;
    try {
        localStorage.setItem(key, JSON.stringify(state));
    } catch {
        // Ignora erro de quota ou WebView restrita
    }
}

export function loadLegacyBackupState() {
    const candidates = [];
    if (typeof localStorage !== 'undefined') {
        try {
            const raw = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
            if (raw) candidates.push(raw);
        } catch {
            // Ignora
        }
    }
    if (typeof sessionStorage !== 'undefined') {
        try {
            const rawSess = sessionStorage.getItem('escalacao_fc_session_v2');
            if (rawSess) candidates.push(rawSess);
        } catch {
            // Ignora
        }
    }

    for (const raw of candidates) {
        try {
            const parsed = JSON.parse(raw);
            const sanitized = sanitizeState(parsed);
            const count = sanitized.starters.filter(Boolean).length + sanitized.reserves.length;
            if (count > 0) return sanitized;
        } catch {
            // Ignora JSON inválido
        }
    }
    return null;
}
