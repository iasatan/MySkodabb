const grossIds = ["price", "minutes", "power", "start", "parking", "free", "carKw", "chargerKw"];
const grossInputs = Object.fromEntries(grossIds.map(id => [id, document.getElementById(`gross-${id}`)]));
const grossMetrics = document.getElementById("gross-metrics");
const grossHint = document.getElementById("gross-hint");

const grossSettings = loadSkodaSettings();
const grossParams = new URLSearchParams(location.search);
const grossUnit = grossSettings.currency;
grossInputs.carKw.value = grossSettings.maxChargeKw ?? "";
grossInputs.parking.value = grossSettings.parkingFeePerHour ?? 0;
for (const [param, key] of [["price", "price"], ["chargerKw", "chargerKw"], ["start", "start"], ["parking", "parking"]]) {
    if (grossParams.has(param) && grossParams.get(param) !== "") grossInputs[key].value = grossParams.get(param);
}
if (grossParams.get("name")) {
    document.getElementById("gross-charger").textContent = t("gross_charger", { name: grossParams.get("name") });
}
document.getElementById("gross-price-label").textContent = t("gross_price", { unit: `${grossUnit}/kWh` });
document.getElementById("gross-start-label").textContent = t("gross_start", { unit: grossUnit });
document.getElementById("gross-parking-label").textContent = t("gross_parking", { unit: `${grossUnit}/${t("gross_hour")}` });

function grossMoney(value, digits = 0) {
    return `${new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(value)} ${grossUnit}`;
}

function grossNum(value, digits = 1) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(value);
}

function grossValue(input) {
    return input.value === "" ? 0 : Number(input.value);
}

// Az átlagos teljesítmény követi az autó és a töltő korlátját, amíg kézzel át nem írják.
let grossPowerEdited = false;
function grossSuggestPower() {
    if (grossPowerEdited) return;
    const car = grossValue(grossInputs.carKw);
    const charger = grossValue(grossInputs.chargerKw);
    const power = car > 0 && charger > 0 ? Math.min(car, charger) : car || charger;
    grossInputs.power.value = power > 0 ? String(power) : "";
}

function grossPersist(key, input) {
    const value = input.value === "" ? null : Number(input.value);
    if (value === null || !Number.isFinite(value) || value < 0 || (key === "maxChargeKw" && value === 0)) return;
    if (loadSkodaSettings()[key] === value) return;
    saveSkodaSettings({ ...loadSkodaSettings(), [key]: value }, { preserveChargerCache: true });
    grossHint.textContent = t("gross_saved");
}

function grossRender() {
    const invalid = Object.values(grossInputs).some(input => input.value !== "" && !(Number(input.value) >= 0));
    grossMetrics.replaceChildren();
    grossHint.textContent = "";
    if (invalid) { grossHint.textContent = t("error_invalid_inputs"); return; }
    const minutes = grossValue(grossInputs.minutes);
    const result = GrossPrice.calculate({ pricePerKwh: grossValue(grossInputs.price), hours: minutes / 60,
        startFee: grossValue(grossInputs.start), parkingPerHour: grossValue(grossInputs.parking),
        freeParkingHours: grossValue(grossInputs.free), carKw: grossValue(grossInputs.power) });
    if (!result.powerKw) { grossHint.textContent = t("gross_no_power"); return; }
    if (!(minutes > 0)) { grossHint.textContent = t("gross_no_time"); return; }
    for (const [key, value] of [
        ["gross_gross", `${grossMoney(result.grossPerKwh)}/kWh`], ["gross_total", grossMoney(result.total)],
        ["gross_energy", `${grossNum(result.kwh, 1)} kWh`], ["gross_energy_cost", grossMoney(result.energyCost)],
        ["gross_start_cost", grossMoney(result.startFee)], ["gross_parking_cost", grossMoney(result.parkingCost)]
    ]) {
        const group = document.createElement("div");
        const term = document.createElement("dt");
        term.textContent = t(key);
        const description = document.createElement("dd");
        description.textContent = value;
        group.append(term, description);
        grossMetrics.append(group);
    }
}

document.getElementById("gross-form").addEventListener("submit", event => event.preventDefault());
for (const input of Object.values(grossInputs)) input.addEventListener("input", () => {
    if (input === grossInputs.power) grossPowerEdited = true;
    if (input === grossInputs.carKw || input === grossInputs.chargerKw) grossSuggestPower();
    grossRender();
});
// A mentés a Beállításokba csak kézi módosításkor történik, a töltőről előtöltött érték nem íródik felül.
grossInputs.parking.addEventListener("change", () => grossPersist("parkingFeePerHour", grossInputs.parking));
grossInputs.carKw.addEventListener("change", () => grossPersist("maxChargeKw", grossInputs.carKw));
grossSuggestPower();
grossRender();
