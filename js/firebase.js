import { CUSTOM_FIREBASE_CONFIG } from './config.js';
import { sanitizeRoomId } from './state.js';

// =========================================================================
// SINCRONIZAÇÃO NA NUVEM (FIREBASE FIRESTORE POR SALA + DEBOUNCE)
// =========================================================================

export function createCloudSync({ getLocalState, onRemoteState, onStatus }) {
    let cloudDb = null;
    let fsMod = null;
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

    return {
        init,
        pushNow,
        schedulePush,
        switchRoom
    };
}
