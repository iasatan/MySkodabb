(function (root) {
    "use strict";

    const VOLTAGE = 230;
    const STANDARD_CURRENTS = [6, 8, 10, 13, 16, 20, 25, 32];
    const PERCENTS = [25, 50, 75, 100];

    const num = value => {
        const number = Number(value);
        return Number.isFinite(number) && number >= 0 ? number : 0;
    };

    // A veszteség állandó áramerősség (A), ezért a hasznos teljesítmény az (áram - veszteség) része.
    function row({ current, lossAmps, phases, batteryKwh, pricePerKwh }) {
        const amps = num(current);
        const loss = num(lossAmps);
        const usefulAmps = amps - loss;
        const phaseCount = num(phases) || 1;
        const base = { current: amps, usefulAmps, usable: usefulAmps > 0 };
        if (!base.usable) return { ...base, powerKw: 0, hours: null, lossKwh: {}, lossCost: {} };
        const usefulKw = VOLTAGE * phaseCount * usefulAmps / 1000;
        const lossKw = VOLTAGE * phaseCount * loss / 1000;
        const hours = num(batteryKwh) / usefulKw;
        const lossKwh = {};
        const lossCost = {};
        for (const percent of PERCENTS) {
            lossKwh[percent] = lossKw * hours * percent / 100;
            lossCost[percent] = lossKwh[percent] * num(pricePerKwh);
        }
        return { ...base, powerKw: VOLTAGE * phaseCount * amps / 1000, hours, lossPercent: loss / amps * 100, lossKwh, lossCost };
    }

    function calculate({ current, lossAmps, phases, batteryKwh, pricePerKwh }) {
        const currents = [...new Set([...STANDARD_CURRENTS, num(current)].filter(value => value > 0))].sort((a, b) => a - b);
        return currents.map(value => ({ ...row({ current: value, lossAmps, phases, batteryKwh, pricePerKwh }), selected: value === num(current) }));
    }

    const api = { calculate, row, PERCENTS, STANDARD_CURRENTS, VOLTAGE };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.ChargingLoss = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
