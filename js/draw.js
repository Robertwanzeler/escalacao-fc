import { mapSlotRoleToPosition } from './config.js';
import {
    calcPlayerAvg,
    getActiveModality,
    getActiveSlots,
    getPlayerSkills,
    isNaturalGoalkeeper,
    normalizePositions
} from './state.js';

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

function mapPositionToPrefRole(pos) {
    if (pos === 'GOL') return 'GOL';
    if (pos === 'ZAG' || pos === 'LAT') return 'DEF';
    if (pos === 'ATA') return 'ATA';
    return 'MEI';
}

function collectSquadPool(state, slots) {
    const pool = [];
    (state.starters || []).forEach((p, idx) => {
        if (!p || !p.name) return;
        const slotRole = slots[idx]?.role || 'MEI';
        const naturalGk = idx === 0 ? true : isNaturalGoalkeeper(p);
        const positions = normalizePositions(p.positions, naturalGk, slotRole);
        const skillsOutfield = getPlayerSkills(p, false);
        const skillsGk = getPlayerSkills(p, true);
        pool.push({
            poolIdx: pool.length,
            id: `s-${idx}-${Date.now()}`,
            name: p.name,
            number: p.number || (idx + 1),
            naturalGk,
            positions,
            fromReserve: false,
            isCaptain: Boolean(p.isCaptain),
            skillsOutfield,
            skillsGk,
            outAvg: calcPlayerAvg({ name: p.name, skillsOutfield }, false),
            gkAvg: calcPlayerAvg({ name: p.name, skillsGk }, true)
        });
    });

    (state.reserves || []).forEach((r, idx) => {
        if (!r || !r.name) return;
        const prefRole = ['GOL', 'DEF', 'MEI', 'ATA'].includes(r.prefRole) ? r.prefRole : 'MEI';
        const naturalGk = isNaturalGoalkeeper(r);
        const positions = normalizePositions(r.positions, naturalGk, prefRole);
        const skillsOutfield = getPlayerSkills(r, false);
        const skillsGk = getPlayerSkills(r, true);
        pool.push({
            poolIdx: pool.length,
            id: r.id || `r-${idx}-${Date.now()}`,
            name: r.name,
            number: r.number || (12 + idx),
            naturalGk,
            positions,
            fromReserve: true,
            isCaptain: false,
            skillsOutfield,
            skillsGk,
            outAvg: calcPlayerAvg({ name: r.name, skillsOutfield }, false),
            gkAvg: calcPlayerAvg({ name: r.name, skillsGk }, true)
        });
    });

    return pool;
}

function pickLineupByStrategy(state, mode = 'best') {
    const mod = getActiveModality(state);
    const slots = getActiveSlots(state);
    const activeCount = mod.count;
    const pool = collectSquadPool(state, slots);
    if (pool.length === 0) return state;

    const chosen = new Set();
    const newStarters = Array(11).fill(null);

    // 1. Slot 0 (GOL): escolhe exatamente 1 goleiro; outros goleiros ficam fora da linha
    const gks = pool.filter(p => p.naturalGk);
    let pickedGk = null;
    if (gks.length > 0) {
        if (mode === 'mixed' && gks.length > 1) {
            const reserveGks = gks.filter(g => g.fromReserve);
            const gkPool = reserveGks.length > 0 ? reserveGks : gks;
            pickedGk = gkPool[Math.floor(Math.random() * gkPool.length)];
        } else {
            pickedGk = [...gks].sort((a, b) => b.gkAvg - a.gkAvg)[0];
        }
    } else {
        pickedGk = [...pool].sort((a, b) => b.gkAvg - a.gkAvg)[0];
    }

    if (pickedGk) {
        chosen.add(pickedGk.poolIdx);
        newStarters[0] = {
            name: pickedGk.name,
            number: pickedGk.number,
            isGk: true,
            isCaptain: pickedGk.isCaptain,
            positions: ['GOL'],
            skillsOutfield: pickedGk.skillsOutfield,
            skillsGk: pickedGk.skillsGk
        };
    }

    // 2. Slots de linha (1 .. activeCount - 1): apenas jogadores de linha (nunca outro goleiro)
    const linePool = pool.filter(p => !chosen.has(p.poolIdx) && !p.naturalGk);
    const specificityOrder = { VOL: 1, LAT: 2, ZAG: 3, ATA: 4, MEI: 5 };
    const slotOrder = Array.from({ length: Math.max(0, activeCount - 1) }, (_, i) => i + 1)
        .sort((a, b) => {
            const pa = mapSlotRoleToPosition(slots[a]?.role);
            const pb = mapSlotRoleToPosition(slots[b]?.role);
            return (specificityOrder[pa] || 9) - (specificityOrder[pb] || 9);
        });

    slotOrder.forEach((sIdx) => {
        const availableLine = linePool.filter(p => !chosen.has(p.poolIdx));
        if (availableLine.length === 0) return;

        const targetPos = mapSlotRoleToPosition(slots[sIdx]?.role || 'MEI');
        const matching = availableLine.filter(p => p.positions.includes(targetPos));
        const candidates = matching.length > 0 ? matching : availableLine;

        let picked;
        if (mode === 'best') {
            picked = [...candidates].sort((a, b) => {
                if (b.outAvg !== a.outAvg) return b.outAvg - a.outAvg;
                return a.positions.length - b.positions.length;
            })[0];
        } else {
            // Modo mesclado: dá prioridade a reservas da posição e mistura notas fortes/médias
            picked = [...candidates].sort((a, b) => {
                const scoreA = a.outAvg + (a.fromReserve ? 0.65 : 0) + (Math.random() - 0.5) * 1.4;
                const scoreB = b.outAvg + (b.fromReserve ? 0.65 : 0) + (Math.random() - 0.5) * 1.4;
                return scoreB - scoreA;
            })[0];
        }

        if (picked) {
            chosen.add(picked.poolIdx);
            newStarters[sIdx] = {
                name: picked.name,
                number: picked.number,
                isGk: false,
                isCaptain: picked.isCaptain,
                positions: picked.positions,
                skillsOutfield: picked.skillsOutfield,
                skillsGk: picked.skillsGk
            };
        }
    });

    // Garante no máximo 1 capitão nos titulares
    let hasCap = false;
    newStarters.forEach((p) => {
        if (!p) return;
        if (p.isCaptain) {
            if (hasCap) p.isCaptain = false;
            else hasCap = true;
        }
    });

    // 3. Não escolhidos (incluindo goleiros extras) vão para o banco de reservas
    const newReserves = pool
        .filter(p => !chosen.has(p.poolIdx))
        .map((p, i) => ({
            id: p.id || `res-${Date.now()}-${i}`,
            name: p.name,
            number: p.number,
            prefRole: p.naturalGk ? 'GOL' : mapPositionToPrefRole(p.positions[0]),
            isGk: p.naturalGk,
            isCaptain: false,
            positions: p.positions,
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
 * Escala automaticamente os melhores jogadores disponíveis para a modalidade e formação atuais.
 */
export function autoPickBestLineup(state) {
    return pickLineupByStrategy(state, 'best');
}

/**
 * Escala automaticamente um time mesclado (força intermediária),
 * promovendo jogadores vindos do banco de reservas e respeitando posições.
 */
export function autoPickMixedLineup(state) {
    return pickLineupByStrategy(state, 'mixed');
}
