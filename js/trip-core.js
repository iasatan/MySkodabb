(function (root) {
    "use strict";

    const CHARGING_EFFICIENCY = 0.9;
    const PRECONDITION_KWH_PER_DEGREE = 0.05;
    // Tipikus havi középhőmérséklet (°C), január–december. A mentett utaknál csak a dátum ismert.
    const MONTH_TEMPERATURE = [0, 2, 7, 12, 17, 21, 23, 23, 18, 12, 6, 1];
    const SAMPLE_LIMIT = 15;

    function typicalTemperature(date) {
        return MONTH_TEMPERATURE[date.getMonth()];
    }

    function estimateRate(trips, query, measurement, eligible) {
        const candidates = trips.filter(trip => trip.distance > 0 && trip.date instanceof Date &&
            Number.isFinite(trip.speed) && Number.isFinite(trip[measurement]) && trip[measurement] > 0 && eligible(trip))
            .map(trip => {
                const speedGap = Math.abs(trip.speed - query.speed) / 25;
                const temperatureGap = Math.abs(typicalTemperature(trip.date) - query.temperature) / 6;
                return { trip, weight: 1 / (1 + speedGap ** 2 + temperatureGap ** 2) };
            })
            .sort((first, second) => second.weight - first.weight).slice(0, SAMPLE_LIMIT);
        if (!candidates.length) return null;
        let total = 0;
        let weights = 0;
        for (const { trip, weight } of candidates) {
            total += trip[measurement] * weight;
            weights += weight;
        }
        return { value: total / weights, count: candidates.length };
    }

    function estimateTripConsumption(trips, query, settings) {
        if (!Number.isFinite(query.speed) || query.speed <= 0 || !Number.isFinite(query.temperature)) throw new Error("query");
        const electric = estimateRate(trips, query, "electric", trip => trip.fuel === 0);
        const fuel = estimateRate(trips, query, "fuel", trip => Number.isFinite(trip.electric) && trip.electric <= 1);
        return {
            evKwhPer100Km: electric?.value ?? settings.evKwhPer100Km,
            fuelLitresPer100Km: fuel?.value ?? settings.fuelLitresPer100Km,
            source: electric || fuel ? "history" : "settings", electric, fuel
        };
    }

    function scenario(distance, storedKwh, consumption, prices) {
        const evKwhPerKm = consumption.evKwhPer100Km / 100;
        const electricKm = Math.min(distance, storedKwh / evKwhPerKm);
        const fuelKm = distance - electricKm;
        const fuelLitres = fuelKm * consumption.fuelLitresPer100Km / 100;
        return { electricKm, fuelKm, fuelLitres, fuelCost: fuelLitres * prices.fuelPrice, electricKwh: electricKm * evKwhPerKm };
    }

    function planTrip({ distance, roundTrip, battery, batteryKwh, consumption, elecPrice, fuelPrice, preconditioning = null }) {
        const values = [distance, battery, batteryKwh, elecPrice, fuelPrice];
        if (!values.every(value => Number.isFinite(value) && value >= 0) || battery > 100 || batteryKwh <= 0) throw new Error("input");
        if (preconditioning && ![preconditioning.outside, preconditioning.target].every(Number.isFinite)) throw new Error("input");
        const preconditionKwh = preconditioning
            ? Math.abs(preconditioning.target - preconditioning.outside) * PRECONDITION_KWH_PER_DEGREE : 0;
        const preconditionCost = preconditionKwh * elecPrice;
        const totalDistance = roundTrip ? distance * 2 : distance;
        const prices = { elecPrice, fuelPrice };
        const stored = batteryKwh * battery / 100;
        const current = scenario(totalDistance, stored, consumption, prices);
        const charged = scenario(totalDistance, batteryKwh, consumption, prices);
        const chargeKwh = Math.max(0, charged.electricKwh - stored);
        const chargeCost = chargeKwh / CHARGING_EFFICIENCY * elecPrice;
        const evKwhPerKm = consumption.evKwhPer100Km / 100;
        const allElectricKwh = totalDistance * evKwhPerKm;
        const allElectricCost = allElectricKwh / CHARGING_EFFICIENCY * elecPrice + preconditionCost;
        const allFuelCost = totalDistance * consumption.fuelLitresPer100Km / 100 * fuelPrice + preconditionCost;
        return {
            totalDistance,
            preconditioning: { kwh: preconditionKwh, cost: preconditionCost },
            withoutCharging: { ...current, chargeKwh: 0, energyCost: 0, totalCost: current.fuelCost + preconditionCost },
            withCharging: { ...charged, chargeKwh, energyCost: chargeCost, totalCost: chargeCost + charged.fuelCost + preconditionCost },
            allElectric: { kwh: allElectricKwh, cost: allElectricCost, exceedsBattery: allElectricKwh > batteryKwh },
            allFuelCost,
            arrivalBattery: Math.max(0, (stored - current.electricKwh) / batteryKwh * 100)
        };
    }

    const api = { CHARGING_EFFICIENCY, MONTH_TEMPERATURE, typicalTemperature, estimateTripConsumption, planTrip };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.TripPlanner = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
