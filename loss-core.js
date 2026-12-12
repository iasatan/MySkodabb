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

    // A hálózatról felvett és az akkumulátorba jutó energia különbsége adja a fix veszteségáramot (A, egy fázison).
    function estimateLossAmps({ hours, phases, current, energyKwh }) {
        const time = num(hours);
        if (!(time > 0) || !(num(current) > 0) || !(num(energyKwh) > 0)) return null;
        return (num(phases) || 1) * num(current) - num(energyKwh) * 1000 / (VOLTAGE * time);
    }

    const api = { estimateLossAmps, calculate, row, STANDARD_CURRENTS, VOLTAGE };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.ChargingLoss = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
