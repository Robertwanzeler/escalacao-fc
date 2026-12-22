import { sanitizeRoomId } from './state.js';

// =========================================================================
// PERFIL DO TÉCNICO / USUÁRIO & SALAS FAVORITAS (LOCALSTORAGE)
// =========================================================================

const PROFILE_STORAGE_KEY = 'escalacao_fc_user_profile_v1';

export function sanitizeHandle(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw
        .trim()
        .toLowerCase()
        .replace(/^@+/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]+/g, '')
        .slice(0, 24);
}

export function getDefaultProfile() {
    return {
        handle: '',
        pin: '',
        coachName: 'Técnico',
        coachPhoto: '',
        savedRooms: [],
        sharedWithMe: []
    };
}

export function sanitizeProfile(raw) {
    const def = getDefaultProfile();
    if (!raw || typeof raw !== 'object') return def;

    const handle = sanitizeHandle(raw.handle || '');
    const pin = typeof raw.pin === 'string' ? raw.pin.replace(/\D+/g, '').slice(0, 4) : '';

    const coachName = typeof raw.coachName === 'string' && raw.coachName.trim()
        ? raw.coachName.trim().slice(0, 28)
        : def.coachName;

    const coachPhoto = typeof raw.coachPhoto === 'string' && (raw.coachPhoto.startsWith('data:image/') || raw.coachPhoto.startsWith('https://')) && raw.coachPhoto.length <= 46000
        ? raw.coachPhoto
        : '';

    const savedRooms = Array.isArray(raw.savedRooms)
        ? raw.savedRooms
            .filter(r => r && r.roomId)
            .map(r => ({
                roomId: sanitizeRoomId(r.roomId),
                teamName: typeof r.teamName === 'string' && r.teamName.trim() ? r.teamName.trim().slice(0, 28) : sanitizeRoomId(r.roomId),
                savedAt: Number(r.savedAt) || Date.now()
            }))
            .slice(0, 20)
        : [];

    const sharedWithMe = Array.isArray(raw.sharedWithMe)
        ? raw.sharedWithMe
            .filter(s => s && s.roomId)
            .map(s => ({
                roomId: sanitizeRoomId(s.roomId),
                teamName: typeof s.teamName === 'string' && s.teamName.trim() ? s.teamName.trim().slice(0, 28) : sanitizeRoomId(s.roomId),
                fromHandle: sanitizeHandle(s.fromHandle || ''),
                fromName: typeof s.fromName === 'string' ? s.fromName.trim().slice(0, 28) : '',
                readOnly: Boolean(s.readOnly),
                sharedAt: Number(s.sharedAt) || Date.now()
            }))
            .slice(0, 30)
        : [];

    return { handle, pin, coachName, coachPhoto, savedRooms, sharedWithMe };
}

export function loadUserProfile() {
    if (typeof localStorage === 'undefined') return getDefaultProfile();
    try {
        const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (raw) return sanitizeProfile(JSON.parse(raw));
    } catch {
        // Ignora erro em WebViews restritas
    }
    return getDefaultProfile();
}

export function saveUserProfile(profile) {
    const clean = sanitizeProfile(profile);
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(clean));
        } catch {
            // Ignora erro de quota
        }
    }
    return clean;
}

export function addSavedRoom(profile, roomId, teamName) {
    const cleanRoom = sanitizeRoomId(roomId);
    const clean = sanitizeProfile(profile);
    const filtered = clean.savedRooms.filter(r => r.roomId !== cleanRoom);
    filtered.unshift({
        roomId: cleanRoom,
        teamName: (teamName || cleanRoom).trim().slice(0, 28),
        savedAt: Date.now()
    });
    return saveUserProfile({
        ...clean,
        savedRooms: filtered.slice(0, 20)
    });
}

export function removeSavedRoom(profile, roomId) {
    const cleanRoom = sanitizeRoomId(roomId);
    const clean = sanitizeProfile(profile);
    return saveUserProfile({
        ...clean,
        savedRooms: clean.savedRooms.filter(r => r.roomId !== cleanRoom)
    });
}

export function removeSharedRoom(profile, roomId) {
    const cleanRoom = sanitizeRoomId(roomId);
    const clean = sanitizeProfile(profile);
    return saveUserProfile({
        ...clean,
        sharedWithMe: clean.sharedWithMe.filter(s => s.roomId !== cleanRoom)
    });
}

export function ensureRoomInProfile(profile, roomId, teamName) {
    const cleanRoom = sanitizeRoomId(roomId);
    const clean = sanitizeProfile(profile);
    const idx = clean.savedRooms.findIndex(r => r.roomId === cleanRoom);
    const nextRooms = [...clean.savedRooms];
    const nextName = (teamName || cleanRoom).trim().slice(0, 28);

    if (idx >= 0) {
        if (nextRooms[idx].teamName === nextName) return clean;
        nextRooms[idx] = { ...nextRooms[idx], teamName: nextName };
    } else {
        nextRooms.push({
            roomId: cleanRoom,
            teamName: nextName,
            savedAt: Date.now()
        });
    }
    return saveUserProfile({
        ...clean,
        savedRooms: nextRooms.slice(0, 20)
    });
}

export function generateUniqueRoomId(baseName, existingRooms = []) {
    const rawSlug = sanitizeRoomId(baseName || 'novo-time');
    const base = rawSlug === 'time_principal' ? 'novo-time' : rawSlug;
    const used = new Set((existingRooms || []).map(r => r.roomId));
    if (!used.has(base)) return base;

    for (let i = 2; i < 100; i++) {
        const candidate = `${base.slice(0, 28)}-${i}`;
        if (!used.has(candidate)) return candidate;
    }
    return `${base.slice(0, 22)}-${Date.now().toString(36).slice(-5)}`;
}
