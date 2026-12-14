const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const TripPlanner = require("../js/trip-core.js");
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

test("grid and battery preconditioning change range and energy costs in opposite directions", () => {
    const input = {
        distance: 100, roundTrip: false, battery: 50, batteryKwh: 20,
        consumption: { evKwhPer100Km: 20, fuelLitresPer100Km: 5 }, elecPrice: 50, fuelPrice: 600
    };
    const baseline = planTrip(input);
    for (const temperatures of [{ outside: 1, target: 21 }, { outside: 31, target: 11 }]) {
        const grid = planTrip({ ...input, preconditioning: { ...temperatures, source: "grid" } });
        const battery = planTrip({ ...input, preconditioning: { ...temperatures, source: "battery" } });
        assert.equal(grid.preconditioning.kwh, 1);
        assert.equal(grid.preconditioning.cost, 50);
        assert.equal(grid.electricRate, 19);
        assert.ok(grid.withoutCharging.electricKm > baseline.withoutCharging.electricKm);
        assert.equal(grid.withCharging.chargeKwh, 9);
        assert.ok(Math.abs(grid.allElectric.cost - (19 / 0.9 * 50 + 50)) < 1e-9);
        assert.equal(battery.preconditioning.cost, 0);
        assert.equal(battery.electricRate, 20);
        assert.equal(battery.withoutCharging.electricKm, 45);
        assert.equal(battery.withoutCharging.batteryKwhUsed, 10);
        assert.equal(battery.withCharging.chargeKwh, 10);
        assert.equal(battery.allElectric.kwh, 21);
        assert.ok(Math.abs(battery.allFuelCost - baseline.allFuelCost - 50 / 0.9) < 1e-9);
    }
    assert.equal(planTrip({ ...input, preconditioning: { outside: 21, target: 21, source: "grid" } }).preconditioning.kwh, 0);
    assert.throws(() => planTrip({ ...input, preconditioning: { outside: 21, target: NaN, source: "grid" } }));
    assert.throws(() => planTrip({ ...input, preconditioning: { outside: 21, target: 20, source: "invalid" } }));
});

test("grid and battery preconditioning change arrival charge on a fully electric journey", () => {
    const input = {
        distance: 10, roundTrip: false, battery: 50, batteryKwh: 20,
        consumption: { evKwhPer100Km: 20, fuelLitresPer100Km: 5 }, elecPrice: 50, fuelPrice: 600
    };
    const preconditioning = { outside: 1, target: 21 };
    const baseline = planTrip(input);
    const grid = planTrip({ ...input, preconditioning: { ...preconditioning, source: "grid" } });
    const battery = planTrip({ ...input, preconditioning: { ...preconditioning, source: "battery" } });
    assert.equal(baseline.arrivalBattery, 40);
    assert.equal(grid.arrivalBattery, 45);
    assert.equal(battery.arrivalBattery, 35);
});

test("preconditioning handles insufficient battery, short trips and round trips", () => {
    const input = {
        distance: 100, roundTrip: false, battery: 0, batteryKwh: 20,
        consumption: { evKwhPer100Km: 20, fuelLitresPer100Km: 5 }, elecPrice: 50, fuelPrice: 600
    };
    const battery = planTrip({ ...input, preconditioning: { outside: 1, target: 21, source: "battery" } });
    assert.equal(battery.withoutCharging, null);
    assert.equal(battery.arrivalBattery, null);
    assert.ok(battery.withCharging);
    const impossible = planTrip({ ...input, batteryKwh: 0.5, preconditioning: { outside: 1, target: 21, source: "battery" } });
    assert.equal(impossible.withCharging, null);
    assert.equal(impossible.allFuelCost, null);
    assert.equal(impossible.allElectric.exceedsBattery, true);
    const grid = planTrip({ ...input, distance: 1, roundTrip: true, preconditioning: { outside: 1, target: 21, source: "grid" } });
    assert.equal(grid.withoutCharging.electricKm, 0);
    assert.equal(grid.preconditioning.savedKwh, 0.1);
    assert.ok(grid.electricRate > 0);
});

