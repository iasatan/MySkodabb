const RELATIVE_STORAGE_KEY = "myskodabb.relative.v1";
const RELATIVE_CHARGING_EFFICIENCY = 0.9;
const RELATIVE_VOLTAGE_PER_PHASE = 230;

const relForm = document.getElementById("rel-form");
const relAddress = document.getElementById("rel-address");
const relDistance = document.getElementById("rel-distance");
const relRoundTrip = document.getElementById("rel-round-trip");
const relHours = document.getElementById("rel-hours");
const relMinutes = document.getElementById("rel-minutes");
const relAmps = document.getElementById("rel-amps");
const relPhases = document.getElementById("rel-phases");
const relRouteBtn = document.getElementById("rel-route");
const relRouteHint = document.getElementById("rel-route-hint");
const relSaved = document.getElementById("rel-saved");
const relName = document.getElementById("rel-name");
const relSaveHint = document.getElementById("rel-save-hint");
const relResult = document.getElementById("rel-result");

function relNum(value, digits = 1) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(value);
}

function relFormatDuration(totalMinutes) {
    const rounded = Math.ceil(totalMinutes);
    const hours = Math.floor(rounded / 60);
    const minutes = rounded % 60;
    return hours ? t("rel_duration_hm", { hours, minutes }) : t("rel_duration_m", { minutes });
}

function relSave() {
    try {
        localStorage.setItem(RELATIVE_STORAGE_KEY, JSON.stringify({
            address: relAddress.value,
            roundTrip: relRoundTrip.checked,
            hours: relHours.value,
            minutes: relMinutes.value,
            amps: relAmps.value,
            phases: relPhases.value,
            distance: relDistance.value
        }));
    } catch {}
}

function relLoad() {
    try {
        const saved = JSON.parse(localStorage.getItem(RELATIVE_STORAGE_KEY));
        if (!saved) return;
        relAddress.value = saved.address ?? "";
        relRoundTrip.checked = Boolean(saved.roundTrip);
        if (saved.hours !== undefined) relHours.value = saved.hours;
        if (saved.minutes !== undefined) relMinutes.value = saved.minutes;
        if (saved.amps !== undefined) relAmps.value = saved.amps;
        if (saved.phases) relPhases.value = saved.phases;
        if (saved.distance !== undefined) relDistance.value = saved.distance;
    } catch {}
}

function relCalculate() {
    const distance = Number(relDistance.value);
    const hours = Number(relHours.value);
    const minutes = Number(relMinutes.value);
    const amps = Number(relAmps.value);
    const phases = Number(relPhases.value);
    const valid = [distance, hours, minutes, amps].every(v => Number.isFinite(v) && v >= 0) && amps > 0;
    if (!valid) {
        relResult.hidden = false;
        relResult.className = "result";
        relResult.innerHTML = `<p class="error">${t("rel_invalid")}</p>`;
        return;
    }

    const km = relRoundTrip.checked ? distance * 2 : distance;
    const settings = loadSkodaSettings();
    const tripKwh = km * settings.evKwhPer100Km / 100;
    const powerKw = amps * RELATIVE_VOLTAGE_PER_PHASE * phases / 1000;
    const batteryKw = powerKw * RELATIVE_CHARGING_EFFICIENCY;
    const stayMinutes = hours * 60 + minutes;
    const chargedKwh = batteryKw * stayMinutes / 60;
    const diff = chargedKwh - tripKwh;
    const worth = diff >= 0;

    const lines = [
        t("rel_power", { kw: relNum(powerKw, 2), eff: relNum(batteryKw, 2) }),
        t("rel_trip_energy", { kwh: relNum(tripKwh), km: relNum(km) }),
        t("rel_charged", { kwh: relNum(chargedKwh) })
    ];
    const verdict = worth
        ? t("rel_worth", { kwh: relNum(diff) })
        : t("rel_not_worth", { kwh: relNum(-diff) }) + " " + t("rel_break_even", { time: relFormatDuration(tripKwh / batteryKw * 60) });
    relResult.hidden = false;
    relResult.className = "result";
    relResult.innerHTML = `<p><strong>${verdict}</strong></p>` + lines.map(line => `<p>${line}</p>`).join("");
}

