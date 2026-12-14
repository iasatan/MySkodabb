const { test } = require("node:test");
const assert = require("node:assert/strict");
const gross = require("../js/gross-core.js");

test("gross price includes start fee and parking after the free hours", () => {
    const result = gross.calculate({ pricePerKwh: 100, hours: 2, startFee: 200, parkingPerHour: 300, freeParkingHours: 1, carKw: 50, chargerKw: 25 });
    assert.equal(result.kwh, 50);
    assert.equal(result.total, 5000 + 200 + 300);
    assert.equal(result.grossPerKwh, 5500 / 50);
});

test("charger link prefills the cheapest connector and fees", () => {
    const url = gross.fromCharger({ id: 7, name: "Parkl", connectors: [{ pricePerKwh: 120, powerKw: 50 }, { pricePerKwh: 90, powerKw: 22 }], extraFees: { startFee: 150, parking: 400 } });
    assert.equal(url, "gross.html?id=7&name=Parkl&price=90&chargerKw=22&start=150&parking=400");
});

test("charged energy is capped at the battery capacity and convenience fee is added", () => {
    const result = gross.calculate({ pricePerKwh: 100, hours: 2, carKw: 50, batteryKwh: 25, parkingConvenienceFee: 500 });
    assert.equal(result.kwh, 25);
    assert.equal(result.capped, true);
    assert.equal(result.total, 2500 + 500);
});

test("per-charger fees are stored under a key separate from the charger cache", () => {
    const data = new Map();
    const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    gross.saveChargerFee(storage, "a", "parking", 300);
    gross.saveChargerFee(storage, "a", "free", 1);
    assert.deepEqual(gross.loadChargerFees(storage, "a"), { parking: 300, free: 1 });
    assert.deepEqual(gross.loadChargerFees(storage, "b"), {});
    assert.notEqual(gross.FEES_KEY, "myskodabb.chargers.v1");
});
