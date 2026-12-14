const tripSettings = loadSkodaSettings();
const tripEl = Object.fromEntries(["origin", "destination", "distance", "round", "speed", "temperature", "precondition", "precondition-source", "target-temperature", "battery", "fuel-price", "elec-price"]
    .map(name => [name, document.getElementById(`trip-${name}`)]));
const tripForm = document.getElementById("trip-form");
const tripStatus = document.getElementById("trip-status");
const tripConsumptionHint = document.getElementById("trip-consumption");
const tripResults = document.getElementById("trip-results");
let tripSpeedEdited = false;
let tripCachedRoute = null;
let tripCalculated = false;
let tripCalculationId = 0;

document.getElementById("trip-fuel-price-label").textContent = t("label_fuelPrice", { unit: getCurrencyUnit("fuel") });
document.getElementById("trip-elec-price-label").textContent = t("label_elecPrice", { unit: getCurrencyUnit("elec") });
tripEl.temperature.value = TripPlanner.typicalTemperature(new Date());
if (tripSettings.fuelPrice !== null) tripEl["fuel-price"].value = tripSettings.fuelPrice;

function tripNumber(value) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 }).format(value);
}

function tripMoney(value) {
    return new Intl.NumberFormat(getLocale(), { style: "currency", currency: currentCurrency(), maximumFractionDigits: 0 }).format(value);
}

function tripHistory() {
    try {
        const saved = localStorage.getItem("myskodabb.tripStatistics.v1");
        return saved === null ? [] : TripStatistics.deserializeTrips(saved).trips;
    } catch {
        return [];
    }
}

async function tripJson(url) {
    const response = await fetch(url, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(t("route_failed"));
    return response.json();
}

async function tripGeocode(address, notFoundKey) {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", address);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");
    const locations = await tripJson(url);
    const position = { latitude: Number(locations[0]?.lat ?? Number.NaN), longitude: Number(locations[0]?.lon ?? Number.NaN) };
    if (!Number.isFinite(position.latitude) || !Number.isFinite(position.longitude)) throw new Error(t(notFoundKey));
    return position;
}

async function tripOrigin() {
    const typed = tripEl.origin.value.trim();
    if (typed) return tripGeocode(typed, "trip_origin_missing");
    if (!isDemoMode(tripSettings)) {
        try {
            const vehicle = await fetchVehicle({ cachedOnly: true });
            const position = summarizeVehicle(vehicle.data).parkingPosition;
            if (position && Number.isFinite(position.latitude) && Number.isFinite(position.longitude)) return position;
        } catch {}
    }
    if (tripSettings.homeAddress) return tripGeocode(tripSettings.homeAddress, "trip_origin_missing");
    throw new Error(t("trip_origin_missing"));
}

