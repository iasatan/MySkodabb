const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function setup({ vehicle = {}, routeFails = false } = {}) {
    const elements = new Map();
    function element(id) {
        if (!elements.has(id)) elements.set(id, {
            value: "", dataset: {}, hidden: true, className: "", textContent: "", innerHTML: "",
            classList: { add() {} }, listeners: {},
            addEventListener(name, callback) { this.listeners[name] = callback; },
            querySelectorAll() { return []; }
        });
        return elements.get(id);
    }
    const snapshot = {
        stateOfCharge: 20, electricRangeKm: 25.7, fuelLevelPercent: 50, fuelRangeKm: 400,
        parkingPosition: { latitude: 47.5, longitude: 19 }, ...vehicle
    };
    const normal = element("normal-mode");
    const expert = element("expert-mode");
    normal.value = "normal";
    expert.value = "expert";
    element("page").dataset.mode = "normal";
    for (const [id, value] of Object.entries({ fuelPrice: "710", elecPrice: "40", battery: "99", distance: "1", "consumption-source": "settings" })) element(id).value = value;
    const calls = [];
    const context = vm.createContext({
        Intl, URL, Number, Math, Date,
        document: {
            getElementById: element,
            querySelector: () => element("page"),
            querySelectorAll: () => [normal, expert],
            addEventListener() {}
        },
        window: { addEventListener() {} },
        loadSkodaSettings: () => ({ batteryKwh: 25.7, fuelTankLitres: 40, fuelLitresPer100Km: 6, evKwhPer100Km: 18, homeAddress: "Budapest" }),
        fetchVehicle: async (options) => { calls.push(options); return { data: snapshot, fetchedAt: new Date("2026-12-09T12:00:00Z"), fromCache: true }; },
        fetchBatteryPercentage: async () => ({ stateOfCharge: snapshot.stateOfCharge, fetchedAt: new Date(), fromCache: true }),
        summarizeVehicle: (data) => data,
        fetch: async (url) => ({
            ok: !routeFails,
            json: async () => String(url).includes("nominatim") ? [{ lon: "19.1", lat: "47.6" }] : { code: "Ok", routes: [{ distance: 120000 }, { distance: 100000 }] }
        }),
        getLocale: () => "en-GB",
        t: (key, values = {}) => `${key} ${JSON.stringify(values)}`,
        formatCurrency: (value) => value.toFixed(2),
        currencySymbol: () => "Ft",
        getCurrencyUnit: () => "Ft"
    });
    vm.runInContext(fs.readFileSync(require.resolve("../js/calculator.js"), "utf8"), context);
    return { element, calls, run: (code) => vm.runInContext(code, context) };
}

test("normal mode never calculates from placeholder battery or distance", () => {
    const app = setup();
    app.run("runCalculation(false)");
    assert.equal(app.element("result").hidden, true);
    app.run("runCalculation()");
    assert.match(app.element("result").textContent, /calc_data_required/);
});

test("normal mode uses one car snapshot, the shortest route, and fixed car consumption", async () => {
    const app = setup();
    await app.run("loadNormalData()");
    assert.equal(app.calls.length, 1);
    assert.equal(app.element("normal-battery").textContent, "20%");
    assert.equal(app.element("normal-distance").textContent, "100 km");
    assert.equal(app.run("readCalculationInputs().battery"), 20);
    assert.equal(app.run("readCalculationInputs().distance"), 100);
    assert.equal(app.run("getConsumption().source"), "car");
    assert.ok(Math.abs(app.run("getConsumption().evKwhPer100Km") - 20) < 1e-10);
    assert.equal(app.run("getConsumption().fuelLitresPer100Km"), 5);
    assert.equal(app.element("result").hidden, false);
    assert.match(app.element("result").innerHTML, /calc_with_charge/);
    assert.match(app.element("result").innerHTML, /calc_charge_to/);
    assert.doesNotMatch(app.element("result").innerHTML, /row_full_charge|note_break_even|row_consumption_source/);
    app.element("battery").value = "1";
    app.element("distance").value = "999";
    assert.equal(app.run("readCalculationInputs().battery"), 20);
    assert.equal(app.run("readCalculationInputs().distance"), 100);
});

