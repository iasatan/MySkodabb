const vehicleHint = document.getElementById("vehicle-hint");
const vehicleCards = document.getElementById("vehicle-cards");
const refreshVehicleBtn = document.getElementById("refresh-vehicle");
const mapPanel = document.getElementById("map-panel");
const mapFrame = document.getElementById("map-frame");
const mapLink = document.getElementById("map-link");
const googleMapLink = document.getElementById("google-map-link");
const appleMapLink = document.getElementById("apple-map-link");

function timeFormat() {
    return new Intl.DateTimeFormat(getLocale(), { hour: "2-digit", minute: "2-digit" });
}
function numberFormat() {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 0 });
}
const LOCK_LABELS = { YES: "lock_yes", NO: "lock_no" };
const CHARGING_LABELS = {
    CHARGING: "charging_charging",
    CONNECT_CABLE: "charging_connect_cable",
    READY_FOR_CHARGING: "charging_ready_for_charging",
    CONSERVING: "charging_conserving",
    ERROR: "charging_error"
};

function addCard(title, value) {
    if (value === null || value === undefined || value === "") {
        return;
    }
    const card = document.createElement("article");
    card.className = "card";
    const heading = document.createElement("h2");
    heading.textContent = value;
    const label = document.createElement("p");
    label.textContent = title;
    card.append(heading, label);
    vehicleCards.appendChild(card);
}

function renderMap({ latitude, longitude }) {
    const delta = 0.003;
    const bbox = [longitude - delta, latitude - delta, longitude + delta, latitude + delta].join("%2C");
    mapFrame.src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude}%2C${longitude}`;
    mapLink.href = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
    googleMapLink.href = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
    appleMapLink.href = `https://maps.apple.com/?ll=${latitude},${longitude}`;
    mapPanel.hidden = false;
}

function vehicleDataSource(meta) {
    if (meta.stale) return t("source_stale");
    if (meta.demo) return t("source_demo");
    if (meta.fromCache) return t("source_cache");
    return t("source_fresh");
}

function staleVehicleNotice(meta) {
    return meta.stale ? t("hint_stale", { reason: meta.staleReason }) : "";
}

function render(summary, meta) {
    vehicleCards.textContent = "";
    mapPanel.hidden = true;
    const number = numberFormat();

    addCard(t("card_name"), summary.name);
    addCard(t("card_plate"), summary.licensePlate);
    addCard(t("card_soc"), summary.stateOfCharge === null ? null : `${summary.stateOfCharge}%`);
    addCard(t("card_ev_range"), summary.electricRangeKm === null ? null : `${number.format(summary.electricRangeKm)} km`);
    addCard(t("card_fuel_level"), summary.fuelLevelPercent === null ? null : `${summary.fuelLevelPercent}%`);
    addCard(t("card_fuel_range"), summary.fuelRangeKm === null ? null : `${number.format(summary.fuelRangeKm)} km`);
    addCard(t("card_odometer"), summary.odometerKm === null ? null : `${number.format(summary.odometerKm)} km`);
    addCard(t("card_doors"), LOCK_LABELS[summary.doorsLocked] ? t(LOCK_LABELS[summary.doorsLocked]) : summary.doorsLocked);
    addCard(t("card_charging_state"), CHARGING_LABELS[summary.chargingState] ? t(CHARGING_LABELS[summary.chargingState]) : summary.chargingState);
    addCard(t("card_charge_limit"), summary.targetSoc === null ? null : `${summary.targetSoc}%`);

    if (summary.parkingPosition) {
        renderMap(summary.parkingPosition);
    }

    const source = vehicleDataSource(meta);
    const missing = summary.errors ? t("hint_missing", { errors: summary.errors }) : "";
    vehicleHint.className = "hint";
    vehicleHint.textContent = t("hint_data", { source, time: timeFormat().format(meta.fetchedAt) }) + missing
        + staleVehicleNotice(meta);
    if (meta.consumptionStorageError) {
        vehicleHint.classList.add("error");
        vehicleHint.textContent += ` ${t(meta.consumptionStorageError)}`;
    }
}

async function loadVehicle(forceRefresh) {
    refreshVehicleBtn.disabled = true;
    vehicleHint.className = "hint";
    vehicleHint.textContent = t("loading");
    try {
        const result = await fetchVehicle({ forceRefresh, allowStale: true });
        render(summarizeVehicle(result.data), result);
    } catch (error) {
        vehicleCards.textContent = "";
        mapPanel.hidden = true;
        vehicleHint.className = "hint error";
        vehicleHint.textContent = error.message;
    } finally {
        refreshVehicleBtn.disabled = false;
    }
}

refreshVehicleBtn.addEventListener("click", () => loadVehicle(true));
window.addEventListener("DOMContentLoaded", () => {
    loadVehicle(false);
});
