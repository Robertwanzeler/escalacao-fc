// =========================================================================
// MODO JOGO: CRONÔMETRO E APITO SONORO (WEB AUDIO API — 100% OFFLINE)
// =========================================================================

export function formatTimer(totalSeconds) {
    const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function playWhistleSound() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        const carrier = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const masterGain = ctx.createGain();

        carrier.type = 'sine';
        carrier.frequency.setValueAtTime(2850, now);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(36, now);
        lfoGain.gain.setValueAtTime(160, now);

        lfo.connect(lfoGain);
        lfoGain.connect(carrier.frequency);

        masterGain.gain.setValueAtTime(0.001, now);
        masterGain.gain.exponentialRampToValueAtTime(0.24, now + 0.04);
        masterGain.gain.setValueAtTime(0.24, now + 0.35);
        masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        carrier.connect(masterGain);
        masterGain.connect(ctx.destination);

        carrier.start(now);
        lfo.start(now);
        carrier.stop(now + 0.58);
        lfo.stop(now + 0.58);

        setTimeout(() => {
            if (ctx.state !== 'closed') ctx.close().catch(() => {});
        }, 700);
    } catch {
        // Ignora se o navegador bloquear áudio automático
    }
}