async function relFetchDistance() {
    const address = relAddress.value.trim();
    if (!address) throw new Error(t("rel_address_missing"));
    const vehicleResult = await fetchVehicle();
    const parkingPosition = summarizeVehicle(vehicleResult.data).parkingPosition;
    if (!parkingPosition) throw new Error(t("parking_position_missing"));

    const geocodeUrl = new URL("https://nominatim.openstreetmap.org/search");
    geocodeUrl.searchParams.set("q", address);
    geocodeUrl.searchParams.set("format", "jsonv2");
    geocodeUrl.searchParams.set("limit", "1");
    const geocodeResponse = await fetch(geocodeUrl);
    if (!geocodeResponse.ok) throw new Error(t("rel_geocode_failed"));
    const locations = await geocodeResponse.json();
    if (!locations.length) throw new Error(t("rel_address_not_found"));

    const routeUrl = `https://router.project-osrm.org/route/v1/driving/${parkingPosition.longitude},${parkingPosition.latitude};${locations[0].lon},${locations[0].lat}`;
    const routeResponse = await fetch(`${routeUrl}?overview=false&alternatives=true`);
    if (!routeResponse.ok) throw new Error(t("route_failed"));
    const route = await routeResponse.json();
    if (route.code !== "Ok" || !route.routes?.length) throw new Error(t("route_not_found"));
    return Math.min(...route.routes.map(r => r.distance)) / 1000;
}

relRouteBtn.addEventListener("click", async () => {
    relRouteBtn.disabled = true;
    relRouteHint.className = "hint";
    relRouteHint.textContent = t("rel_fetching");
    try {
        const distance = await relFetchDistance();
        relDistance.value = Math.round(distance * 10) / 10;
        relRouteHint.textContent = t("rel_distance_hint", { distance: relNum(distance) });
        relSave();
        relCalculate();
    } catch (error) {
        relRouteHint.className = "hint error";
        relRouteHint.textContent = error.message;
    } finally {
        relRouteBtn.disabled = false;
    }
});

relForm.addEventListener("submit", (event) => {
    event.preventDefault();
    relSave();
    relCalculate();
});
relForm.addEventListener("input", () => {
    relSave();
    if (!relResult.hidden) relCalculate();
});

relLoad();

const RELATIVES_KEY = "myskodabb.relatives.v1";

function relReadList() {
    try {
        const list = JSON.parse(localStorage.getItem(RELATIVES_KEY));
        return Array.isArray(list) ? list.filter(r => r && typeof r.name === "string") : [];
    } catch {
        return [];
    }
}

function relRenderList(selectedName = "") {
    const list = relReadList();
    relSaved.replaceChildren(new Option(t("rel_saved_none"), ""));
    for (const r of list) relSaved.add(new Option(r.name, r.name));
    relSaved.value = list.some(r => r.name === selectedName) ? selectedName : "";
}

document.getElementById("rel-save").addEventListener("click", () => {
    const name = relName.value.trim();
    relSaveHint.className = "hint";
    if (!name) {
        relSaveHint.className = "hint error";
        relSaveHint.textContent = t("rel_name_missing");
        return;
    }
    const entry = { name, address: relAddress.value.trim(), amps: relAmps.value, phases: relPhases.value };
    const list = relReadList().filter(r => r.name !== name);
    list.push(entry);
    list.sort((a, b) => a.name.localeCompare(b.name, getLocale()));
    try {
        localStorage.setItem(RELATIVES_KEY, JSON.stringify(list));
    } catch {
        relSaveHint.className = "hint error";
        relSaveHint.textContent = t("rel_save_failed");
        return;
    }
    relRenderList(name);
    relSaveHint.textContent = t("rel_saved_done", { name });
});

relSaved.addEventListener("change", () => {
    const entry = relReadList().find(r => r.name === relSaved.value);
    if (!entry) return;
    relName.value = entry.name;
    relAddress.value = entry.address ?? "";
    if (entry.amps !== undefined) relAmps.value = entry.amps;
    if (entry.phases) relPhases.value = entry.phases;
    relRouteHint.textContent = "";
    relSave();
    if (!relResult.hidden) relCalculate();
});

document.getElementById("rel-delete").addEventListener("click", () => {
    if (!relSaved.value) return;
    const name = relSaved.value;
    try {
        localStorage.setItem(RELATIVES_KEY, JSON.stringify(relReadList().filter(r => r.name !== name)));
    } catch {}
    relRenderList();
    relSaveHint.className = "hint";
    relSaveHint.textContent = t("rel_deleted", { name });
});

relRenderList();
