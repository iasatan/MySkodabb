const garageSettings = loadSkodaSettings();
const garageInputs = Object.fromEntries(["rent", "price", "public", "distance", "consumption"]
    .map(name => [name, document.getElementById(`garage-${name}`)]));
const garageChargerHint = document.getElementById("garage-charger-hint");
const garageDistanceHint = document.getElementById("garage-distance-hint");
const garageConsumptionHint = document.getElementById("garage-consumption-hint");
const garageVerdict = document.getElementById("garage-verdict");
const garageMetrics = document.getElementById("garage-metrics");
let garagePublicEdited = false;
let garageConsumptionEdited = false;

garageInputs.consumption.value = garageSettings.evKwhPer100Km;
garageConsumptionHint.textContent = t("garage_consumption_settings");
try {
    const saved = localStorage.getItem("myskodabb.tripStatistics.v1");
    const months = TripStatistics.monthly(TripStatistics.deserializeTrips(saved).trips);
    garageInputs.distance.value = String(Math.round(GarageCalculator.monthlyAverage(months) * 100) / 100);
    garageDistanceHint.textContent = t("garage_distance_source", { count: months.length });
} catch {
    garageDistanceHint.textContent = t("garage_distance_missing");
}

function garageMoney(value) {
    return new Intl.NumberFormat(getLocale(), { style: "currency", currency: "HUF", maximumFractionDigits: 0 }).format(value);
}

function garageRender() {
    garageMetrics.replaceChildren();
    if (Object.values(garageInputs).some(input => input.value === "" || !input.validity.valid)) {
        garageVerdict.textContent = t("garage_required");
        return;
    }
    const result = GarageCalculator.calculate({ rent: Number(garageInputs.rent.value), garagePrice: Number(garageInputs.price.value),
        publicPrice: Number(garageInputs.public.value), distance: Number(garageInputs.distance.value),
        consumption: Number(garageInputs.consumption.value) });
    if (!result) {
        garageVerdict.textContent = t("garage_required");
        return;
    }
    if (result.savings > 0) garageVerdict.textContent = t("garage_worth", { amount: garageMoney(result.savings) });
    else if (result.savings < 0) garageVerdict.textContent = t("garage_not_worth", { amount: garageMoney(-result.savings) });
    else garageVerdict.textContent = t("garage_equal");
    for (const [label, value] of [["garage_energy", `${formatNumber(result.energy)} kWh`],
        ["garage_garage_cost", garageMoney(result.garageCost)], ["garage_public_cost", garageMoney(result.publicCost)]]) {
        const group = document.createElement("div");
        const term = document.createElement("dt");
        const description = document.createElement("dd");
        term.textContent = t(label);
        description.textContent = value;
        group.append(term, description);
        garageMetrics.append(group);
    }
}

document.getElementById("garage-form").addEventListener("submit", event => event.preventDefault());
for (const input of Object.values(garageInputs)) input.addEventListener("input", () => {
    if (input === garageInputs.public) garagePublicEdited = true;
    if (input === garageInputs.consumption) {
        garageConsumptionEdited = true;
        garageConsumptionHint.textContent = "";
    }
    garageRender();
});
garageRender();

async function garageLoadConsumption() {
    if (isDemoMode(garageSettings)) return;
    try {
        const result = await fetchVehicle();
        const consumption = GarageCalculator.carConsumption(summarizeVehicle(result.data), garageSettings.batteryKwh);
        if (consumption === null || garageConsumptionEdited) return;
        garageInputs.consumption.value = String(Math.round(consumption * 100) / 100);
        garageConsumptionHint.textContent = t("garage_consumption_car");
        garageRender();
    } catch {}
}
void garageLoadConsumption();

