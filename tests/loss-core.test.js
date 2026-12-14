const test = require("node:test");
const assert = require("node:assert/strict");
const ChargingLoss = require("../js/loss-core.js");

test("loss kWh over a full charge depends on phases", () => {
    const one = ChargingLoss.row({ current: 16, lossAmps: 1, phases: 1, batteryKwh: 75, pricePerKwh: 70 });
    const three = ChargingLoss.row({ current: 16, lossAmps: 1, phases: 3, batteryKwh: 75, pricePerKwh: 70 });
    assert.ok(Math.abs(one.lossKwh - 75 / 15) < 1e-9);
    assert.ok(Math.abs(three.lossKwh - 75 / 47) < 1e-9);
    assert.ok(Math.abs(one.lossCost - 70 * 5) < 1e-9);
});

test("relative column compares to the entered current", () => {
    const rows = ChargingLoss.calculate({ current: 7, lossAmps: 1, phases: 1, batteryKwh: 75, pricePerKwh: 70 });
    const selected = rows.find(r => r.selected);
    assert.equal(selected.current, 7);
    assert.equal(selected.relativeKwh, 0);
    assert.ok(rows.find(r => r.current === 6).relativeKwh > 0);
});

test("loss at or above charging power is unusable", () => {
    assert.equal(ChargingLoss.row({ current: 6, lossAmps: 6, phases: 1, batteryKwh: 75, pricePerKwh: 70 }).usable, false);
});

test("max current limits rows and rows include charge time", () => {
    const rows = ChargingLoss.calculate({ current: 16, lossAmps: 2, phases: 1, batteryKwh: 75, pricePerKwh: 70, maxCurrent: 16 });
    assert.equal(Math.max(...rows.map(r => r.current)), 16);
    assert.ok(Math.abs(rows.find(r => r.selected).hours - 75 / (0.23 * 14)) < 1e-9);
});

test("estimates fixed loss current from charge times at different currents", () => {
    const result = ChargingLoss.estimateLoss([{ hours: 10, phases: 1, current: 10 }, { hours: 23, phases: 1, current: 5 }]);
    assert.ok(Math.abs(result.lossAmps - 1.1538) < 1e-3);
    assert.equal(ChargingLoss.estimateLoss([{ hours: 10, phases: 1, current: 10 }]), null);
});