test("normal mode shows the break-even electricity price and updates it with fuel price", async () => {
    const app = setup();
    await app.run("loadNormalData()");
    assert.match(app.element("result").innerHTML, /calc_worth_under.*159\.75\/kWh/);
    app.element("elecPrice").value = "1000";
    app.run("runCalculation()");
    assert.match(app.element("result").innerHTML, /verdict_fuel_better/);
    assert.match(app.element("result").innerHTML, /calc_worth_under.*159\.75\/kWh/);
    app.element("fuelPrice").value = "800";
    app.run("runCalculation()");
    assert.match(app.element("result").innerHTML, /calc_worth_under.*180\.00\/kWh/);
});

test("expert mode retains manual inputs, source selection, and detailed results", async () => {
    const app = setup();
    await app.run("loadNormalData()");
    app.element("page").dataset.mode = "expert";
    app.run("runCalculation()");
    assert.equal(app.run("readCalculationInputs().battery"), 99);
    assert.equal(app.run("readCalculationInputs().distance"), 1);
    assert.equal(app.run("getConsumption().source"), "settings");
    assert.match(app.element("result").innerHTML, /row_full_charge/);
    assert.match(app.element("result").innerHTML, /note_break_even/);
    app.element("page").dataset.mode = "normal";
    assert.equal(app.run("getConsumption().source"), "car");
    assert.equal(app.run("readCalculationInputs().battery"), 20);
});

test("expert mode initializes automatic data on first use", async () => {
    const app = setup();
    app.element("page").dataset.mode = "expert";
    await app.run("initializeExpertData()");
    assert.equal(app.element("battery").value, 20);
    assert.equal(app.element("distance").value, "100.0");
    assert.equal(app.run("expertInitialized"), true);
});

for (const vehicle of [{ stateOfCharge: null }, { electricRangeKm: 0 }, { fuelLevelPercent: 0 }, { fuelRangeKm: null }, { parkingPosition: null }]) {
    test(`normal mode blocks missing vehicle data: ${JSON.stringify(vehicle)}`, async () => {
        const app = setup({ vehicle });
        await app.run("loadNormalData()");
        assert.equal(app.element("result").hidden, true);
        assert.equal(app.element("normal-status").className, "hint error");
        assert.equal(app.run("normalData"), null);
    });
}

test("route failure does not fall back to manual distance", async () => {
    const app = setup({ routeFails: true });
    await app.run("loadNormalData()");
    assert.equal(app.element("result").hidden, true);
    assert.equal(app.element("normal-status").className, "hint error");
});

test("refresh clears stale results and failed refresh cannot reuse old data", async () => {
    const app = setup();
    await app.run("loadNormalData()");
    assert.equal(app.element("result").hidden, false);
    app.run('fetchVehicle = async () => { throw new Error("offline"); }');
    await app.run("loadNormalData(true)");
    assert.equal(app.element("result").hidden, true);
    assert.equal(app.run("normalData"), null);
    assert.equal(app.element("normal-status").textContent, "offline");
    assert.equal(app.element("refresh-normal").disabled, false);
});

test("empty or invalid prices clear the previous recommendation; zero prices are valid", async () => {
    const app = setup();
    await app.run("loadNormalData()");
    app.element("elecPrice").value = "";
    app.run("runCalculation(false)");
    assert.equal(app.element("result").hidden, true);
    app.element("elecPrice").value = "0";
    app.run("runCalculation(false)");
    assert.equal(app.element("result").hidden, false);
});

test("enough range and expensive charging omit the charge target", async () => {
    const enough = setup({ vehicle: { stateOfCharge: 90, electricRangeKm: 150 } });
    await enough.run("loadNormalData()");
    assert.match(enough.element("result").innerHTML, /verdict_no_charge_enough/);
    assert.doesNotMatch(enough.element("result").innerHTML, /calc_charge_to/);
    const expensive = setup();
    await expensive.run("loadNormalData()");
    expensive.element("elecPrice").value = "1000";
    expensive.run("runCalculation()");
    assert.match(expensive.element("result").innerHTML, /verdict_fuel_better/);
    assert.doesNotMatch(expensive.element("result").innerHTML, /calc_charge_to/);
});