async function tripRoute() {
    const [origin, destination] = [await tripOrigin(), await tripGeocode(tripEl.destination.value.trim(), "trip_destination_not_found")];
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=false&alternatives=true`;
    const route = await tripJson(url);
    if (route.code !== "Ok" || !route.routes?.length) throw new Error(t("route_not_found"));
    const shortest = route.routes.reduce((best, current) => current.distance < best.distance ? current : best);
    const distance = shortest.distance / 1000;
    const speed = shortest.duration > 0 ? distance / (shortest.duration / 3600) : Number.NaN;
    return { distance, speed };
}

function tripRow(label, value) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    row.append(term, description);
    return row;
}

function tripScenario(titleKey, scenario, totalDistance) {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = t(titleKey);
    if (!scenario) {
        const warning = document.createElement("p");
        warning.className = "hint error";
        warning.textContent = t("trip_precondition_insufficient");
        section.append(heading, warning);
        return section;
    }
    const list = document.createElement("dl");
    list.className = "charger-metrics";
    list.append(
        tripRow(t("trip_electric_km"), `${tripNumber(scenario.electricKm)} km (${tripNumber(scenario.electricKwh)} kWh)`),
        tripRow(t("trip_battery_used"), `${tripNumber(scenario.batteryKwhUsed)} kWh`),
        tripRow(t("trip_fuel_km"), `${tripNumber(scenario.fuelKm)} km (${tripNumber(scenario.fuelLitres)} l)`),
        tripRow(t("trip_fuel_cost"), tripMoney(scenario.fuelCost)),
        tripRow(t("trip_charge_cost"), `${tripMoney(scenario.energyCost)}${scenario.chargeKwh ? ` (${tripNumber(scenario.chargeKwh)} kWh)` : ""}`),
        tripRow(t("trip_total_cost"), tripMoney(scenario.totalCost)),
        tripRow(t("trip_cost_per_km"), tripMoney(totalDistance ? scenario.totalCost / totalDistance : 0))
    );
    section.append(heading, list);
    return section;
}

function tripRender(plan, speed) {
    const summary = document.createElement("dl");
    summary.className = "charger-metrics";
    const energy = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 2 }).format(plan.preconditioning.kwh);
    const preconditionLabel = plan.preconditioning.source === "battery" ? "trip_precondition_battery_result" : "trip_precondition_grid_result";
    const preconditionValue = plan.preconditioning.source === "battery"
        ? `${energy} kWh` : `${tripMoney(plan.preconditioning.cost)} (${energy} kWh)`;
    summary.append(
        tripRow(t("trip_total_distance"), `${tripNumber(plan.totalDistance)} km`),
        tripRow(t("trip_duration"), `${tripNumber(plan.totalDistance / speed * 60)} min`),
        tripRow(t(preconditionLabel), preconditionValue),
        tripRow(t("trip_electric_rate"), `${tripNumber(plan.electricRate)} kWh/100 km`),
        tripRow(t("trip_arrival"), plan.arrivalBattery === null ? t("trip_unavailable") : `${tripNumber(plan.arrivalBattery)}%`),
        tripRow(t("trip_all_fuel"), plan.allFuelCost === null ? t("trip_unavailable") : tripMoney(plan.allFuelCost)),
        tripRow(t("trip_all_electric"), tripMoney(plan.allElectric.cost) + (plan.allElectric.exceedsBattery ? ` (${t("trip_all_electric_over")})` : ""))
    );
    tripResults.replaceChildren(summary,
        tripScenario("trip_scenario_now", plan.withoutCharging, plan.totalDistance),
        tripScenario("trip_scenario_full", plan.withCharging, plan.totalDistance));
}

async function tripCalculate(reuseRoute = false) {
    const calculationId = ++tripCalculationId;
    tripResults.replaceChildren();
    tripCalculated = false;
    tripConsumptionHint.textContent = "";
    tripStatus.className = "hint";
    const destination = tripEl.destination.value.trim();
    let distance = Number(tripEl.distance.value);
    try {
        if (destination) {
            const routeKey = JSON.stringify([tripEl.origin.value.trim(), destination]);
            let route = reuseRoute && tripCachedRoute?.key === routeKey ? tripCachedRoute.route : null;
            if (!route) {
                tripStatus.textContent = t("trip_calculating");
                route = await tripRoute();
                if (calculationId !== tripCalculationId) return;
                tripCachedRoute = { key: routeKey, route };
            }
            distance = Math.round(route.distance * 10) / 10;
            tripEl.distance.value = distance;
            if (!tripSpeedEdited && Number.isFinite(route.speed) && route.speed > 0) tripEl.speed.value = Math.round(route.speed);
            tripStatus.textContent = t("trip_route_result", { distance: tripNumber(distance), speed: tripNumber(Number(tripEl.speed.value)) });
        } else tripStatus.textContent = "";
        if (tripEl.distance.value === "" || !(distance >= 0)) throw new Error(t("trip_invalid"));
        const speed = Number(tripEl.speed.value);
        const temperature = Number(tripEl.temperature.value);
        if (tripEl.temperature.value === "" || tripEl.battery.value === "" || !(speed > 0) ||
            (tripEl.precondition.checked && tripEl["target-temperature"].value === "")) throw new Error(t("trip_invalid"));
        const consumption = TripPlanner.estimateTripConsumption(tripHistory(), { speed, temperature }, tripSettings);
        const plan = TripPlanner.planTrip({
            distance, roundTrip: tripEl.round.checked, battery: Number(tripEl.battery.value), batteryKwh: tripSettings.batteryKwh,
            consumption, elecPrice: Number(tripEl["elec-price"].value), fuelPrice: Number(tripEl["fuel-price"].value),
            preconditioning: tripEl.precondition.checked
                ? { outside: temperature, target: Number(tripEl["target-temperature"].value), source: tripEl["precondition-source"].value } : null
        });
        const rates = { ev: tripNumber(consumption.evKwhPer100Km), fuel: tripNumber(consumption.fuelLitresPer100Km) };
        tripConsumptionHint.textContent = consumption.source === "history"
            ? t("trip_consumption_history", { ...rates, evCount: consumption.electric?.count ?? 0, fuelCount: consumption.fuel?.count ?? 0 })
            : t("trip_consumption_settings", rates);
        tripRender(plan, speed);
        tripCalculated = true;
    } catch (error) {
        if (calculationId !== tripCalculationId) return;
        tripStatus.className = "hint error";
        tripStatus.textContent = error.message === "input" ? t("trip_invalid") : error.message;
    }
}

tripForm.addEventListener("submit", event => {
    event.preventDefault();
    tripCalculate();
});

tripEl["precondition-source"].addEventListener("change", () => {
    if (tripCalculated) void tripCalculate(true);
});

tripEl.speed.addEventListener("input", () => {
    tripSpeedEdited = true;
    if (!tripCalculated) return;
    if (Number(tripEl.speed.value) > 0) void tripCalculate(true);
    else {
        tripResults.replaceChildren();
        tripConsumptionHint.textContent = "";
        tripStatus.className = "hint error";
        tripStatus.textContent = t("trip_invalid");
    }
});
for (const field of [tripEl.origin, tripEl.destination]) {
    field.addEventListener("input", () => {
        tripSpeedEdited = false;
        tripCachedRoute = null;
        tripCalculated = false;
        tripCalculationId++;
    });
}

(async () => {
    if (isDemoMode(tripSettings)) return;
    try {
        const vehicle = await fetchVehicle({ cachedOnly: true });
        const soc = summarizeVehicle(vehicle.data).stateOfCharge;
        if (Number.isFinite(soc) && soc >= 0 && soc <= 100) tripEl.battery.value = Math.round(soc);
    } catch {}
})();
