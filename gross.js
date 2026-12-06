const grossForm = document.getElementById("gross-form");
const grossInputs = Object.fromEntries(["price", "hours", "minutes", "start", "parking", "free", "chargerKw", "carKw"]
    .map(id => [id, document.getElementById(`gross-${id}`)]));
const grossResult = document.getElementById("gross-result");
const grossParkingHint = document.getElementById("gross-parking-hint");
const grossCarHint = document.getElementById("gross-car-hint");

const grossSettings = loadSkodaSettings();
const grossParams = new URLSearchParams(location.search);
grossInputs.carKw.value = grossSettings.maxChargeKw ?? "";
grossInputs.parking.value = grossSettings.parkingFeePerHour ?? "";
for (const [param, key] of [["price", "price"], ["chargerKw", "chargerKw"], ["start", "start"], ["parking", "parking"]]) {
    if (grossParams.has(param) && grossParams.get(param) !== "") grossInputs[key].value = grossParams.get(param);
}
grossCarHint.textContent = grossSettings.maxChargeKw ? "" : t("gross_car_missing");

function grossMoney(value) {
    return new Intl.NumberFormat(getLocale(), { style: "currency", currency: currentCurrency(), maximumFractionDigits: 2 }).format(value);
}

function grossNum(value, digits = 1) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(value);
}

function grossValue(input) {
    return input.value === "" ? 0 : Number(input.value);
}

function grossPersist(key, input, hint) {
    // Az új érték a Beállításokba is bekerül, hogy legközelebb előre ki legyen töltve.
    const value = input.value === "" ? null : Number(input.value);
    if (value === null || !Number.isFinite(value) || value < 0 || (key === "maxChargeKw" && value === 0)) return;
    if (loadSkodaSettings()[key] === value) return;
    saveSkodaSettings({ ...loadSkodaSettings(), [key]: value }, { preserveChargerCache: true });
    hint.textContent = t("gross_saved");
}

grossInputs.parking.addEventListener("change", () => grossPersist("parkingFeePerHour", grossInputs.parking, grossParkingHint));
grossInputs.carKw.addEventListener("change", () => grossPersist("maxChargeKw", grossInputs.carKw, grossCarHint));

grossForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = Object.fromEntries(Object.entries(grossInputs).map(([key, input]) => [key, grossValue(input)]));
    const invalid = Object.values(grossInputs).some(input => input.value !== "" && !(Number(input.value) >= 0));
    const hours = values.hours + values.minutes / 60;
    grossResult.hidden = false;
    grossResult.replaceChildren();
    const result = GrossPrice.calculate({ pricePerKwh: values.price, hours, startFee: values.start,
        parkingPerHour: values.parking, freeParkingHours: values.free, carKw: values.carKw, chargerKw: values.chargerKw });
    const message = (text, className) => {
        const paragraph = document.createElement("p");
        paragraph.className = className;
        paragraph.textContent = text;
        grossResult.className = "result fuel";
        grossResult.append(paragraph);
    };
    if (invalid) return message(t("error_invalid_inputs"), "error");
    if (!result.powerKw) return message(t("gross_no_power"), "error");
    if (!(hours > 0)) return message(t("gross_no_time"), "error");
    grossResult.className = "result charge";
    const verdict = document.createElement("p");
    verdict.className = "verdict";
    verdict.textContent = t("gross_verdict", { price: grossMoney(result.grossPerKwh) });
    const list = document.createElement("ul");
    for (const [key, value] of [
        ["gross_power", `${grossNum(result.powerKw)} kW`],
        ["gross_energy", `${grossNum(result.kwh, 2)} kWh`],
        ["gross_energy_cost", grossMoney(result.energyCost)],
        ["gross_start_cost", grossMoney(result.startFee)],
        ["gross_parking_cost", grossMoney(result.parkingCost)],
        ["gross_total", grossMoney(result.total)]
    ]) {
        const item = document.createElement("li");
        item.textContent = `${t(key)}: ${value}`;
        list.append(item);
    }
    grossResult.append(verdict, list);
});
