import { calcPlayerAvg, getActiveModality, getActiveSlots, getPlayerSkills } from './state.js';

// =========================================================================
// SORTEIO EQUILIBRADO DE TIMES (TIME A vs TIME B) & MELHOR TIME
// =========================================================================

/**
 * Embaralhamento leve para desempatar ou variar jogadores de força parecida
 */
function sortWithJitter(list, jitterRange = 0.25) {
    return list
        .map(p => ({
            player: p,
            score: p.avg + (Math.random() - 0.5) * jitterRange
        }))
        .sort((a, b) => b.score - a.score)
        .map(item => item.player);
}

/**
 * Sorteia 2 times equilibrados com base na média de estrelas e posição (GOL vs Linha).
 * @param {Array<{name: string, number: number, isGk: boolean, prefRole?: string, avg: number}>} players
 * @param {{ shuffle?: boolean }} options
 */
export function drawBalancedTeams(players, { shuffle = true } = {}) {
    const valid = (players || []).filter(p => p && p.name);
    if (valid.length < 2) {
        return {
            teamA: valid,
            teamB: [],
            avgA: valid.length ? valid[0].avg : 0,
            avgB: 0,
            sumA: valid.length ? valid[0].avg : 0,
            sumB: 0,
            diff: valid.length ? valid[0].avg : 0
        };
    }

    const gks = valid.filter(p => p.isGk);
    const outfield = valid.filter(p => !p.isGk);

    const sortedGks = shuffle
        ? sortWithJitter(gks, 0.2)
        : [...gks].sort((a, b) => b.avg - a.avg);

    const sortedOutfield = shuffle
        ? sortWithJitter(outfield, 0.3)
        : [...outfield].sort((a, b) => b.avg - a.avg);

    const teamA = [];
    const teamB = [];
    let sumA = 0;
    let sumB = 0;

    // 1. Distribui goleiros alternadamente (começando aleatoriamente se shuffle=true)
    let gkTurnA = shuffle ? Math.random() < 0.5 : true;
    sortedGks.forEach((gk) => {
        if (gkTurnA) {
            teamA.push(gk);
            sumA += gk.avg;
        } else {
            teamB.push(gk);
            sumB += gk.avg;
        }
        gkTurnA = !gkTurnA;
    });

    // 2. Distribui jogadores de linha garantindo equilíbrio de força e de quantidade
    const targetA = Math.ceil(valid.length / 2);
    const targetB = Math.floor(valid.length / 2);

    sortedOutfield.forEach((p) => {
        const canA = teamA.length < targetA;
        const canB = teamB.length < targetB;

        let goA;
        if (canA && !canB) {
            goA = true;
        } else if (!canA && canB) {
            goA = false;
        } else {
            // Ambos podem receber: escolhe quem tem menor soma de força (ou menor média em caso de empate)
            if (Math.abs(sumA - sumB) < 0.05) {
                goA = teamA.length <= teamB.length;
            } else {
                goA = sumA < sumB;
            }
        }

        if (goA) {
            teamA.push(p);
            sumA += p.avg;
        } else {
            teamB.push(p);
            sumB += p.avg;
        }
    });

    const avgA = teamA.length ? sumA / teamA.length : 0;
    const avgB = teamB.length ? sumB / teamB.length : 0;

    return {
        teamA,
        teamB,
        avgA,
        avgB,
        sumA,
        sumB,
        diff: Math.abs(avgA - avgB)
    };
}

export function formatDrawForWhatsApp(result, teamName = 'Pelada') {
    if (!result || (!result.teamA.length && !result.teamB.length)) return '';

    const formatLine = (p) => {
        const badge = p.isGk ? ' [GOL]' : '';
        return `• ${p.name}${badge} (${p.avg.toFixed(1)}★)`;
    };

    return [
        `⚽ *SORTEIO — ${teamName}*`,
        '',
        `🟢 *TIME A* (Média: ${result.avgA.toFixed(1)}★)`,
        ...result.teamA.map(formatLine),
        '',
        `🔵 *TIME B* (Média: ${result.avgB.toFixed(1)}★)`,
        ...result.teamB.map(formatLine)
    ].join('\n');
}

