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
const parkingFeePerHourInput = document.getElementById("parkingFeePerHour");
const parkingConvenienceFeeInput = document.getElementById("parkingConvenienceFee");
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
parkingFeePerHourInput.value = current.parkingFeePerHour ?? "";
parkingConvenienceFeeInput.value = current.parkingConvenienceFee ?? "";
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
        parkingFeePerHour: parkingFeePerHourInput.value,
        parkingConvenienceFee: parkingConvenienceFeeInput.value,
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
    if ([fuelPriceInput, maxChargeKwInput, parkingFeePerHourInput, parkingConvenienceFeeInput].some((input) =>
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

const consumptionDataStatus = document.getElementById("consumption-data-status");
function renderConsumptionDataStatus() {
    try {
        const readings = loadConsumptionReadings();
        consumptionDataStatus.classList.remove("error");
        consumptionDataStatus.textContent = t(readings.length ? "consumption_history_count" : "consumption_history_empty", { count: readings.length });
    } catch {
        consumptionDataStatus.classList.add("error");
        consumptionDataStatus.textContent = t("consumption_load_failed");
    }
}
renderConsumptionDataStatus();

document.getElementById("export-consumption").addEventListener("click", () => {
    let url;
    try {
        const readings = loadConsumptionReadings();
        const savedTrips = localStorage.getItem("myskodabb.tripStatistics.v1");
        if (savedTrips !== null) TripStatistics.deserializeTrips(savedTrips);
        const data = { version: 1, exportedAt: new Date().toISOString(), readings,
            tripStatistics: savedTrips === null ? null : JSON.parse(savedTrips) };
        url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `myskodabb-consumption-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        showStatus(t("consumption_exported"), "ok");
    } catch {
        showStatus(t("consumption_export_failed"), "error");
    } finally {
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
});

document.getElementById("clear-consumption").addEventListener("click", () => {
    try {
        localStorage.removeItem(SKODA_CONSUMPTION_KEY);
        renderConsumptionDataStatus();
        showStatus(t("consumption_cleared"), "ok");
    } catch {
        showStatus(t("consumption_clear_failed"), "error");
    }
});

function idbRequest(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function dumpIndexedDb() {
    if (!indexedDB.databases) return [];
    const dumps = [];
    for (const info of await indexedDB.databases()) {
        const db = await idbRequest(indexedDB.open(info.name));
        try {
            const stores = [];
            for (const name of db.objectStoreNames) {
                const tx = db.transaction(name, "readonly");
                const store = tx.objectStore(name);
                const keys = await idbRequest(store.getAllKeys());
                const values = await idbRequest(store.getAll());
                stores.push({
                    name,
                    keyPath: store.keyPath,
                    autoIncrement: store.autoIncrement,
                    indexes: [...store.indexNames].map((indexName) => {
                        const index = store.index(indexName);
                        return { name: indexName, keyPath: index.keyPath, unique: index.unique, multiEntry: index.multiEntry };
                    }),
                    entries: keys.map((key, i) => ({ key, value: values[i] }))
                });
            }
            dumps.push({ name: db.name, version: db.version, stores });
        } finally {
            db.close();
        }
    }
    return dumps;
}

async function restoreIndexedDb(dumps) {
    if (indexedDB.databases) {
        for (const info of await indexedDB.databases()) {
            await new Promise((resolve, reject) => {
                const request = indexedDB.deleteDatabase(info.name);
                request.onsuccess = resolve;
                request.onerror = () => reject(request.error);
                request.onblocked = () => reject(new Error("IndexedDB blocked"));
            });
        }
    }
    for (const dump of dumps) {
        const request = indexedDB.open(dump.name, dump.version);
        request.onupgradeneeded = () => {
            for (const s of dump.stores) {
                const options = { autoIncrement: s.autoIncrement };
                if (s.keyPath !== null) options.keyPath = s.keyPath;
                const store = request.result.createObjectStore(s.name, options);
                for (const index of s.indexes) {
                    store.createIndex(index.name, index.keyPath, { unique: index.unique, multiEntry: index.multiEntry });
                }
            }
        };
        const db = await idbRequest(request);
        try {
            for (const s of dump.stores) {
                const tx = db.transaction(s.name, "readwrite");
                const store = tx.objectStore(s.name);
                for (const entry of s.entries) {
                    if (store.keyPath !== null) store.put(entry.value);
                    else store.put(entry.value, entry.key);
                }
                await new Promise((resolve, reject) => {
                    tx.oncomplete = resolve;
                    tx.onerror = tx.onabort = () => reject(tx.error);
                });
            }
        } finally {
            db.close();
        }
    }
}

document.getElementById("export-all").addEventListener("click", async () => {
    let url;
    try {
        const localStorageData = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            localStorageData[key] = localStorage.getItem(key);
        }
        const data = {
            app: "myskodabb-backup",
            version: 1,
            exportedAt: new Date().toISOString(),
            localStorage: localStorageData,
            indexedDB: await dumpIndexedDb()
        };
        url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `myskodabb-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        showStatus(t("backup_exported"), "ok");
    } catch {
        showStatus(t("backup_export_failed"), "error");
    } finally {
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
});

const importAllFile = document.getElementById("import-all-file");
document.getElementById("import-all").addEventListener("click", () => importAllFile.click());
importAllFile.addEventListener("change", async () => {
    const file = importAllFile.files[0];
    importAllFile.value = "";
    if (!file) return;
    let data;
    try {
        data = JSON.parse(await file.text());
        const valid = data && data.app === "myskodabb-backup" && data.version === 1
            && data.localStorage && typeof data.localStorage === "object" && Array.isArray(data.indexedDB)
            && Object.values(data.localStorage).every((value) => typeof value === "string");
        if (!valid) throw new Error("invalid");
    } catch {
        showStatus(t("backup_import_failed"), "error");
        return;
    }
    if (!window.confirm(t("backup_import_confirm"))) return;
    try {
        await restoreIndexedDb(data.indexedDB);
        localStorage.clear();
        for (const [key, value] of Object.entries(data.localStorage)) localStorage.setItem(key, value);
        window.location.reload();
    } catch {
        showStatus(t("backup_import_failed"), "error");
    }
});
