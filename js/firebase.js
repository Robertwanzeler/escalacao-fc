import { CUSTOM_FIREBASE_CONFIG } from './config.js';
import { sanitizeRoomId } from './state.js';

// =========================================================================
// SINCRONIZAÇÃO NA NUVEM (FIREBASE FIRESTORE POR SALA + DEBOUNCE)
// =========================================================================

export function createCloudSync({ getLocalState, onRemoteState, onStatus }) {
    let cloudDb = null;
    let fsMod = null;
    let authModRef = null;
    let authRef = null;
    let cloudDocRef = null;
    let unsubscribe = null;
    let cloudReady = false;
    let debounceTimer = null;
    let currentRoomId = 'time_principal';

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

                    // Protege edições offline mais recentes, mas sempre aplica dados da nuvem quando localTs === 0 (template padrão)
                    if (localTs === 0 || remoteTs >= localTs) {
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
            () => {
                emitStatus('', 'Salvo local');
            }
        );
    }

    async function init(roomId) {
        currentRoomId = sanitizeRoomId(roomId);
        if (!CUSTOM_FIREBASE_CONFIG || !CUSTOM_FIREBASE_CONFIG.apiKey) {
            emitStatus('online', 'Salvo local');
            return;
        }

        emitStatus('syncing', 'Conectando...');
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
        } catch {
            cloudReady = false;
            emitStatus('', 'Salvo local');
        }
    }

    function pushNow(state) {
        clearTimeout(debounceTimer);
        if (!cloudReady || !cloudDocRef || !fsMod) return;
        emitStatus('syncing', 'Salvando...');
        fsMod.setDoc(cloudDocRef, state)
            .then(() => emitStatus('online', 'Online'))
            .catch(() => emitStatus('', 'Salvo local'));
    }

    function schedulePush(state, delayMs = 500) {
        clearTimeout(debounceTimer);
        if (!cloudReady || !cloudDocRef || !fsMod) return;
        emitStatus('syncing', 'Digitando...');
        debounceTimer = setTimeout(() => {
            pushNow(state);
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
        if (!authModRef || !authRef) {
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

    return {
        init,
        pushNow,
        schedulePush,
        switchRoom,
        getCurrentUser,
        signInWithGoogle,
        signOutGoogle
    };
}