function tripPage() {
    const elements = new Map();
    function element(id) {
        if (!elements.has(id)) elements.set(id, {
            value: "", checked: false, textContent: "", className: "", children: [], listeners: {},
            addEventListener(name, callback) { this.listeners[name] = callback; },
            append(...children) { this.children.push(...children); },
            replaceChildren(...children) { this.children = children; }
        });
        return elements.get(id);
    }
    for (const [id, value] of Object.entries({
        "trip-speed": "70", "trip-battery": "100", "trip-fuel-price": "600",
        "trip-elec-price": "50", "trip-target-temperature": "21", "trip-precondition-source": "grid"
    })) element(id).value = value;
    let routeCalls = 0;
    const context = vm.createContext({
        document: { getElementById: element, createElement: () => elementNode() },
        loadSkodaSettings: () => ({ ...settings, batteryKwh: 20, fuelPrice: null }),
        getCurrencyUnit: () => "", getLocale: () => "en-GB", currentCurrency: () => "EUR",
        isDemoMode: () => true, TripPlanner, localStorage: { getItem: () => null },
        t: (key, values = {}) => `${key} ${JSON.stringify(values)}`,
        fetch: async url => {
            if (String(url).includes("router.project-osrm.org")) {
                routeCalls++;
                return { ok: true, json: async () => ({ code: "Ok", routes: [{ distance: 100000, duration: 3600 }] }) };
            }
            return { ok: true, json: async () => [{ lat: "47", lon: "19" }] };
        },
        URL, AbortSignal, Intl, Number, Math, Date
    });
    vm.runInContext(fs.readFileSync(require.resolve("../js/trip.js"), "utf8"), context);
    return { element, run: code => vm.runInContext(code, context), routeCalls: () => routeCalls };
}

function elementNode() {
    return {
        textContent: "", className: "", children: [],
        append(...children) { this.children.push(...children); },
        replaceChildren(...children) { this.children = children; }
    };
}

test("route speed can be overridden and recalculates without fetching the route again", async () => {
    const app = tripPage();
    app.element("trip-origin").value = "Origin";
    app.element("trip-destination").value = "Destination";
    await app.run("tripCalculate()");
    assert.equal(app.element("trip-speed").value, 100);
    assert.equal(app.run("tripCalculated"), true);
    app.element("trip-speed").value = "50";
    app.element("trip-speed").listeners.input();
    assert.equal(app.routeCalls(), 1);
    assert.equal(app.element("trip-speed").value, "50");
    const durationRow = app.element("trip-results").children[0].children[1];
    assert.match(durationRow.children[1].textContent, /120 min/);
    app.element("trip-speed").value = "";
    app.element("trip-speed").listeners.input();
    assert.equal(app.element("trip-results").children.length, 0);
    assert.match(app.element("trip-status").textContent, /trip_invalid/);
    app.element("trip-speed").value = "50";
    app.element("trip-speed").listeners.input();
    await app.run("tripCalculate()");
    assert.equal(app.routeCalls(), 2);
    assert.equal(app.element("trip-speed").value, "50");
});

test("manual speed entered before route lookup and preconditioning are respected", async () => {
    const app = tripPage();
    app.element("trip-origin").value = "Origin";
    app.element("trip-destination").value = "Destination";
    app.element("trip-speed").value = "80";
    app.element("trip-speed").listeners.input();
    app.element("trip-temperature").value = "1";
    app.element("trip-precondition").checked = true;
    await app.run("tripCalculate()");
    assert.equal(app.element("trip-speed").value, "80");
    const costRow = app.element("trip-results").children[0].children[2];
    assert.match(costRow.children[1].textContent, /1 kWh/);
    app.element("trip-precondition-source").value = "battery";
    app.element("trip-precondition-source").listeners.change();
    const batteryRow = app.element("trip-results").children[0].children[2];
    assert.match(batteryRow.children[0].textContent, /trip_precondition_battery_result/);
    assert.match(batteryRow.children[1].textContent, /1 kWh/);
    assert.equal(app.routeCalls(), 1);
});

test("insufficient battery is shown without hiding the full-charge scenario", async () => {
    const app = tripPage();
    app.element("trip-distance").value = "100";
    app.element("trip-temperature").value = "1";
    app.element("trip-battery").value = "0";
    app.element("trip-precondition").checked = true;
    app.element("trip-precondition-source").value = "battery";
    await app.run("tripCalculate()");
    const results = app.element("trip-results").children;
    assert.match(results[1].children[1].textContent, /trip_precondition_insufficient/);
    assert.match(results[2].children[1].children[0].children[0].textContent, /trip_electric_km/);
});