async function garageJson(url) {
    const response = await fetch(url, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("request failed");
    return response.json();
}

async function garagePosition() {
    const address = garageSettings.homeAddress;
    if (address) {
        try {
            const saved = JSON.parse(localStorage.getItem("myskodabb.chargerHome.v1"));
            if (saved?.address === address && NearbyChargers.validPosition(saved.position)) return { position: saved.position, origin: "garage_origin_home" };
        } catch {}
        const url = new URL("https://nominatim.openstreetmap.org/search");
        url.searchParams.set("q", address);
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("limit", "1");
        const locations = await garageJson(url);
        const position = { latitude: Number(locations[0]?.lat ?? Number.NaN), longitude: Number(locations[0]?.lon ?? Number.NaN) };
        if (NearbyChargers.validPosition(position)) return { position, origin: "garage_origin_home" };
    }
    if (isDemoMode(garageSettings)) throw new Error("position unavailable");
    const vehicle = await fetchVehicle({ cachedOnly: true });
    const position = summarizeVehicle(vehicle.data).parkingPosition;
    if (!NearbyChargers.validPosition(position)) throw new Error("position unavailable");
    return { position, origin: "garage_origin_car" };
}

async function garageCachedCatalog() {
    let cached = null;
    try {
        const stored = await new Promise((resolve, reject) => {
            const request = indexedDB.open("myskodabb-chargers", 1);
            request.onupgradeneeded = () => request.result.createObjectStore("cache");
            request.onerror = () => reject(request.error);
            request.onblocked = () => reject(new Error("database blocked"));
            request.onsuccess = () => {
                const database = request.result;
                const transaction = database.transaction("cache", "readonly");
                const read = transaction.objectStore("cache").get(NearbyChargers.CACHE_KEY);
                transaction.oncomplete = () => { database.close(); resolve(read.result); };
                transaction.onerror = transaction.onabort = () => { database.close(); reject(transaction.error); };
            };
        });
        const compare = (first, second) => (first > second) - (first < second);
        const preferences = JSON.stringify([garageSettings.currency, [...garageSettings.chargerTypes].sort(compare), [...garageSettings.chargerCounties].sort(compare)]);
        if (stored?.preferences === preferences) cached = NearbyChargers.readCache({ getItem: () => stored.serialized });
    } catch {}
    if (!cached) {
        try { cached = NearbyChargers.readCache(localStorage); } catch {}
    }
    return cached?.catalog || null;
}

function garageHufRate(catalog) {
    if (catalog.currency === "HUF") return 1;
    const rate = catalog.ratesFromHuf?.[catalog.currency] ??
        (catalog.fuelCurrency === "HUF" ? catalog.fuelConversionRate : null);
    return Number.isFinite(rate) && rate > 0 ? rate : null;
}

async function garageCatalog() {
    const cached = await garageCachedCatalog();
    if (cached?.pricingAt && garageHufRate(cached)) return cached;
    const catalog = NearbyChargers.normalizeCatalog(await garageJson(`${SKODA_WORKER_BASE_URL}/chargers/map-catalog`));
    return NearbyChargers.mergePricing(catalog, await garageJson(`${SKODA_WORKER_BASE_URL}/chargers/map-catalog/delta`));
}

async function garageLoadCharger() {
    garageChargerHint.textContent = t("garage_charger_loading");
    try {
        const [{ position, origin }, catalog] = await Promise.all([garagePosition(), garageCatalog()]);
        const charger = GarageCalculator.nearestCharger(catalog, position, NearbyChargers);
        if (!charger) throw new Error("charger unavailable");
        const rate = garageHufRate(catalog);
        if (charger.pricePerKwh === null || !rate) {
            garageChargerHint.textContent = t("garage_charger_unknown", { name: charger.name });
            return;
        }
        if (!garagePublicEdited) garageInputs.public.value = String(Math.round(charger.pricePerKwh / rate * 100) / 100);
        garageChargerHint.textContent = t("garage_charger_source", { name: charger.name,
            distance: formatNumber(charger.directKm), origin: t(origin) });
        garageRender();
    } catch {
        garageChargerHint.textContent = t("garage_charger_missing");
    }
}
void garageLoadCharger();