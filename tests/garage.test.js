const { test } = require("node:test");
const assert = require("node:assert/strict");
const Garage = require("../js/garage-core.js");
const Nearby = require("../js/nearby-chargers-core.js");

test("monthly average uses the distance of each recorded month", () => {
    assert.equal(Garage.monthlyAverage([{ distance: 500 }, { distance: 1500 }]), 1000);
    assert.equal(Garage.monthlyAverage([]), null);
});

test("garage comparison includes rent and charging losses", () => {
    const result = Garage.calculate({ rent: 10000, garagePrice: 36, publicPrice: 100, distance: 900, consumption: 20 });
    assert.deepEqual(result, { energy: 200, garageCost: 17200, publicCost: 20000, savings: 2800 });
    assert.equal(Garage.calculate({ rent: -1, garagePrice: 36, publicPrice: 100, distance: 900, consumption: 20 }), null);
});

test("car consumption uses battery charge and range only when valid", () => {
    assert.equal(Garage.carConsumption({ stateOfCharge: 80, electricRangeKm: 100 }, 25), 20);
    for (const vehicle of [null, {}, { stateOfCharge: 0, electricRangeKm: 100 },
        { stateOfCharge: 101, electricRangeKm: 100 }, { stateOfCharge: 50, electricRangeKm: 0 }]) {
        assert.equal(Garage.carConsumption(vehicle, 25), null);
    }
    assert.equal(Garage.carConsumption({ stateOfCharge: 80, electricRangeKm: 100 }, 0), null);
});

test("nearest public charger is selected even when its price is unknown", () => {
    const catalog = { chargers: [
        { id: 1, lat: 47, lng: 19.01, usageType: "public", connectors: [] },
        { id: 2, lat: 47, lng: 19.02, usageType: "public", connectors: [{ pricePerKwh: 100 }] }
    ] };
    const nearest = Garage.nearestCharger(catalog, { latitude: 47, longitude: 19 }, Nearby);
    assert.equal(nearest.id, 1);
    assert.equal(nearest.pricePerKwh, null);
});