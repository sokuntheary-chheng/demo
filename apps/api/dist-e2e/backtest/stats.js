export function topWeights(cells, fraction) {
    const weights = new Array(cells.length).fill(0);
    let room = fraction * cells.length;
    const order = cells.map((_, i) => i).sort((a, b) => cells[b].score - cells[a].score);
    let g = 0;
    while (g < order.length && room > 1e-9) {
        let h = g;
        while (h < order.length && cells[order[h]].score === cells[order[g]].score)
            h++;
        const size = h - g;
        const w = Math.min(1, room / size);
        for (let k = g; k < h; k++)
            weights[order[k]] = w;
        room -= w * size;
        g = h;
    }
    return weights;
}
export function topShare(cells, fraction) {
    const w = topWeights(cells, fraction);
    const cafes = cells.reduce((a, c) => a + c.cafes, 0);
    const cafesInTop = cells.reduce((a, c, i) => a + c.cafes * w[i], 0);
    return { cells: cells.length, cafes, cafesInTop, share: cafes ? cafesInTop / cafes : 0 };
}
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export function randomBaseline(cells, fraction, runs, seed, observed) {
    const total = cells.reduce((a, c) => a + c.cafes, 0);
    const n = cells.length;
    const k = Math.round(fraction * n);
    const rand = mulberry32(seed);
    const idx = cells.map((_, i) => i);
    const shares = [];
    for (let r = 0; r < runs; r++) {
        let hit = 0;
        for (let i = 0; i < k; i++) {
            const j = i + Math.floor(rand() * (n - i));
            [idx[i], idx[j]] = [idx[j], idx[i]];
            hit += cells[idx[i]].cafes;
        }
        shares.push(total ? hit / total : 0);
    }
    shares.sort((a, b) => a - b);
    const q = (f) => shares[Math.min(runs - 1, Math.floor(f * runs))];
    return {
        runs,
        mean: shares.reduce((a, b) => a + b, 0) / runs,
        p025: q(0.025),
        p975: q(0.975),
        pAtLeastObserved: (shares.filter((s) => s >= observed - 1e-12).length + 1) / (runs + 1),
    };
}
export function perKhan(cells, fraction) {
    const w = topWeights(cells, fraction);
    const rows = new Map();
    cells.forEach((c, i) => {
        const name = c.khan ?? 'Outside any khan';
        const row = rows.get(name) ?? { khan: name, cells: 0, cafes: 0, cafesInTop: 0, share: null };
        row.cells += 1;
        row.cafes += c.cafes;
        row.cafesInTop += c.cafes * w[i];
        rows.set(name, row);
    });
    return [...rows.values()]
        .map((r) => ({ ...r, share: r.cafes ? r.cafesInTop / r.cafes : null }))
        .sort((a, b) => b.cafes - a.cafes);
}
//# sourceMappingURL=stats.js.map