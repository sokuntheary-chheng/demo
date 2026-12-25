export function sampleResidentWeighted(cells, want) {
    const total = cells.reduce((a, c) => a + c.residents, 0);
    if (!cells.length || want <= 0 || total <= 0)
        return [];
    const out = [];
    const step = total / want;
    let next = step / 2;
    let acc = 0;
    for (let i = 0; i < cells.length && out.length < want; i++) {
        acc += cells[i].residents;
        while (acc >= next && out.length < want) {
            out.push({ lng: cells[i].lng, lat: cells[i].lat });
            next += step;
        }
    }
    return out;
}
//# sourceMappingURL=sampling.js.map