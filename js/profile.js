import { sanitizeRoomId } from './state.js';

// =========================================================================
// PERFIL DO TÉCNICO / USUÁRIO & SALAS FAVORITAS (LOCALSTORAGE)
// =========================================================================

const PROFILE_STORAGE_KEY = 'escalacao_fc_user_profile_v1';

export function getDefaultProfile() {
    return {
        coachName: 'Técnico',
        coachPhoto: '',
        savedRooms: []
    };
}

export function sanitizeProfile(raw) {
    const def = getDefaultProfile();
    if (!raw || typeof raw !== 'object') return def;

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

    return { coachName, coachPhoto, savedRooms };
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
