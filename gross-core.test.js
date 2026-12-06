const { test } = require("node:test");
const assert = require("node:assert/strict");
const gross = require("./gross-core.js");

test("gross price includes start fee and parking after the free hours", () => {
    const result = gross.calculate({ pricePerKwh: 100, hours: 2, startFee: 200, parkingPerHour: 300, freeParkingHours: 1, carKw: 50, chargerKw: 25 });
    assert.equal(result.kwh, 50);
    assert.equal(result.total, 5000 + 200 + 300);
    assert.equal(result.grossPerKwh, 5500 / 50);
});

test("charger link prefills the cheapest connector and fees", () => {
    const url = gross.fromCharger({ name: "Parkl", connectors: [{ pricePerKwh: 120, powerKw: 50 }, { pricePerKwh: 90, powerKw: 22 }], extraFees: { startFee: 150, parking: 400 } });
    assert.equal(url, "gross.html?name=Parkl&price=90&chargerKw=22&start=150&parking=400");
});
