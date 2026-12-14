const { test } = require("node:test");
const assert = require("node:assert/strict");
const { estimateTripConsumption, planTrip } = require("../js/trip-core.js");
const settings = { evKwhPer100Km: 18, fuelLitresPer100Km: 6 };

test("estimate prefers trips with similar speed and season", () => {
    const trips = [
        { date: new Date(2025, 0, 10), distance: 30, speed: 100, electric: 26, fuel: 0 },
        { date: new Date(2025, 6, 10), distance: 30, speed: 100, electric: 18, fuel: 0 },
        { date: new Date(2025, 6, 11), distance: 30, speed: 30, electric: 12, fuel: 0 }
    ];
    const winter = estimateTripConsumption(trips, { speed: 100, temperature: 0 }, settings);
    const summer = estimateTripConsumption(trips, { speed: 100, temperature: 23 }, settings);
    assert.ok(winter.evKwhPer100Km > summer.evKwhPer100Km);
    assert.equal(winter.source, "history");
});

test("estimate falls back to settings without usable history", () => {
    const result = estimateTripConsumption([{ date: new Date(), distance: 5, speed: null, electric: 10, fuel: 0 }],
        { speed: 60, temperature: 10 }, settings);
    assert.deepEqual([result.evKwhPer100Km, result.fuelLitresPer100Km, result.source], [18, 6, "settings"]);
});

test("plan splits distance between battery and fuel and doubles round trips", () => {
    const plan = planTrip({
        distance: 100, roundTrip: true, battery: 50, batteryKwh: 20,
        consumption: { evKwhPer100Km: 20, fuelLitresPer100Km: 5 }, elecPrice: 50, fuelPrice: 600
    });
    assert.equal(plan.totalDistance, 200);
    assert.equal(plan.withoutCharging.electricKm, 50);
    assert.equal(plan.withoutCharging.fuelKm, 150);
    assert.equal(plan.withoutCharging.totalCost, 150 * 0.05 * 600);
    assert.equal(plan.withCharging.electricKm, 100);
    assert.ok(Math.abs(plan.withCharging.chargeKwh - 10) < 1e-9);
    assert.equal(plan.allElectric.exceedsBattery, true);
    assert.equal(plan.arrivalBattery, 0);
});

test("plan rejects invalid input", () => {
    assert.throws(() => planTrip({ distance: -1, roundTrip: false, battery: 50, batteryKwh: 20,
        consumption: { evKwhPer100Km: 20, fuelLitresPer100Km: 5 }, elecPrice: 50, fuelPrice: 600 }));
});
