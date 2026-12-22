import { CUSTOM_FIREBASE_CONFIG } from './config.js';
import { sanitizeHandle } from './profile.js';
import { sanitizeRoomId } from './state.js';

// =========================================================================
// SINCRONIZAÇÃO NA NUVEM (FIREBASE FIRESTORE POR SALA + PERFIS + DEBOUNCE)
// =========================================================================

export function createCloudSync({ getLocalState, onRemoteState, onStatus, onReady }) {
    let cloudDb = null;
    let fsMod = null;
    let authModRef = null;
    let authRef = null;
    let cloudDocRef = null;
    let unsubscribe = null;
    let profileUnsubscribe = null;
    let cloudReady = false;
    let initPromise = null;
    let lastError = null;
    let debounceTimer = null;
    let currentRoomId = 'time_principal';

    function formatFirebaseError(err) {
        const code = err?.code || '';
        if (code === 'permission-denied') return 'Permissão negada nas regras do Firestore';
        if (code === 'unavailable') return 'Sem internet ou Firestore indisponível';
        if (code === 'unauthenticated') return 'Falha na autenticação anônima do Firebase';
        if (code) return `Erro Firebase (${code})`;
        return err?.message ? `Erro: ${String(err.message).slice(0, 48)}` : 'Erro de conexão com a nuvem';
    }

    function emitStatus(mode, text) {
        if (typeof onStatus === 'function') onStatus(mode, text);
    }

    function subscribeToRoom(roomId) {
        if (!cloudReady || !cloudDb || !fsMod) return;
        if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
        }

        currentRoomId = sanitizeRoomId(roomId);
        cloudDocRef = fsMod.doc(cloudDb, 'escalacoes', currentRoomId);
        emitStatus('syncing', 'Sincronizando...');

        unsubscribe = fsMod.onSnapshot(
            cloudDocRef,
            (snap) => {
                // Ignora ecos locais gerados pelo próprio dispositivo antes de confirmar no servidor
                if (snap.metadata && snap.metadata.hasPendingWrites) {
                    return;
                }

                if (snap.exists()) {
                    const remoteData = snap.data();
                    const localState = getLocalState();
                    const remoteTs = Number(remoteData?.updatedAt) || 0;
                    const localTs = Number(localState?.updatedAt) || 0;

                    // Protege edições offline mais recentes e evita re-renderizar eco da própria escrita (remoteTs === localTs)
                    if (localTs === 0 || remoteTs > localTs) {
                        onRemoteState(remoteData);
                    }
                    emitStatus('online', 'Online');
                } else {
                    const localState = getLocalState();
                    if ((Number(localState?.updatedAt) || 0) > 0) {
                        fsMod.setDoc(cloudDocRef, localState)
                            .then(() => emitStatus('online', 'Online'))
                            .catch(() => emitStatus('', 'Salvo local'));
                    } else {
                        emitStatus('online', 'Online');
                    }
                }
            },
            (err) => {
                lastError = formatFirebaseError(err);
                emitStatus('', 'Salvo local');
            }
        );
    }

    function init(roomId) {
        currentRoomId = sanitizeRoomId(roomId);
        if (!CUSTOM_FIREBASE_CONFIG || !CUSTOM_FIREBASE_CONFIG.apiKey) {
            emitStatus('online', 'Salvo local');
            return Promise.resolve(false);
        }

        if (cloudReady) return Promise.resolve(true);
        if (initPromise) return initPromise;

        emitStatus('syncing', 'Conectando...');
        initPromise = (async () => {
            try {
                const [appMod, authMod, firestoreMod] = await Promise.all([
                    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
                    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
                    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
                ]);

                const app = appMod.getApps().length
                    ? appMod.getApps()[0]
                    : appMod.initializeApp(CUSTOM_FIREBASE_CONFIG);

                const auth = authMod.getAuth(app);
                authModRef = authMod;
                authRef = auth;
                cloudDb = firestoreMod.getFirestore(app);
                fsMod = firestoreMod;

                if (!auth.currentUser) {
                    await authMod.signInAnonymously(auth);
                }

                cloudReady = true;
                subscribeToRoom(currentRoomId);
                if (typeof onReady === 'function') onReady();
                return true;
            } catch (err) {
                console.warn('[Escalação FC Firebase] init falhou:', err);
                lastError = formatFirebaseError(err);
                cloudReady = false;
                emitStatus('', 'Salvo local');
                return false;
            } finally {
                initPromise = null;
            }
        })();

        return initPromise;
    }

    async function ensureConnected() {
        if (cloudReady && cloudDb && fsMod) return true;
        return init(currentRoomId);
    }

    async function pushNow(state, roomId = currentRoomId) {
        clearTimeout(debounceTimer);
        const connected = await ensureConnected();
        if (!connected || !cloudDb || !fsMod) {
            emitStatus('', 'Salvo local');
            return { ok: false, message: lastError || 'Firebase offline no momento' };
        }
        const targetRoom = sanitizeRoomId(roomId);
        const targetRef = fsMod.doc(cloudDb, 'escalacoes', targetRoom);
        emitStatus('syncing', 'Salvando...');
        try {
            const payload = JSON.parse(JSON.stringify(state));
            await fsMod.setDoc(targetRef, payload);
            lastError = null;
            emitStatus('online', 'Online');
            return { ok: true };
        } catch (err) {
            console.warn('[Escalação FC Firebase] pushNow falhou:', err);
            lastError = formatFirebaseError(err);
            emitStatus('', 'Salvo local');
            return { ok: false, error: err, message: lastError };
        }
    }

    function schedulePush(state, delayMs = 500, roomId = currentRoomId) {
        clearTimeout(debounceTimer);
        emitStatus('syncing', 'Digitando...');
        debounceTimer = setTimeout(() => {
            pushNow(state, roomId);
        }, delayMs);
    }

    function switchRoom(newRoomId) {
        currentRoomId = sanitizeRoomId(newRoomId);
        clearTimeout(debounceTimer);
        if (cloudReady) {
            subscribeToRoom(currentRoomId);
        }
    }

    function getCurrentUser() {
        const u = authRef?.currentUser;
        if (!u || u.isAnonymous) return null;
        return {
            uid: u.uid,
            displayName: u.displayName || '',
            photoURL: u.photoURL || '',
            email: u.email || ''
        };
    }

    async function signInWithGoogle() {
        const connected = await ensureConnected();
        if (!connected || !authModRef || !authRef) {
            return { ok: false, message: 'Firebase offline no momento' };
        }
        try {
            const provider = new authModRef.GoogleAuthProvider();
            const res = await authModRef.signInWithPopup(authRef, provider);
            const u = res.user;
            return {
                ok: true,
                user: {
                    uid: u.uid,
                    displayName: u.displayName || '',
                    photoURL: u.photoURL || '',
                    email: u.email || ''
                }
            };
        } catch (err) {
            const code = err?.code || '';
            if (code === 'auth/operation-not-allowed') {
                return { ok: false, code, message: 'Ative o Login Google no Firebase Console para usar' };
            }
            if (code === 'auth/popup-closed-by-user') {
                return { ok: false, code, message: 'Login cancelado' };
            }
            return { ok: false, code, message: 'Não foi possível entrar com Google' };
        }
    }

    async function signOutGoogle() {
        if (!authModRef || !authRef) return;
        try {
            await authModRef.signOut(authRef);
            await authModRef.signInAnonymously(authRef);
        } catch {
            // Ignora
        }
    }

    function subscribeCloudProfile(handle, onRemoteProfile) {
        if (!cloudReady || !cloudDb || !fsMod) return;
        const cleanHandle = sanitizeHandle(handle);
        if (!cleanHandle) return;
        if (profileUnsubscribe) {
            profileUnsubscribe();
            profileUnsubscribe = null;
        }
        const profRef = fsMod.doc(cloudDb, 'perfis', cleanHandle);
        profileUnsubscribe = fsMod.onSnapshot(profRef, (snap) => {
            if (snap.metadata && snap.metadata.hasPendingWrites) return;
            if (snap.exists() && typeof onRemoteProfile === 'function') {
                onRemoteProfile(snap.data());
            }
        });
    }

    async function loginCloudProfile({ handle, pin = '', localProfile, onRemoteProfile }) {
        const cleanHandle = sanitizeHandle(handle);
        if (cleanHandle.length < 2) {
            return { ok: false, message: 'Apelido deve ter ao menos 2 letras/números' };
        }
        const connected = await ensureConnected();
        if (!connected || !cloudDb || !fsMod) {
            return { ok: false, message: 'Sem conexão com a nuvem no momento' };
        }
        try {
            const profRef = fsMod.doc(cloudDb, 'perfis', cleanHandle);
            const snap = await fsMod.getDoc(profRef);
            const cleanPin = String(pin || '').replace(/\D+/g, '').slice(0, 4);

            if (snap.exists()) {
                const remote = snap.data();
                const remotePin = String(remote.pin || '');
                if (remotePin && remotePin !== cleanPin) {
                    return { ok: false, message: 'PIN incorreto para este perfil' };
                }
                subscribeCloudProfile(cleanHandle, onRemoteProfile);
                return { ok: true, profile: { ...remote, handle: cleanHandle }, isNew: false };
            }

            const payload = {
                handle: cleanHandle,
                pin: cleanPin,
                coachName: localProfile?.coachName || cleanHandle,
                coachPhoto: localProfile?.coachPhoto || '',
                savedRooms: Array.isArray(localProfile?.savedRooms) ? localProfile.savedRooms : [],
                sharedWithMe: Array.isArray(localProfile?.sharedWithMe) ? localProfile.sharedWithMe : [],
                updatedAt: Date.now()
            };
            await fsMod.setDoc(profRef, payload);
            subscribeCloudProfile(cleanHandle, onRemoteProfile);
            return { ok: true, profile: payload, isNew: true };
        } catch (err) {
            console.warn('[Escalação FC Firebase] loginCloudProfile falhou:', err);
            if (err?.code === 'permission-denied') {
                return { ok: false, message: 'Permissão negada no Firestore para /perfis' };
            }
            return { ok: false, message: 'Erro ao acessar perfil na nuvem' };
        }
    }

    function saveCloudProfile(profile) {
        const cleanHandle = sanitizeHandle(profile?.handle || '');
        if (!cleanHandle || !cloudReady || !cloudDb || !fsMod) return;
        const profRef = fsMod.doc(cloudDb, 'perfis', cleanHandle);
        fsMod.setDoc(profRef, {
            handle: cleanHandle,
            pin: profile.pin || '',
            coachName: profile.coachName || cleanHandle,
            coachPhoto: profile.coachPhoto || '',
            savedRooms: Array.isArray(profile.savedRooms) ? profile.savedRooms : [],
            updatedAt: Date.now()
        }, { merge: true }).catch(() => {});
    }

    function logoutCloudProfile() {
        if (profileUnsubscribe) {
            profileUnsubscribe();
            profileUnsubscribe = null;
        }
    }

    async function shareTeamWithProfile({ targetHandle, roomId, teamName, fromHandle, fromName, readOnly }) {
        const cleanTarget = sanitizeHandle(targetHandle);
        if (cleanTarget.length < 2) {
            return { ok: false, message: 'Digite um @apelido válido' };
        }
        const connected = await ensureConnected();
        if (!connected || !cloudDb || !fsMod) {
            return { ok: false, message: 'Sem conexão com a nuvem no momento' };
        }
        try {
            const targetRef = fsMod.doc(cloudDb, 'perfis', cleanTarget);
            const snap = await fsMod.getDoc(targetRef);
            if (!snap.exists()) {
                return { ok: false, message: `Perfil @${cleanTarget} não encontrado` };
            }
            const data = snap.data();
            const currentShared = Array.isArray(data.sharedWithMe) ? data.sharedWithMe : [];
            const cleanRoom = sanitizeRoomId(roomId);
            const nextShared = [
                {
                    roomId: cleanRoom,
                    teamName: (teamName || cleanRoom).slice(0, 28),
                    fromHandle: sanitizeHandle(fromHandle || ''),
                    fromName: (fromName || 'Amigo').slice(0, 28),
                    readOnly: Boolean(readOnly),
                    sharedAt: Date.now()
                },
                ...currentShared.filter(s => s && s.roomId !== cleanRoom)
            ].slice(0, 30);

            await fsMod.setDoc(targetRef, {
                sharedWithMe: nextShared,
                updatedAt: Date.now()
            }, { merge: true });

            return { ok: true, targetHandle: cleanTarget };
        } catch {
            return { ok: false, message: 'Erro ao compartilhar com este perfil' };
        }
    }

    function removeSharedFromCloudProfile(handle, roomId) {
        const cleanHandle = sanitizeHandle(handle);
        if (!cleanHandle || !cloudReady || !cloudDb || !fsMod) return;
        const profRef = fsMod.doc(cloudDb, 'perfis', cleanHandle);
        fsMod.getDoc(profRef).then((snap) => {
            if (!snap.exists()) return;
            const list = Array.isArray(snap.data().sharedWithMe) ? snap.data().sharedWithMe : [];
            const cleanRoom = sanitizeRoomId(roomId);
            return fsMod.setDoc(profRef, {
                sharedWithMe: list.filter(s => s && s.roomId !== cleanRoom),
                updatedAt: Date.now()
            }, { merge: true });
        }).catch(() => {});
    }

    return {
        init,
        pushNow,
        schedulePush,
        switchRoom,
        getCurrentUser,
        signInWithGoogle,
        signOutGoogle,
        subscribeCloudProfile,
        loginCloudProfile,
        saveCloudProfile,
        logoutCloudProfile,
        shareTeamWithProfile,
        removeSharedFromCloudProfile,
        getLastError: () => lastError
    };
}
