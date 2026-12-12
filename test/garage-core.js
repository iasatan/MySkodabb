(function (root) {
    "use strict";

    function monthlyAverage(months) {
        return months.length ? months.reduce((total, month) => total + month.distance, 0) / months.length : null;
    }

    function carConsumption(vehicle, batteryKwh) {
        const { stateOfCharge, electricRangeKm } = vehicle || {};
        if (!Number.isFinite(stateOfCharge) || stateOfCharge <= 0 || stateOfCharge > 100 ||
            !Number.isFinite(electricRangeKm) || electricRangeKm <= 0 ||
            !Number.isFinite(batteryKwh) || batteryKwh <= 0) return null;
        const consumption = batteryKwh * stateOfCharge / electricRangeKm;
        return Number.isFinite(consumption) && consumption > 0 ? consumption : null;
    }

    function calculate({ rent, garagePrice, publicPrice, distance, consumption }) {
        const values = [rent, garagePrice, publicPrice, distance, consumption];
        if (!values.every(value => Number.isFinite(value) && value >= 0)) return null;
        const energy = distance * consumption / 100 / 0.9;
        const garageCost = rent + energy * garagePrice;
        const publicCost = energy * publicPrice;
        return { energy, garageCost, publicCost, savings: publicCost - garageCost };
    }

    function nearestCharger(catalog, position, nearby) {
        if (!nearby.validPosition(position)) return null;
        return nearby.candidates(catalog, position, null, 20050, 20050, 0)[0] || null;
    }

    const api = { monthlyAverage, carConsumption, calculate, nearestCharger };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.GarageCalculator = api;
})(typeof globalThis !== "undefined" ? globalThis : this);