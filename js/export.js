import { JERSEY_THEMES, TEAM_CRESTS } from './config.js';
import { calcPlayerAvg, calcTeamAvg, getActiveModality, getActiveSlots, getSlotPosition, resolvePitchSurface } from './state.js';

// =========================================================================
// EXPORTAÇÃO DA ESCALAÇÃO COMO IMAGEM PNG PRO (1080x1440 — 100% OFFLINE)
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

function traceJerseyPath(ctx, cx, cy, scale = 1.65) {
    const p = (dx, dy) => [cx + (dx - 32) * scale, cy + (dy - 33) * scale];
    ctx.beginPath();
    ctx.moveTo(...p(21, 10));
    ctx.lineTo(...p(26, 14));
    ctx.quadraticCurveTo(...p(32, 18), ...p(38, 14));
    ctx.lineTo(...p(43, 10));
    ctx.lineTo(...p(56, 18));
    ctx.lineTo(...p(51, 31));
    ctx.lineTo(...p(45, 28));
    ctx.lineTo(...p(45, 55));
    ctx.lineTo(...p(19, 55));
    ctx.lineTo(...p(19, 28));
    ctx.lineTo(...p(13, 31));
    ctx.lineTo(...p(8, 18));
    ctx.closePath();
}

function drawCanvasJersey(ctx, cx, cy, { theme, isGk = false, isEmpty = false, number = '' }) {
    const scale = 1.72;

    if (isEmpty) {
        ctx.save();
        ctx.setLineDash([7, 5]);
        traceJerseyPath(ctx, cx, cy, scale);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', cx, cy + 4);
        return;
    }

    const active = isGk
        ? { start: '#f59e0b', end: '#b45309', border: '#fef3c7', text: '#ffffff', collar: '#111827', pattern: 'solid', stripeColor: '#d97706' }
        : (theme || JERSEY_THEMES.emerald);

    // Sombra da camisa
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 7;
    traceJerseyPath(ctx, cx, cy, scale);
    const grad = ctx.createLinearGradient(cx - 40, cy - 40, cx + 40, cy + 40);
    grad.addColorStop(0, active.start);
    grad.addColorStop(1, active.end);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Estampa com clip
    ctx.save();
    traceJerseyPath(ctx, cx, cy, scale);
    ctx.clip();

    const left = cx - 32 * scale;
    const top = cy - 33 * scale;
    if (active.pattern === 'hoops') {
        ctx.fillStyle = active.stripeColor;
        [21, 35, 49].forEach(y => {
            ctx.fillRect(left + 6 * scale, top + y * scale, 52 * scale, 7 * scale);
        });
    } else if (active.pattern === 'stripes') {
        ctx.fillStyle = active.stripeColor;
        [19, 29, 39].forEach(x => {
            ctx.fillRect(left + x * scale, top + 8 * scale, 6 * scale, 50 * scale);
        });
    } else if (active.pattern === 'sash') {
        ctx.fillStyle = active.stripeColor;
        ctx.beginPath();
        ctx.moveTo(left + 10 * scale, top + 14 * scale);
        ctx.lineTo(left + 22 * scale, top + 10 * scale);
        ctx.lineTo(left + 50 * scale, top + 55 * scale);
        ctx.lineTo(left + 38 * scale, top + 55 * scale);
        ctx.closePath();
        ctx.fill();
    }

    // Brilho sutil lateral
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(left, top, 32 * scale, 60 * scale);
    ctx.restore();

    // Contorno e gola
    ctx.save();
    traceJerseyPath(ctx, cx, cy, scale);
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = active.border;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(left + 21 * scale, top + 10 * scale);
    ctx.lineTo(left + 26 * scale, top + 14 * scale);
    ctx.quadraticCurveTo(left + 32 * scale, top + 19 * scale, left + 38 * scale, top + 14 * scale);
    ctx.lineTo(left + 43 * scale, top + 10 * scale);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = active.collar;
    ctx.stroke();
    ctx.restore();

    // Número
    if (number !== '') {
        const darkText = active.text === '#0f172a' || active.text === '#082f49';
        ctx.save();
        ctx.font = '900 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = darkText ? 'rgba(255,255,255,0.65)' : 'rgba(9,13,22,0.78)';
        ctx.strokeText(String(number), cx, cy + 8);
        ctx.fillStyle = active.text;
        ctx.fillText(String(number), cx, cy + 8);
        ctx.restore();
    }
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
    const crest = TEAM_CRESTS[state.teamCrest] || TEAM_CRESTS.shield;
    const teamAvg = calcTeamAvg(state).toFixed(1);
    const surface = resolvePitchSurface(state);
    const isFutsal = surface === 'futsal-blue' || surface === 'futsal-wood';
    const isWood = surface === 'futsal-wood';

    // 1. Fundo geral + brilho radial esportivo no topo
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.3, 40, 20, W * 0.3, 40, 560);
    glow.addColorStop(0, isWood ? 'rgba(234, 88, 12, 0.24)' : (isFutsal ? 'rgba(37, 99, 235, 0.22)' : 'rgba(16, 185, 129, 0.2)'));
    glow.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 240);

    // 2. Cabeçalho Pro
    // Escudo com símbolo selecionado
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(82, 42);
    ctx.lineTo(116, 54);
    ctx.lineTo(116, 86);
    ctx.quadraticCurveTo(116, 112, 82, 124);
    ctx.quadraticCurveTo(48, 112, 48, 86);
    ctx.lineTo(48, 54);
    ctx.closePath();
    const shieldGrad = ctx.createLinearGradient(48, 42, 116, 124);
    shieldGrad.addColorStop(0, theme.start);
    shieldGrad.addColorStop(1, theme.end);
    ctx.fillStyle = shieldGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(crest.symbol, 82, 84);
    ctx.restore();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText((state.teamName || 'Escalação FC').slice(0, 22), 138, 66);

    // Pílulas de informação (Modalidade, Formação, Uniforme)
    const pills = [mod.label, state.formation, theme.label];
    let pillX = 138;
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    pills.forEach((label) => {
        const tw = ctx.measureText(label).width;
        const pw = tw + 28;
        roundRect(ctx, pillX, 98, pw, 34, 10);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.fillText(label, pillX + pw / 2, 116);
        pillX += pw + 10;
    });

    // Card de Força
    roundRect(ctx, W - 242, 42, 192, 92, 22);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`★ ${teamAvg}`, W - 146, 76);

    ctx.fillStyle = '#fcd34d';
    ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('FORÇA DO TIME', W - 146, 112);

    // 3. Piso (Quadra Azul no Futsal ou Gramado no Campo 11 / Fut7)
    const pitchX = 48;
    const pitchY = 176;
    const pitchW = W - 96;
    const pitchH = 1170;

    if (isFutsal) {
        roundRect(ctx, pitchX - 12, pitchY - 12, pitchW + 24, pitchH + 24, 38);
        ctx.fillStyle = isWood ? '#451a03' : '#0f2547';
        ctx.fill();
    }

    ctx.save();
    roundRect(ctx, pitchX, pitchY, pitchW, pitchH, 32);
    ctx.clip();

    if (isWood) {
        const plankCount = 12;
        const plankW = pitchW / plankCount;
        for (let i = 0; i < plankCount; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#c26a27' : '#b45f20';
            ctx.fillRect(pitchX + i * plankW, pitchY, plankW + 1, pitchH);
        }
    } else if (isFutsal) {
        const courtGrad = ctx.createLinearGradient(0, pitchY, 0, pitchY + pitchH);
        courtGrad.addColorStop(0, '#1d4ed8');
        courtGrad.addColorStop(0.5, '#1e40af');
        courtGrad.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = courtGrad;
        ctx.fillRect(pitchX, pitchY, pitchW, pitchH);
    } else {
        const stripeCount = surface === 'society' ? 8 : 10;
        const stripeH = pitchH / stripeCount;
        const c1 = surface === 'society' ? '#15803d' : '#166534';
        const c2 = surface === 'society' ? '#166534' : '#14532d';
        for (let i = 0; i < stripeCount; i++) {
            ctx.fillStyle = i % 2 === 0 ? c1 : c2;
            ctx.fillRect(pitchX, pitchY + i * stripeH, pitchW, stripeH + 1);
        }
    }

    // Vinheta suave nas bordas
    const vig = ctx.createRadialGradient(W / 2, pitchY + pitchH / 2, pitchW * 0.25, W / 2, pitchY + pitchH / 2, pitchH * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(pitchX, pitchY, pitchW, pitchH);

    // Linhas do campo / quadra
    ctx.strokeStyle = isFutsal ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 3.5;
    const pad = 28;
    ctx.strokeRect(pitchX + pad, pitchY + pad, pitchW - pad * 2, pitchH - pad * 2);

    // Meio-campo
    ctx.beginPath();
    ctx.moveTo(pitchX + pad, pitchY + pitchH / 2);
    ctx.lineTo(pitchX + pitchW - pad, pitchY + pitchH / 2);
    ctx.stroke();

    // Círculo central
    ctx.beginPath();
    ctx.arc(pitchX + pitchW / 2, pitchY + pitchH / 2, 108, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pitchX + pitchW / 2, pitchY + pitchH / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();

    if (isFutsal) {
        // Áreas semicirculares em D
        const areaR = pitchW * 0.25;
        ctx.beginPath();
        ctx.arc(pitchX + pitchW / 2, pitchY + pad, areaR, 0, Math.PI, false);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pitchX + pitchW / 2, pitchY + pitchH - pad, areaR, Math.PI, Math.PI * 2, false);
        ctx.stroke();
    } else {
        const boxW = pitchW * 0.56;
        const boxH = pitchH * 0.15;
        const goalW = pitchW * 0.28;
        const goalH = pitchH * 0.06;

        ctx.strokeRect(pitchX + (pitchW - boxW) / 2, pitchY + pad, boxW, boxH);
        ctx.strokeRect(pitchX + (pitchW - goalW) / 2, pitchY + pad, goalW, goalH);

        ctx.strokeRect(pitchX + (pitchW - boxW) / 2, pitchY + pitchH - pad - boxH, boxW, boxH);
        ctx.strokeRect(pitchX + (pitchW - goalW) / 2, pitchY + pitchH - pad - goalH, goalW, goalH);

        // Marcas de pênalti
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.arc(pitchX + pitchW / 2, pitchY + pad + boxH * 0.72, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pitchX + pitchW / 2, pitchY + pitchH - pad - boxH * 0.72, 5, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();

    roundRect(ctx, pitchX, pitchY, pitchW, pitchH, 32);
    ctx.strokeStyle = isFutsal ? 'rgba(147, 197, 253, 0.4)' : 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 3.5 Setas táticas desenhadas na prancheta
    (state.tacticArrows || []).forEach((arrow) => {
        const x1 = pitchX + (arrow.x1 / 100) * pitchW;
        const y1 = pitchY + (arrow.y1 / 100) * pitchH;
        const x2 = pitchX + (arrow.x2 / 100) * pitchW;
        const y2 = pitchY + (arrow.y2 / 100) * pitchH;
        const angle = Math.atan2(y2 - y1, x2 - x1);

        ctx.save();
        ctx.strokeStyle = arrow.color || '#fbbf24';
        ctx.lineWidth = 6;
        ctx.setLineDash([14, 10]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Ponta da seta
        ctx.setLineDash([]);
        ctx.fillStyle = arrow.color || '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 20 * Math.cos(angle - Math.PI / 6), y2 - 20 * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - 20 * Math.cos(angle + Math.PI / 6), y2 - 20 * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    });

    // 4. Jogadores no campo
    let captainName = '';
    slots.forEach((slot, idx) => {
        const pos = getSlotPosition(state, idx);
        const player = state.starters[idx];
        const isGk = idx === 0;
        const hasPlayer = Boolean(player && player.name);
        if (hasPlayer && player.isCaptain) captainName = player.name;

        const cx = pitchX + (pos.x / 100) * pitchW;
        const cy = pitchY + (pos.y / 100) * pitchH;

        drawCanvasJersey(ctx, cx, cy, {
            theme,
            isGk,
            isEmpty: !hasPlayer,
            number: hasPlayer ? (player.number || (idx + 1)) : ''
        });

        if (hasPlayer) {
            if (player.isCaptain) {
                ctx.beginPath();
                ctx.arc(cx - 38, cy - 28, 16, 0, Math.PI * 2);
                ctx.fillStyle = '#fbbf24';
                ctx.fill();
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#090d16';
                ctx.stroke();
                ctx.fillStyle = '#090d16';
                ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('C', cx - 38, cy - 27);
            }

            const avg = calcPlayerAvg(player, isGk).toFixed(1);
            roundRect(ctx, cx + 10, cy + 26, 66, 28, 14);
            ctx.fillStyle = '#0f172a';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
            ctx.stroke();
            ctx.fillStyle = '#fbbf24';
            ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`★${avg}`, cx + 43, cy + 41);
        }

        // Placa de nome + posição
        const tagW = 172;
        const tagH = 50;
        const tagX = cx - tagW / 2;
        const tagY = cy + 52;

        roundRect(ctx, tagX, tagY, tagW, tagH, 12);
        ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const displayName = hasPlayer ? player.name : 'Vazio';
        ctx.fillText(displayName.slice(0, 14), cx, tagY + 18);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(slot.role, cx, tagY + 38);
    });

    // 5. Rodapé Pro
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(captainName ? `Capitão: ${captainName}` : `${mod.count} Titulares`, 54, H - 44);

    ctx.fillStyle = '#34d399';
    ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('ESCALAÇÃO FC', W - 54, H - 44);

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
