// =========================================================================
// SORTEIO EQUILIBRADO DE TIMES (TIME A vs TIME B)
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
