const settingsForm = document.getElementById("settings-form");
const apiKeyInput = document.getElementById("apiKey");
const vinInput = document.getElementById("vin");
const homeAddressInput = document.getElementById("homeAddress");
const batteryKwhInput = document.getElementById("batteryKwh");
const fuelLitresPer100KmInput = document.getElementById("fuelLitresPer100Km");
const fuelTankLitresInput = document.getElementById("fuelTankLitres");
const evKwhPer100KmInput = document.getElementById("evKwhPer100Km");
const fuelPriceInput = document.getElementById("fuelPrice");
const maxChargeKwInput = document.getElementById("maxChargeKw");
const languageInput = document.getElementById("language");
const currencyInput = document.getElementById("currency");
const statusBox = document.getElementById("settings-status");

function populateSelect(select, options, selected) {
    select.textContent = "";
    for (const option of options) {
        const el = document.createElement("option");
        el.value = option.code;
        el.textContent = `${option.name} (${option.code})`;
        el.selected = option.code === selected;
        select.appendChild(el);
    }
}

const current = loadSkodaSettings();
apiKeyInput.value = current.apiKey;
vinInput.value = current.vin;
homeAddressInput.value = current.homeAddress;
batteryKwhInput.value = current.batteryKwh;
fuelLitresPer100KmInput.value = current.fuelLitresPer100Km;
fuelTankLitresInput.value = current.fuelTankLitres;
evKwhPer100KmInput.value = current.evKwhPer100Km;
fuelPriceInput.value = current.fuelPrice ?? "";
maxChargeKwInput.value = current.maxChargeKw ?? "";
populateSelect(languageInput, SUPPORTED_LANGUAGES, current.language);
populateSelect(currencyInput, SUPPORTED_CURRENCIES, current.currency);

const themeInput = document.getElementById("theme");
for (const theme of SKODA_THEMES) {
    const el = document.createElement("option");
    el.value = theme;
    el.textContent = t(`theme_${theme}`);
    el.selected = theme === loadTheme();
    themeInput.appendChild(el);
}
// A téma azonnal érvényesül, mentés nélkül is.
themeInput.addEventListener("change", () => saveTheme(themeInput.value));

function renderFuelPriceLabel() {
    document.getElementById("settings-fuel-price-label").textContent = t("label_fuelPrice", { unit: `${currencyInput.value}/l` });
}

(() => {
    const envSwitch = document.getElementById("env-switch");
    if (!envSwitch) return;

    const testMatch = location.pathname.match(/^(.*?\/)test(\/|$)/);
    const isBeta = Boolean(testMatch);
    const base = isBeta ? testMatch[1] : location.pathname.replace(/[^/]*$/, "");

    envSwitch.href = isBeta ? base : base + "test/";
    envSwitch.classList.toggle("is-beta", isBeta);
    envSwitch.textContent = t(isBeta ? "env_stable" : "env_beta");
})();
currencyInput.addEventListener("change", renderFuelPriceLabel);
renderFuelPriceLabel();

function renderGoodToKnow() {
    document.getElementById("good-to-know-1").innerHTML =
        t("good_to_know_1", { link: '<a href="https://go.skoda.eu/api-keys">go.skoda.eu/api-keys</a>' });
    document.getElementById("good-to-know-2").innerHTML =
        t("good_to_know_2", { code: "<code>X-API-Key-Expires-At</code>" });
    document.getElementById("good-to-know-4").innerHTML =
        t("good_to_know_4", { code: "<code>skoda-api-proxy.satanadam.workers.dev</code>" });
    document.getElementById("docs-note").innerHTML =
        t("docs_note", { link: '<a href="https://public.api.connect.skoda-auto.cz/docs">MyŠkoda Public API</a>' });
}
renderGoodToKnow();

function showStatus(message, kind) {
    statusBox.hidden = false;
    statusBox.className = `result ${kind === "error" ? "fuel" : "charge"}`;
    statusBox.textContent = "";
    const p = document.createElement("p");
    p.className = kind === "error" ? "error" : "verdict";
    p.textContent = message;
    statusBox.appendChild(p);
}

function currentFormValues() {
    return {
        apiKey: apiKeyInput.value,
        vin: vinInput.value,
        homeAddress: homeAddressInput.value,
        batteryKwh: batteryKwhInput.value,
        fuelLitresPer100Km: fuelLitresPer100KmInput.value,
        fuelTankLitres: fuelTankLitresInput.value,
        evKwhPer100Km: evKwhPer100KmInput.value,
        fuelPrice: fuelPriceInput.value,
        maxChargeKw: maxChargeKwInput.value,
        language: languageInput.value,
        currency: currencyInput.value,
        chargerTypes: loadSkodaSettings().chargerTypes,
        chargerCounties: loadSkodaSettings().chargerCounties
    };
}

settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const vin = vinInput.value.trim().toUpperCase();
    if (vin && !isValidVin(vin)) {
        showStatus(t("vin_invalid"), "error");
        return;
    }
    const consumptionValues = [batteryKwhInput, fuelLitresPer100KmInput, fuelTankLitresInput, evKwhPer100KmInput];
    if (consumptionValues.some((input) => !Number.isFinite(Number(input.value)) || Number(input.value) <= 0)) {
        showStatus(t("consumption_values_invalid"), "error");
        return;
    }
    if ([fuelPriceInput, maxChargeKwInput].some((input) =>
        input.value !== "" && (!Number.isFinite(Number(input.value)) || Number(input.value) < 0))) {
        showStatus(t("error_invalid_inputs"), "error");
        return;
    }

    const languageChanged = current.language !== languageInput.value;
    saveSkodaSettings({ ...currentFormValues(), vin });
    vinInput.value = vin;

    // A nyelvváltás minden oldalon lévő fordítást csak újratöltéskor frissíti.
    if (languageChanged) {
        window.location.reload();
        return;
    }
    showStatus(t("settings_saved"), "ok");
});

document.getElementById("test-btn").addEventListener("click", async () => {
    saveSkodaSettings(currentFormValues());
    showStatus(t("test_in_progress"), "ok");
    try {
        const { stateOfCharge, keyExpiresAt } = await fetchBatteryPercentage({ forceRefresh: true });
        const expiry = keyExpiresAt ? t("test_key_expiry", { expiry: keyExpiresAt }) : "";
        showStatus(t("test_success", { soc: stateOfCharge, expiry }), "ok");
    } catch (error) {
        showStatus(error.message, "error");
    }
});

document.getElementById("clear-btn").addEventListener("click", () => {
    clearSkodaSettings();
    apiKeyInput.value = "";
    vinInput.value = "";
    homeAddressInput.value = "";
    fuelPriceInput.value = "";
    showStatus(t("settings_cleared"), "ok");
});
