(function (root) {
    "use strict";

    const VOLTAGE = 230;
    const STANDARD_CURRENTS = [6, 8, 10, 13, 16, 20, 25, 32];

    const num = value => {
        const number = Number(value);
        return Number.isFinite(number) && number >= 0 ? number : 0;
    };

    // A veszteség fix, egy fázison mért áram (A); a töltés árama fázisonként értendő.
    function row({ current, lossAmps, phases, batteryKwh, pricePerKwh }) {
        const amps = num(current);
        const phaseCount = num(phases) || 1;
        const lossKw = VOLTAGE * num(lossAmps) / 1000;
        const usefulKw = VOLTAGE * phaseCount * amps / 1000 - lossKw;
        if (!(usefulKw > 0)) return { current: amps, usable: false };
        const lossKwh = lossKw * num(batteryKwh) / usefulKw;
        return { current: amps, usable: true, hours: num(batteryKwh) / usefulKw, lossKwh, lossCost: lossKwh * num(pricePerKwh) };
    }

    function calculate({ current, lossAmps, phases, batteryKwh, pricePerKwh, maxCurrent }) {
        const selectedCurrent = num(current);
        const currents = [...new Set([...STANDARD_CURRENTS, selectedCurrent].filter(value => value > 0 && (!num(maxCurrent) || value <= num(maxCurrent))))].sort((a, b) => a - b);
        const rows = currents.map(value => ({ ...row({ current: value, lossAmps, phases, batteryKwh, pricePerKwh }), selected: value === selectedCurrent }));
        const base = rows.find(item => item.selected);
        // A relatív érték a megadott áramerősség veszteségéhez képest mutatja a különbséget.
        return rows.map(item => ({ ...item, relativeKwh: item.usable && base?.usable ? item.lossKwh - base.lossKwh : null }));
    }

    // Minden mérésre T·(fázis·A − veszteség) = Q (az akkumulátorba jutó töltés), vagyis fázis·A·T = Q + veszteség·T.
    // Legalább két, eltérő idejű mérésből a legkisebb négyzetek módszerével adódik a veszteségáram (A) és a Q (Ah).
    function estimateLoss(measurements) {
        const points = measurements
            .map(item => ({ x: num(item.hours), y: (num(item.phases) || 1) * num(item.current) * num(item.hours) }))
            .filter(point => point.x > 0 && point.y > 0);
        if (points.length < 2) return null;
        const meanX = points.reduce((sum, p) => sum + p.x, 0) / points.length;
        const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length;
        const spread = points.reduce((sum, p) => sum + (p.x - meanX) ** 2, 0);
        if (!(spread > 0)) return null;
        const lossAmps = points.reduce((sum, p) => sum + (p.x - meanX) * (p.y - meanY), 0) / spread;
        const chargeAh = meanY - lossAmps * meanX;
        return { lossAmps, chargeAh, energyKwh: chargeAh * VOLTAGE / 1000 };
    }

    const api = { estimateLoss, calculate, row, STANDARD_CURRENTS, VOLTAGE };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.ChargingLoss = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