function mapSlotToCategory(role) {
    if (role === 'GOL') return 'GOL';
    if (['ZAG', 'LE', 'LD', 'FIX', 'ALA'].includes(role)) return 'DEF';
    if (['ATA', 'PE', 'PD', 'PIV'].includes(role)) return 'ATA';
    return 'MEI';
}

/**
 * Escala automaticamente os melhores jogadores disponíveis para a modalidade e formação atuais.
 * Preserva todos os jogadores (não escolhidos vão para o banco de reservas).
 */
export function autoPickBestLineup(state) {
    const mod = getActiveModality(state);
    const slots = getActiveSlots(state);
    const activeCount = mod.count;

    // Reúne todos os jogadores únicos (titulares + reservas)
    const pool = [];
    (state.starters || []).forEach((p, idx) => {
        if (!p || !p.name) return;
        const origRole = idx === 0 ? 'GOL' : mapSlotToCategory(slots[idx]?.role || 'MEI');
        pool.push({
            id: `s-${idx}-${Date.now()}`,
            name: p.name,
            number: p.number || (idx + 1),
            isGk: Boolean(p.isGk || idx === 0),
            prefRole: origRole,
            isCaptain: Boolean(p.isCaptain),
            skillsOutfield: getPlayerSkills(p, false),
            skillsGk: getPlayerSkills(p, true)
        });
    });

    (state.reserves || []).forEach((r, idx) => {
        if (!r || !r.name) return;
        const prefRole = ['GOL', 'DEF', 'MEI', 'ATA'].includes(r.prefRole) ? r.prefRole : 'MEI';
        pool.push({
            id: r.id || `r-${idx}-${Date.now()}`,
            name: r.name,
            number: r.number || (12 + idx),
            isGk: prefRole === 'GOL',
            prefRole,
            isCaptain: false,
            skillsOutfield: getPlayerSkills(r, false),
            skillsGk: getPlayerSkills(r, true)
        });
    });

    if (pool.length === 0) return state;

    const chosen = new Set();
    const newStarters = Array(11).fill(null);

    // 1. Slot 0 (Goleiro): prioriza quem já é GOL, depois maior média de goleiro
    let bestGkIdx = -1;
    let bestGkScore = -1;
    pool.forEach((p, idx) => {
        const gkAvg = calcPlayerAvg(p, true);
        const score = gkAvg + (p.isGk || p.prefRole === 'GOL' ? 5 : 0);
        if (score > bestGkScore) {
            bestGkScore = score;
            bestGkIdx = idx;
        }
    });

    if (bestGkIdx >= 0) {
        const gk = pool[bestGkIdx];
        chosen.add(bestGkIdx);
        newStarters[0] = {
            name: gk.name,
            number: gk.number,
            isGk: true,
            isCaptain: gk.isCaptain,
            skillsOutfield: gk.skillsOutfield,
            skillsGk: gk.skillsGk
        };
    }

    // 2. Slots de linha (1 .. activeCount - 1)
    for (let sIdx = 1; sIdx < activeCount; sIdx++) {
        const slotCat = mapSlotToCategory(slots[sIdx]?.role || 'MEI');
        let bestIdx = -1;
        let bestScore = -1;

        pool.forEach((p, idx) => {
            if (chosen.has(idx)) return;
            const outAvg = calcPlayerAvg(p, false);
            const roleBonus = p.prefRole === slotCat ? 0.35 : (p.isGk ? -1.5 : 0);
            const score = outAvg + roleBonus;
            if (score > bestScore) {
                bestScore = score;
                bestIdx = idx;
            }
        });

        if (bestIdx >= 0) {
            const picked = pool[bestIdx];
            chosen.add(bestIdx);
            newStarters[sIdx] = {
                name: picked.name,
                number: picked.number,
                isGk: false,
                isCaptain: picked.isCaptain,
                skillsOutfield: picked.skillsOutfield,
                skillsGk: picked.skillsGk
            };
        }
    }

    // Garante no máximo 1 capitão nos titulares
    let hasCap = false;
    newStarters.forEach((p) => {
        if (!p) return;
        if (p.isCaptain) {
            if (hasCap) p.isCaptain = false;
            else hasCap = true;
        }
    });

    // 3. Todos os demais vão para reservas
    const newReserves = pool
        .filter((_, idx) => !chosen.has(idx))
        .map((p, i) => ({
            id: p.id || `res-${Date.now()}-${i}`,
            name: p.name,
            number: p.number,
            prefRole: p.prefRole || (p.isGk ? 'GOL' : 'MEI'),
            isGk: p.prefRole === 'GOL',
            isCaptain: false,
            skillsOutfield: p.skillsOutfield,
            skillsGk: p.skillsGk
        }));

    return {
        ...state,
        starters: newStarters,
        reserves: newReserves
    };
}

