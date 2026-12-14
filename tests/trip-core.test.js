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

test("preconditioning adds grid cost once for heating or cooling without changing battery range", () => {
    const input = {
        distance: 100, roundTrip: true, battery: 50, batteryKwh: 20,
        consumption: { evKwhPer100Km: 20, fuelLitresPer100Km: 5 }, elecPrice: 50, fuelPrice: 600
    };
    const baseline = planTrip(input);
    for (const preconditioning of [{ outside: 1, target: 21 }, { outside: 31, target: 11 }]) {
        const plan = planTrip({ ...input, preconditioning });
        assert.equal(plan.preconditioning.kwh, 1);
        assert.equal(plan.preconditioning.cost, 50);
        assert.equal(plan.withoutCharging.totalCost, baseline.withoutCharging.totalCost + 50);
        assert.equal(plan.withCharging.totalCost, baseline.withCharging.totalCost + 50);
        assert.equal(plan.allElectric.cost, baseline.allElectric.cost + 50);
        assert.equal(plan.allFuelCost, baseline.allFuelCost + 50);
        assert.equal(plan.arrivalBattery, baseline.arrivalBattery);
    }
    assert.equal(planTrip({ ...input, preconditioning: { outside: 21, target: 21 } }).preconditioning.kwh, 0);
    assert.throws(() => planTrip({ ...input, preconditioning: { outside: 21, target: NaN } }));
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
        "trip-elec-price": "50", "trip-target-temperature": "21"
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
});
