import { JERSEY_THEMES } from './config.js';
import { calcPlayerAvg, calcTeamAvg, getActiveModality, getActiveSlots } from './state.js';

// =========================================================================
// EXPORTAÇÃO DA ESCALAÇÃO COMO IMAGEM PNG (100% OFFLINE VIA CANVAS)
// =========================================================================

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

export async function exportLineupPng(state) {
    const W = 1080;
    const H = 1440;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const mod = getActiveModality(state);
    const slots = getActiveSlots(state);
    const theme = JERSEY_THEMES[state.jerseyTheme] || JERSEY_THEMES.emerald;
    const teamAvg = calcTeamAvg(state).toFixed(1);

    // 1. Fundo geral
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, W, H);

    // 2. Cabeçalho
    const headerGrad = ctx.createLinearGradient(0, 0, 0, 170);
    headerGrad.addColorStop(0, '#111827');
    headerGrad.addColorStop(1, '#0d1422');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, W, 170);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.teamName || 'Escalação FC', 56, 68);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`${mod.label}  •  Formação ${state.formation}  •  Uniforme ${theme.label}`, 56, 122);

    // Badge de Força
    roundRect(ctx, W - 245, 42, 189, 86, 22);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`★ ${teamAvg}`, W - 150, 74);

    ctx.fillStyle = '#fcd34d';
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('FORÇA DO TIME', W - 150, 108);

    // 3. Gramado
    const pitchX = 48;
    const pitchY = 196;
    const pitchW = W - 96;
    const pitchH = 1160;

    ctx.save();
    roundRect(ctx, pitchX, pitchY, pitchW, pitchH, 34);
    ctx.clip();

    // Faixas alternadas de grama
    const stripeCount = 10;
    const stripeH = pitchH / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#166534' : '#14532d';
        ctx.fillRect(pitchX, pitchY + i * stripeH, pitchW, stripeH + 1);
    }

    // Marcações do campo
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 3;
    const pad = 26;
    ctx.strokeRect(pitchX + pad, pitchY + pad, pitchW - pad * 2, pitchH - pad * 2);

    // Linha de meio-campo
    ctx.beginPath();
    ctx.moveTo(pitchX + pad, pitchY + pitchH / 2);
    ctx.lineTo(pitchX + pitchW - pad, pitchY + pitchH / 2);
    ctx.stroke();

    // Círculo central
    ctx.beginPath();
    ctx.arc(pitchX + pitchW / 2, pitchY + pitchH / 2, 105, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pitchX + pitchW / 2, pitchY + pitchH / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fill();

    // Áreas superior e inferior
    const boxW = pitchW * 0.56;
    const boxH = pitchH * 0.15;
    const goalW = pitchW * 0.28;
    const goalH = pitchH * 0.06;

    ctx.strokeRect(pitchX + (pitchW - boxW) / 2, pitchY + pad, boxW, boxH);
    ctx.strokeRect(pitchX + (pitchW - goalW) / 2, pitchY + pad, goalW, goalH);

    ctx.strokeRect(pitchX + (pitchW - boxW) / 2, pitchY + pitchH - pad - boxH, boxW, boxH);
    ctx.strokeRect(pitchX + (pitchW - goalW) / 2, pitchY + pitchH - pad - goalH, goalW, goalH);

    ctx.restore();

    // Borda externa do campo
    roundRect(ctx, pitchX, pitchY, pitchW, pitchH, 34);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 4. Jogadores no campo
    slots.forEach((slot, idx) => {
        const player = state.starters[idx];
        const isGk = idx === 0;
        const cx = pitchX + (slot.x / 100) * pitchW;
        const cy = pitchY + (slot.y / 100) * pitchH;
        const radius = 44;

        // Sombra do disco
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.48)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        if (player && player.name) {
            const discGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
            if (isGk) {
                discGrad.addColorStop(0, '#f59e0b');
                discGrad.addColorStop(1, '#b45309');
            } else {
                discGrad.addColorStop(0, theme.start);
                discGrad.addColorStop(1, theme.end);
            }
            ctx.fillStyle = discGrad;
        } else {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        }
        ctx.fill();
        ctx.restore();

        // Borda do disco
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.lineWidth = 5;
        ctx.strokeStyle = player && player.name
            ? (isGk ? '#fef3c7' : theme.border)
            : 'rgba(255, 255, 255, 0.55)';
        ctx.stroke();

        // Número
        ctx.fillStyle = player && player.name ? (isGk ? '#ffffff' : theme.text) : '#cbd5e1';
        ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(player && player.name ? String(player.number || (idx + 1)) : '+', cx, cy + 2);

        if (player && player.name) {
            // Braçadeira de capitão (C)
            if (player.isCaptain) {
                ctx.beginPath();
                ctx.arc(cx - radius + 4, cy - radius + 6, 16, 0, Math.PI * 2);
                ctx.fillStyle = '#fbbf24';
                ctx.fill();
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#090d16';
                ctx.stroke();
                ctx.fillStyle = '#090d16';
                ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                ctx.fillText('C', cx - radius + 4, cy - radius + 7);
            }

            // Pílula de estrelas
            const avg = calcPlayerAvg(player, isGk).toFixed(1);
            roundRect(ctx, cx + 10, cy + radius - 18, 66, 28, 14);
            ctx.fillStyle = '#0f172a';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
            ctx.stroke();
            ctx.fillStyle = '#fbbf24';
            ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillText(`★${avg}`, cx + 43, cy + radius - 3);
        }

        // Tag com nome + posição
        const tagW = 166;
        const tagH = 48;
        const tagX = cx - tagW / 2;
        const tagY = cy + radius + 12;

        roundRect(ctx, tagX, tagY, tagW, tagH, 12);
        ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const displayName = player && player.name ? player.name : 'Vazio';
        ctx.fillText(displayName.slice(0, 14), cx, tagY + 17);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(slot.role, cx, tagY + 37);
    });

    // 5. Rodapé
    ctx.fillStyle = '#64748b';
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Escalação FC • Montado no celular', W / 2, H - 40);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Falha ao gerar PNG');

    const slug = (state.teamName || 'escalacao')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'escalacao';
    const fileName = `${slug}-${state.formation}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });

    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({
                files: [file],
                title: `${state.teamName} (${state.formation})`
            });
            return { shared: true, fileName };
        } catch (err) {
            if (err && err.name === 'AbortError') return { cancelled: true };
        }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { downloaded: true, fileName };
}