/**
 * Escala automaticamente um time mesclado (força intermediária),
 * promovendo jogadores vindos do banco de reservas e combinando com titulares.
 */
export function autoPickMixedLineup(state) {
    const mod = getActiveModality(state);
    const slots = getActiveSlots(state);
    const activeCount = mod.count;

    const pool = [];
    (state.starters || []).forEach((p, idx) => {
        if (!p || !p.name) return;
        const origRole = idx === 0 ? 'GOL' : mapSlotToCategory(slots[idx]?.role || 'MEI');
        pool.push({
            id: `s-${idx}-${Date.now()}`,
            name: p.name,
            number: p.number || (idx + 1),
            isGk: Boolean(p.isGk || idx === 0),
            prefRole: origRole,
            fromReserve: false,
            isCaptain: Boolean(p.isCaptain),
            skillsOutfield: getPlayerSkills(p, false),
            skillsGk: getPlayerSkills(p, true)
        });
    });

    (state.reserves || []).forEach((r, idx) => {
        if (!r || !r.name) return;
        const prefRole = ['GOL', 'DEF', 'MEI', 'ATA'].includes(r.prefRole) ? r.prefRole : 'MEI';
        pool.push({
            id: r.id || `r-${idx}-${Date.now()}`,
            name: r.name,
            number: r.number || (12 + idx),
            isGk: prefRole === 'GOL',
            prefRole,
            fromReserve: true,
            isCaptain: false,
            skillsOutfield: getPlayerSkills(r, false),
            skillsGk: getPlayerSkills(r, true)
        });
    });

    if (pool.length === 0) return state;

    const chosen = new Set();
    const newStarters = Array(11).fill(null);

    // 1. Goleiro (slot 0): alterna/promove goleiro reserva quando houver mais de um goleiro
    const gks = pool
        .map((p, idx) => ({ p, idx, avg: calcPlayerAvg(p, true) }))
        .filter(item => item.p.isGk || item.p.prefRole === 'GOL');

    let pickedGk = null;
    if (gks.length > 1) {
        const reserveGks = gks.filter(g => g.p.fromReserve);
        const gkPool = reserveGks.length > 0 ? reserveGks : gks;
        pickedGk = gkPool[Math.floor(Math.random() * gkPool.length)];
    } else if (gks.length === 1) {
        pickedGk = gks[0];
    } else {
        // Fallback se não houver goleiro cadastrado
        const sortedByGk = pool
            .map((p, idx) => ({ p, idx, avg: calcPlayerAvg(p, true) }))
            .sort((a, b) => b.avg - a.avg);
        pickedGk = sortedByGk[0];
    }

    if (pickedGk) {
        chosen.add(pickedGk.idx);
        newStarters[0] = {
            name: pickedGk.p.name,
            number: pickedGk.p.number,
            isGk: true,
            isCaptain: pickedGk.p.isCaptain,
            skillsOutfield: pickedGk.p.skillsOutfield,
            skillsGk: pickedGk.p.skillsGk
        };
    }

    // 2. Jogadores de linha: prioriza promover reservas de linha e mantém goleiros extras no banco
    const neededOutfield = Math.max(0, activeCount - 1);
    const available = pool
        .map((p, idx) => ({ p, idx, avg: calcPlayerAvg(p, false) }))
        .filter(item => !chosen.has(item.idx));

    const linePlayers = available.filter(item => !item.p.isGk && item.p.prefRole !== 'GOL');
    const extraGks = available.filter(item => item.p.isGk || item.p.prefRole === 'GOL');

    const reserveOutfield = linePlayers
        .filter(item => item.p.fromReserve)
        .sort(() => Math.random() - 0.5);

    const starterOutfield = linePlayers
        .filter(item => !item.p.fromReserve)
        .sort((a, b) => (b.avg + (Math.random() - 0.5) * 1.4) - (a.avg + (Math.random() - 0.5) * 1.4));

    // Mescla: pega parte dos reservas de linha + metade alternada de fortes/médios
    const selectedLine = [];
    const maxFromReserve = Math.min(reserveOutfield.length, Math.max(1, Math.ceil(neededOutfield / 2)));
    for (let i = 0; i < maxFromReserve && selectedLine.length < neededOutfield; i++) {
        selectedLine.push(reserveOutfield[i]);
    }

    // Completa alternando entre topo e meio/base dos restantes de linha
    const remaining = [
        ...reserveOutfield.slice(maxFromReserve),
        ...starterOutfield
    ].sort((a, b) => b.avg - a.avg);

    let left = 0;
    let right = remaining.length - 1;
    let pickTop = true;
    while (selectedLine.length < neededOutfield && left <= right) {
        if (pickTop) {
            selectedLine.push(remaining[left++]);
        } else {
            selectedLine.push(remaining[right--]);
        }
        pickTop = !pickTop;
    }

    // Só usa goleiros sobressalentes se realmente faltarem jogadores de linha
    for (let i = 0; i < extraGks.length && selectedLine.length < neededOutfield; i++) {
        selectedLine.push(extraGks[i]);
    }

    // Aloca nos slots combinando melhor posição (DEF, MEI, ATA)
    const remainingPicked = [...selectedLine];
    for (let sIdx = 1; sIdx < activeCount; sIdx++) {
        if (remainingPicked.length === 0) break;
        const slotCat = mapSlotToCategory(slots[sIdx]?.role || 'MEI');
        let matchIdx = remainingPicked.findIndex(item => item.p.prefRole === slotCat);
        if (matchIdx === -1) matchIdx = 0;

        const [picked] = remainingPicked.splice(matchIdx, 1);
        chosen.add(picked.idx);
        newStarters[sIdx] = {
            name: picked.p.name,
            number: picked.p.number,
            isGk: false,
            isCaptain: picked.p.isCaptain,
            skillsOutfield: picked.p.skillsOutfield,
            skillsGk: picked.p.skillsGk
        };
    }

    let hasCap = false;
    newStarters.forEach((p) => {
        if (!p) return;
        if (p.isCaptain) {
            if (hasCap) p.isCaptain = false;
            else hasCap = true;
        }
    });

    const newReserves = pool
        .filter((_, idx) => !chosen.has(idx))
        .map((p, i) => ({
            id: p.id || `res-${Date.now()}-${i}`,
            name: p.name,
            number: p.number,
            prefRole: p.prefRole || (p.isGk ? 'GOL' : 'MEI'),
            isGk: p.prefRole === 'GOL',
            isCaptain: false,
            skillsOutfield: p.skillsOutfield,
            skillsGk: p.skillsGk
        }));

    return {
        ...state,
        starters: newStarters,
        reserves: newReserves
    };
}
