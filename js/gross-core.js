(function (root) {
    "use strict";

    const num = value => {
        const number = Number(value);
        return Number.isFinite(number) && number >= 0 ? number : 0;
    };

    function calculate({ pricePerKwh, hours, startFee, parkingPerHour, freeParkingHours, parkingConvenienceFee, batteryKwh, carKw, chargerKw }) {
        const duration = num(hours);
        const carPower = num(carKw);
        const chargerPower = num(chargerKw);
        const power = chargerPower > 0 && carPower > 0 ? Math.min(carPower, chargerPower) : carPower || chargerPower;
        const rawKwh = power * duration;
        const capacity = num(batteryKwh);
        const capped = capacity > 0 && rawKwh > capacity;
        const kwh = capped ? capacity : rawKwh;
        const energyCost = kwh * num(pricePerKwh);
        const parkingCost = Math.max(0, duration - num(freeParkingHours)) * num(parkingPerHour);
        const start = num(startFee);
        const convenience = num(parkingConvenienceFee);
        const total = energyCost + parkingCost + start + convenience;
        return { powerKw: power, kwh, capped, energyCost, parkingCost, startFee: start, parkingConvenienceFee: convenience, total, grossPerKwh: kwh > 0 ? total / kwh : null };
    }

    function fromCharger(charger) {
        const priced = (charger.connectors || []).filter(connector => Number.isFinite(connector.pricePerKwh))
            .sort((first, second) => first.pricePerKwh - second.pricePerKwh || (second.powerKw ?? 0) - (first.powerKw ?? 0))[0];
        const params = new URLSearchParams();
        if (charger.id !== undefined && charger.id !== null) params.set("id", String(charger.id));
        if (charger.name) params.set("name", charger.name);
        const price = priced?.pricePerKwh ?? charger.pricePerKwh;
        if (Number.isFinite(price)) params.set("price", String(price));
        if (Number.isFinite(priced?.powerKw)) params.set("chargerKw", String(priced.powerKw));
        if (Number.isFinite(charger.extraFees?.startFee)) params.set("start", String(charger.extraFees.startFee));
        if (Number.isFinite(charger.extraFees?.parking)) params.set("parking", String(charger.extraFees.parking));
        return `gross.html?${params}`;
    }

    // A töltőnkénti díjak külön kulcson élnek, így a töltőlista frissítése nem törli őket.
    const FEES_KEY = "myskodabb.chargerfees.v1";

    function readFees(storage) {
        try {
            const parsed = JSON.parse(storage.getItem(FEES_KEY));
            return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
        } catch { return {}; }
    }

    function loadChargerFees(storage, id) {
        const entry = readFees(storage)[id];
        return entry && typeof entry === "object" ? entry : {};
    }

    function saveChargerFee(storage, id, key, value) {
        const all = readFees(storage);
        all[id] = { ...(all[id] && typeof all[id] === "object" ? all[id] : {}), [key]: value };
        storage.setItem(FEES_KEY, JSON.stringify(all));
    }

    const api = { calculate, fromCharger, FEES_KEY, loadChargerFees, saveChargerFee };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.GrossPrice = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
