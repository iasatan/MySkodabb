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
        const electricKm = evKwhPerKm === 0 ? distance : Math.min(distance, storedKwh / evKwhPerKm);
        const fuelKm = distance - electricKm;
        const fuelLitres = fuelKm * consumption.fuelLitresPer100Km / 100;
        return { electricKm, fuelKm, fuelLitres, fuelCost: fuelLitres * prices.fuelPrice, electricKwh: electricKm * evKwhPerKm };
    }

    function planTrip({ distance, roundTrip, battery, batteryKwh, consumption, elecPrice, fuelPrice, preconditioning = null }) {
        const values = [distance, battery, batteryKwh, elecPrice, fuelPrice];
        if (!values.every(value => Number.isFinite(value) && value >= 0) || battery > 100 || batteryKwh <= 0) throw new Error("input");
        if (preconditioning && (!["grid", "battery"].includes(preconditioning.source) ||
            ![preconditioning.outside, preconditioning.target].every(Number.isFinite))) throw new Error("input");
        const preconditionKwh = preconditioning
            ? Math.abs(preconditioning.target - preconditioning.outside) * PRECONDITION_KWH_PER_DEGREE : 0;
        const fromGrid = preconditioning?.source === "grid";
        const preconditionCost = fromGrid ? preconditionKwh * elecPrice : 0;
        const batteryPreconditionKwh = preconditioning?.source === "battery" ? preconditionKwh : 0;
        const totalDistance = roundTrip ? distance * 2 : distance;
        const savedKwh = fromGrid ? Math.min(preconditionKwh, distance * consumption.evKwhPer100Km / 200) : 0;
        const adjustedConsumption = {
            ...consumption,
            evKwhPer100Km: totalDistance > 0
                ? (totalDistance * consumption.evKwhPer100Km / 100 - savedKwh) / totalDistance * 100
                : consumption.evKwhPer100Km
        };
        const prices = { elecPrice, fuelPrice };
        const stored = batteryKwh * battery / 100;
        const current = stored >= batteryPreconditionKwh
            ? scenario(totalDistance, stored - batteryPreconditionKwh, adjustedConsumption, prices) : null;
        const charged = batteryKwh >= batteryPreconditionKwh
            ? scenario(totalDistance, batteryKwh - batteryPreconditionKwh, adjustedConsumption, prices) : null;
        const chargeKwh = charged ? Math.max(0, charged.electricKwh + batteryPreconditionKwh - stored) : 0;
        const chargeCost = chargeKwh / CHARGING_EFFICIENCY * elecPrice;
        const allElectricKwh = totalDistance * adjustedConsumption.evKwhPer100Km / 100 + batteryPreconditionKwh;
        const allElectricCost = allElectricKwh / CHARGING_EFFICIENCY * elecPrice + preconditionCost;
        const allFuelCost = batteryPreconditionKwh <= batteryKwh
            ? totalDistance * consumption.fuelLitresPer100Km / 100 * fuelPrice + preconditionCost +
                batteryPreconditionKwh / CHARGING_EFFICIENCY * elecPrice : null;
        return {
            totalDistance,
            electricRate: adjustedConsumption.evKwhPer100Km,
            preconditioning: { source: preconditioning?.source ?? null, kwh: preconditionKwh, cost: preconditionCost, savedKwh },
            withoutCharging: current && { ...current, batteryKwhUsed: current.electricKwh + batteryPreconditionKwh, chargeKwh: 0, energyCost: 0, totalCost: current.fuelCost + preconditionCost },
            withCharging: charged && { ...charged, batteryKwhUsed: charged.electricKwh + batteryPreconditionKwh, chargeKwh, energyCost: chargeCost, totalCost: chargeCost + charged.fuelCost + preconditionCost },
            allElectric: { kwh: allElectricKwh, cost: allElectricCost, exceedsBattery: allElectricKwh > batteryKwh },
            allFuelCost,
            arrivalBattery: current ? Math.max(0, (stored - batteryPreconditionKwh - current.electricKwh) / batteryKwh * 100) : null
        };
    }

    const api = { CHARGING_EFFICIENCY, MONTH_TEMPERATURE, typicalTemperature, estimateTripConsumption, planTrip };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.TripPlanner = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
