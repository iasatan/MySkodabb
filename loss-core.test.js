const test = require("node:test");
const assert = require("node:assert/strict");
const ChargingLoss = require("./loss-core.js");

test("loss energy over a full charge at constant loss current", () => {
    const row = ChargingLoss.row({ current: 16, lossAmps: 1, phases: 1, batteryKwh: 75, pricePerKwh: 70 });
    assert.ok(Math.abs(row.lossKwh[100] - 75 / 15) < 1e-9);
    assert.ok(Math.abs(row.lossKwh[50] - 75 / 30) < 1e-9);
    assert.ok(Math.abs(row.lossCost[100] - 70 * 5) < 1e-9);
});

test("rows include the entered current and flag loss >= current", () => {
    const rows = ChargingLoss.calculate({ current: 7, lossAmps: 6, phases: 3, batteryKwh: 75, pricePerKwh: 70 });
    assert.equal(rows.find(r => r.selected).current, 7);
    assert.equal(rows.find(r => r.current === 6).usable, false);
});
