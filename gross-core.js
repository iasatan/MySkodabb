(function (root) {
    "use strict";

    const num = value => {
        const number = Number(value);
        return Number.isFinite(number) && number >= 0 ? number : 0;
    };

    function calculate({ pricePerKwh, hours, startFee, parkingPerHour, freeParkingHours, carKw, chargerKw }) {
        const duration = num(hours);
        const carPower = num(carKw);
        const chargerPower = num(chargerKw);
        const power = chargerPower > 0 && carPower > 0 ? Math.min(carPower, chargerPower) : carPower || chargerPower;
        const kwh = power * duration;
        const energyCost = kwh * num(pricePerKwh);
        const parkingCost = Math.max(0, duration - num(freeParkingHours)) * num(parkingPerHour);
        const start = num(startFee);
        const total = energyCost + parkingCost + start;
        return { powerKw: power, kwh, energyCost, parkingCost, startFee: start, total, grossPerKwh: kwh > 0 ? total / kwh : null };
    }

    function fromCharger(charger) {
        const priced = (charger.connectors || []).filter(connector => Number.isFinite(connector.pricePerKwh))
            .sort((first, second) => first.pricePerKwh - second.pricePerKwh || (second.powerKw ?? 0) - (first.powerKw ?? 0))[0];
        const params = new URLSearchParams();
        if (charger.name) params.set("name", charger.name);
        const price = priced?.pricePerKwh ?? charger.pricePerKwh;
        if (Number.isFinite(price)) params.set("price", String(price));
        if (Number.isFinite(priced?.powerKw)) params.set("chargerKw", String(priced.powerKw));
        if (Number.isFinite(charger.extraFees?.startFee)) params.set("start", String(charger.extraFees.startFee));
        if (Number.isFinite(charger.extraFees?.parking)) params.set("parking", String(charger.extraFees.parking));
        return `gross.html?${params}`;
    }

    const api = { calculate, fromCharger };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.GrossPrice = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
