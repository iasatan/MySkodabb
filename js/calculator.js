const CHARGING_EFFICIENCY = 0.9;

const form = document.getElementById("calc-form");
const resultBox = document.getElementById("result");
const distanceInput = document.getElementById("distance");
const routeDistanceBtn = document.getElementById("route-distance");
const routeHint = document.getElementById("route-hint");
const consumptionSourceInput = document.getElementById("consumption-source");
const consumptionHint = document.getElementById("consumption-hint");
delete consumptionHint.dataset.i18n;
const calculatorPage = document.querySelector(".calculator-page");
const normalStatus = document.getElementById("normal-status");
const refreshNormalBtn = document.getElementById("refresh-normal");
let normalData = null;
let normalLoading = false;
let expertInitialized = false;

function isNormalMode() {
    return calculatorPage.dataset.mode === "normal";
}

document.querySelectorAll('[name="calculator-mode"]').forEach((input) => {
    input.addEventListener("change", async () => {
        calculatorPage.dataset.mode = input.value;
        if (!isNormalMode() && !expertInitialized) await initializeExpertData();
        if (isNormalMode() && !normalData && !normalLoading) await loadNormalData();
        else runCalculation(false);
    });
});

refreshNormalBtn.addEventListener("click", () => loadNormalData(true));

async function loadNormalData(forceRefresh = false) {
    normalLoading = true;
    normalData = null;
    refreshNormalBtn.disabled = true;
    normalStatus.className = "hint";
    normalStatus.textContent = t("data_fetching");
    ["normal-battery", "normal-distance", "normal-range"].forEach((id) => {
        document.getElementById(id).textContent = "--";
    });
    if (isNormalMode()) resultBox.hidden = true;
    try {
        const result = await fetchVehicle({ forceRefresh });
        const consumption = calculateCarConsumption(result);
        const distance = await fetchRouteDistance(result);
        if (!Number.isFinite(distance) || distance < 0) throw new Error(t("route_failed"));
        normalData = { battery: consumption.stateOfCharge, distance, consumption };
        document.getElementById("normal-battery").textContent = `${num(normalData.battery)}%`;
        document.getElementById("normal-distance").textContent = `${num(distance)} km`;
        document.getElementById("normal-range").textContent = `${num(consumption.electricRangeKm)} km`;
        normalStatus.textContent = t("calc_car_updated", {
            time: new Intl.DateTimeFormat(getLocale(), { dateStyle: "short", timeStyle: "short" }).format(result.fetchedAt)
        }) + ` (${t(result.fromCache ? "source_cache" : "source_fresh")})`;
        if (result.consumptionStorageError) {
            normalStatus.classList.add("error");
            normalStatus.textContent += ` ${t(result.consumptionStorageError)}`;
        }
    } catch (error) {
        normalStatus.className = "hint error";
        normalStatus.textContent = error.message;
    } finally {
        normalLoading = false;
        refreshNormalBtn.disabled = false;
        runCalculation(false);
    }
}

function num(value) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 }).format(value);
}

function initLocalizedLabels() {
    document.getElementById("fuelPrice-label").textContent = t("label_fuelPrice", { unit: getCurrencyUnit("fuel") });
    document.getElementById("elecPrice-label").textContent = t("label_elecPrice", { unit: getCurrencyUnit("elec") });
}
document.addEventListener("DOMContentLoaded", initLocalizedLabels);

function readCalculationInputs() {
    const fuelPrice = Number(document.getElementById("fuelPrice").value || Number.NaN);
    const elecPrice = Number(document.getElementById("elecPrice").value || Number.NaN);
    const battery = isNormalMode() ? normalData?.battery : Number(document.getElementById("battery").value);
    const distance = isNormalMode() ? normalData?.distance : Number(distanceInput.value);
    return { fuelPrice, elecPrice, battery, distance };
}

function runCalculation(showError = true) {
    if (isNormalMode() && (!normalData || normalLoading)) {
        resultBox.hidden = true;
        if (showError && !normalLoading) {
            resultBox.hidden = false;
            resultBox.className = "result";
            resultBox.textContent = t("calc_data_required");
        }
        return;
    }
    const { fuelPrice, elecPrice, battery, distance } = readCalculationInputs();
    const valid =
        [fuelPrice, elecPrice, battery, distance].every((v) => Number.isFinite(v) && v >= 0) &&
        battery <= 100;

    if (!valid) {
        if (!showError) {
            resultBox.hidden = true;
            return;
        }
        resultBox.hidden = false;
        resultBox.className = "result";
        resultBox.innerHTML = `<p class="error">${t("error_invalid_inputs")}</p>`;
        return;
    }

    render(calculate({ fuelPrice, elecPrice, battery, distance, consumption: getConsumption() }));
}

form.addEventListener("submit", (event) => {
    event.preventDefault();
    runCalculation();
});

form.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", () => runCalculation(false));
});

const targetSocInput = document.getElementById("targetSoc");
const setLimitBtn = document.getElementById("set-limit");
const limitHint = document.getElementById("limit-hint");

setLimitBtn.addEventListener("click", async () => {
    setLimitBtn.disabled = true;
    limitHint.className = "hint";
    limitHint.textContent = t("limit_setting");
    try {
        const target = await setChargingLimit(Number(targetSocInput.value));
        limitHint.textContent = t("limit_set_done", { target });
    } catch (error) {
        limitHint.className = "hint error";
        limitHint.textContent = error.message;
    } finally {
        setLimitBtn.disabled = false;
    }
});

const refreshDataBtn = document.getElementById("refresh-data");
const batteryHint = document.getElementById("battery-hint");

async function loadBattery(forceRefresh) {
    refreshDataBtn.disabled = true;
    batteryHint.className = "hint";
    batteryHint.textContent = t("data_fetching");
    try {
        const { stateOfCharge, fetchedAt, fromCache, remainingRequests } = await fetchBatteryPercentage({ forceRefresh });
        document.getElementById("battery").value = Math.round(stateOfCharge);
        const source = fromCache ? t("source_cache") : t("source_fresh");
        const quota = remainingRequests ? t("quota_remaining", { count: remainingRequests }) : "";
        const time = new Intl.DateTimeFormat(getLocale(), { hour: "2-digit", minute: "2-digit" });
        batteryHint.textContent = t("battery_hint", { soc: stateOfCharge, source, time: time.format(fetchedAt), quota });
    } catch (error) {
        batteryHint.className = "hint error";
        batteryHint.textContent = error.message;
    } finally {
        refreshDataBtn.disabled = false;
    }
}

refreshDataBtn.addEventListener("click", () => loadBattery(true));
async function initializeExpertData() {
    expertInitialized = true;
    await loadBattery(false);
    if (consumptionSourceInput.value === "car") await loadCarConsumption();
    await loadRouteDistance();
}

window.addEventListener("DOMContentLoaded", async () => {
    if (isNormalMode()) {
        await loadNormalData();
        return;
    }
    await initializeExpertData();
});

let carConsumption = null;

function getConsumption() {
    if (isNormalMode()) return normalData.consumption;
    const settings = loadSkodaSettings();
    if (consumptionSourceInput.value === "history") return getHistoryConsumption(settings);
    if (consumptionSourceInput.value === "car" && carConsumption) return carConsumption;
    return {
        fuelLitresPer100Km: settings.fuelLitresPer100Km,
        evKwhPer100Km: settings.evKwhPer100Km,
        source: "settings"
    };
}

function historySampleLabel(sample) {
    return sample ? t("consumption_history_sample", { count: sample.count, min: num(sample.minDistance), max: num(sample.maxDistance) })
        : t("consumption_history_fallback");
}

function getHistoryConsumption(settings) {
    let history = [];
    try {
        const saved = localStorage.getItem("myskodabb.tripStatistics.v1");
        if (saved !== null) history = TripStatistics.deserializeTrips(saved).trips;
    } catch {
        history = [];
    }
    const distance = Number(distanceInput.value);
    const estimate = ConsumptionHistory.estimateConsumption(history, distance, settings);
    consumptionHint.className = estimate.electric && estimate.fuel ? "hint" : "hint error";
    if (estimate.source === "settings") consumptionHint.textContent = t("consumption_history_unavailable");
    else consumptionHint.textContent = t("consumption_history_summary", {
        distance: num(distance), ev: num(estimate.evKwhPer100Km), fuel: num(estimate.fuelLitresPer100Km),
        evSample: historySampleLabel(estimate.electric), fuelSample: historySampleLabel(estimate.fuel)
    }) + " " + t("consumption_history_method");
    return estimate;
}

function calculateCarConsumption(result) {
        const vehicle = summarizeVehicle(result.data);
        if (!Number.isFinite(vehicle.stateOfCharge) || vehicle.stateOfCharge <= 0 || vehicle.stateOfCharge > 100 || !Number.isFinite(vehicle.electricRangeKm) || vehicle.electricRangeKm <= 0) {
            throw new Error(t("consumption_missing_ev"));
        }

        const settings = loadSkodaSettings();
        if (!Number.isFinite(settings.fuelTankLitres) || settings.fuelTankLitres <= 0) {
            throw new Error(t("consumption_missing_tank"));
        }
        const evKwhPer100Km = settings.batteryKwh * (vehicle.stateOfCharge / 100) /
            vehicle.electricRangeKm * 100;
        const fuelRangeAvailable = Number.isFinite(vehicle.fuelRangeKm) && vehicle.fuelRangeKm > 0;
        const fuelLevelAvailable = Number.isFinite(vehicle.fuelLevelPercent) && vehicle.fuelLevelPercent > 0 && vehicle.fuelLevelPercent <= 100;
        if (!fuelRangeAvailable || !fuelLevelAvailable) {
            throw new Error(t("consumption_missing_fuel"));
        }
        const fuelLitresPer100Km = settings.fuelTankLitres * (vehicle.fuelLevelPercent / 100) /
            vehicle.fuelRangeKm * 100;

        if (!Number.isFinite(evKwhPer100Km) || evKwhPer100Km <= 0) throw new Error(t("consumption_missing_ev"));
        return {
            fuelLitresPer100Km,
            evKwhPer100Km,
            stateOfCharge: vehicle.stateOfCharge,
            electricRangeKm: vehicle.electricRangeKm,
            fuelLevelPercent: vehicle.fuelLevelPercent,
            fuelRangeKm: vehicle.fuelRangeKm,
            source: "car"
        };
}

async function loadCarConsumption() {
    consumptionSourceInput.disabled = true;
    consumptionHint.className = "hint";
    consumptionHint.textContent = t("consumption_using_cache");
    try {
        const result = await fetchVehicle({ cachedOnly: true });
        carConsumption = calculateCarConsumption(result);
        const vehicle = summarizeVehicle(result.data);
        const { evKwhPer100Km, fuelLitresPer100Km } = carConsumption;
        document.getElementById("battery").value = Math.round(vehicle.stateOfCharge);
        consumptionHint.textContent = t("consumption_summary", {
            soc: num(vehicle.stateOfCharge),
            evRange: num(vehicle.electricRangeKm),
            evConsumption: num(evKwhPer100Km),
            fuelLevel: vehicle.fuelLevelPercent === null ? "?" : num(vehicle.fuelLevelPercent),
            fuelRange: vehicle.fuelRangeKm === null ? "?" : num(vehicle.fuelRangeKm),
            fuelConsumption: num(fuelLitresPer100Km)
        });
        if (result.consumptionStorageError) {
            consumptionHint.classList.add("error");
            consumptionHint.textContent += ` ${t(result.consumptionStorageError)}`;
        }
    } catch (error) {
        consumptionSourceInput.value = "settings";
        carConsumption = null;
        consumptionHint.className = "hint error";
        consumptionHint.textContent = error.message;
    } finally {
        consumptionSourceInput.disabled = false;
        runCalculation(false);
    }
}

consumptionSourceInput.addEventListener("change", async () => {
    if (consumptionSourceInput.value === "car") {
        await loadCarConsumption();
    } else {
        carConsumption = null;
        consumptionHint.className = "hint";
        consumptionHint.textContent = t("consumption_hint_settings");
        runCalculation(false);
    }
});

async function fetchRouteDistance(vehicleResult = null) {
    const { homeAddress } = loadSkodaSettings();
    if (!homeAddress) {
        throw new Error(t("home_address_missing"));
    }

    vehicleResult = vehicleResult || await fetchVehicle();
    const parkingPosition = summarizeVehicle(vehicleResult.data).parkingPosition;
    if (!parkingPosition) {
        throw new Error(t("parking_position_missing"));
    }

    const geocodeUrl = new URL("https://nominatim.openstreetmap.org/search");
    geocodeUrl.searchParams.set("q", homeAddress);
    geocodeUrl.searchParams.set("format", "jsonv2");
    geocodeUrl.searchParams.set("limit", "1");
    const geocodeResponse = await fetch(geocodeUrl);
    if (!geocodeResponse.ok) {
        throw new Error(t("geocode_failed"));
    }
    const locations = await geocodeResponse.json();
    if (!locations.length) {
        throw new Error(t("home_address_not_found"));
    }

    const routeUrl = `https://router.project-osrm.org/route/v1/driving/${parkingPosition.longitude},${parkingPosition.latitude};${locations[0].lon},${locations[0].lat}`;
    const routeResponse = await fetch(`${routeUrl}?overview=false&alternatives=true`);
    if (!routeResponse.ok) {
        throw new Error(t("route_failed"));
    }
    const route = await routeResponse.json();
    if (route.code !== "Ok" || !route.routes?.length) {
        throw new Error(t("route_not_found"));
    }
    const shortestRoute = route.routes.reduce((shortest, current) =>
        current.distance < shortest.distance ? current : shortest
    );
    return shortestRoute.distance / 1000;
}

async function loadRouteDistance() {
    routeDistanceBtn.disabled = true;
    routeHint.className = "hint";
    routeHint.textContent = t("route_fetching");
    try {
        const distance = await fetchRouteDistance();
        distanceInput.value = distance.toFixed(1);
        routeHint.textContent = t("route_hint", { distance: num(distance) });
        runCalculation(false);
    } catch (error) {
        routeHint.className = "hint error";
        routeHint.textContent = error.message;
    } finally {
        routeDistanceBtn.disabled = false;
    }
}

routeDistanceBtn.addEventListener("click", loadRouteDistance);

function calculate({ fuelPrice, elecPrice, battery, distance, consumption }) {
    const settings = loadSkodaSettings();
    const batteryKwh = settings.batteryKwh;
    const fuelLitresPerKm = consumption.fuelLitresPer100Km / 100;
    const evKwhPerKm = consumption.evKwhPer100Km / 100;
    const stored = batteryKwh * (battery / 100);
    const evRange = stored / evKwhPerKm;
    const neededKwh = distance * evKwhPerKm;
    const currentElectricDistance = Math.min(distance, evRange);
    const noChargeHybridDistance = Math.max(0, distance - currentElectricDistance);
    const chargeTargetKwh = Math.min(neededKwh, batteryKwh);
    const chargeKwh = Math.max(0, chargeTargetKwh - stored);
    const chargedElectricDistance = Math.min(distance, batteryKwh / evKwhPerKm);
    const hybridDistance = Math.max(0, distance - chargedElectricDistance);

    // A töltéshez a hálózatból a veszteség miatt több energiát kell vennünk.
    const gridKwh = chargeKwh / CHARGING_EFFICIENCY;
    const chargeCost = gridKwh * elecPrice;
    const fuelLitres = hybridDistance * fuelLitresPerKm;
    const fuelCost = fuelLitres * fuelPrice;
    const noChargeFuelLitres = noChargeHybridDistance * fuelLitresPerKm;
    const noChargeFuelCost = noChargeFuelLitres * fuelPrice;
    const chargeScenarioCost = chargeCost + fuelCost;

    const evCostPerKm = (evKwhPerKm / CHARGING_EFFICIENCY) * elecPrice;
    const fuelCostPerKm = fuelLitresPerKm * fuelPrice;
    const breakEvenElecPrice = fuelCostPerKm / (evKwhPerKm / CHARGING_EFFICIENCY);
    const breakEvenFuelPrice = evCostPerKm / fuelLitresPerKm;

    const fullChargeKwh = (batteryKwh - stored) / CHARGING_EFFICIENCY;
    const requiredSoc = Math.min(100, Math.ceil((chargeTargetKwh / batteryKwh) * 100));

    return {
        distance,
        stored,
        evRange,
        neededKwh,
        deficitKwh: chargeKwh,
        deficitKm: hybridDistance,
        gridKwh,
        chargeCost,
        fuelLitres,
        fuelCost,
        evCostPerKm,
        fuelCostPerKm,
        breakEvenElecPrice,
        breakEvenFuelPrice,
        fullChargeKwh,
        requiredSoc,
        currentElectricDistance,
        noChargeHybridDistance,
        noChargeFuelLitres,
        noChargeFuelCost,
        chargeScenarioCost,
        fullChargeCost: fullChargeKwh * elecPrice,
        batteryPercent: battery,
        fuelLitresPer100Km: consumption.fuelLitresPer100Km,
        evKwhPer100Km: consumption.evKwhPer100Km,
        stateOfCharge: consumption.stateOfCharge,
        electricRangeKm: consumption.electricRangeKm,
        fuelLevelPercent: consumption.fuelLevelPercent,
        fuelRangeKm: consumption.fuelRangeKm,
        consumptionSource: consumption.source,
        savings: noChargeFuelCost - chargeScenarioCost
    };
}

function render(r) {
    const enoughRange = r.noChargeHybridDistance === 0;
    const chargeIsBetter = r.deficitKwh > 0 && r.savings > 0;
    const fuelLevel = r.fuelLevelPercent === null ? "?" : num(r.fuelLevelPercent);
    const fuelRange = r.fuelRangeKm === null ? "?" : num(r.fuelRangeKm);
    const symbol = currencySymbol();

    targetSocInput.value = r.requiredSoc;
    limitHint.className = "hint";
    limitHint.textContent = t("limit_hint_calculated", { distance: num(r.distance), soc: r.requiredSoc });

    let verdict;
    let mode;
    if (enoughRange) {
        verdict = t("verdict_no_charge_enough");
        mode = "charge";
    } else if (chargeIsBetter) {
        verdict = t("verdict_charge_better", { savings: formatCurrency(r.savings) });
        mode = "charge";
    } else {
        verdict = t("verdict_fuel_better", { savings: formatCurrency(Math.abs(r.savings)) });
        mode = "fuel";
    }

    const consumptionSourceLabel = t(`consumption_source_${r.consumptionSource}`);

    resultBox.hidden = false;
    resultBox.className = `result ${mode}`;
    if (isNormalMode()) {
        resultBox.innerHTML = `
            <p class="verdict">${verdict}</p>
            <dl class="charger-metrics">
                <div><dt>${t("calc_without_charge")}</dt><dd>${formatCurrency(r.noChargeFuelCost)}</dd></div>
                <div><dt>${t("calc_with_charge")}</dt><dd>${formatCurrency(r.chargeScenarioCost)}</dd></div>
                ${chargeIsBetter ? `<div><dt>${t("calc_charge_to")}</dt><dd>${Math.max(r.batteryPercent, r.requiredSoc)}%</dd></div>
                <div><dt>${t("row_charge_needed")}</dt><dd>${num(r.gridKwh)} kWh</dd></div>` : ""}
            </dl>
            <p class="note">${t("calc_worth_under", { price: `<strong>${formatCurrency(r.breakEvenElecPrice)}/kWh</strong>` })}</p>
            ${r.deficitKm > 0 && chargeIsBetter ? `<p class="note">${t("row_hybrid_with_charge")}: ${num(r.deficitKm)} km</p>` : ""}
        `;
        return;
    }
    resultBox.innerHTML = `
        <p class="verdict">${verdict}</p>
        <dl class="charger-metrics">
                <div><dt>${t("row_ev_range_now")}</dt><dd>${num(r.evRange)} km (${num(r.stored)} kWh)</dd></div>
                <div><dt>${t("row_distance")}</dt><dd>${num(r.distance)} km</dd></div>
                <div><dt>${t("row_required_soc")}</dt><dd>${r.requiredSoc}%</dd></div>
                <div><dt>${t("row_hybrid_no_charge")}</dt><dd>${num(r.noChargeHybridDistance)} km</dd></div>
                <div><dt>${t("row_hybrid_with_charge")}</dt><dd>${num(r.deficitKm)} km</dd></div>
                <div><dt>${t("row_charge_needed")}</dt><dd>${num(r.gridKwh)} kWh &rarr; <strong>${formatCurrency(r.chargeCost)}</strong></dd></div>
                <div><dt>${t("row_fuel_no_charge")}</dt><dd>${num(r.noChargeFuelLitres)} l &rarr; <strong>${formatCurrency(r.noChargeFuelCost)}</strong></dd></div>
                <div><dt>${t("row_cost_per_km_ev")}</dt><dd>${num(r.evCostPerKm)} ${symbol}/km</dd></div>
                <div><dt>${t("row_cost_per_km_fuel")}</dt><dd>${num(r.fuelCostPerKm)} ${symbol}/km</dd></div>
                <div><dt>${t("row_consumption_source")}</dt><dd>${consumptionSourceLabel}</dd></div>
                <div><dt>${t("row_ev_consumption")}</dt><dd>${num(r.evKwhPer100Km)} kWh/100 km</dd></div>
                <div><dt>${t("row_fuel_consumption")}</dt><dd>${num(r.fuelLitresPer100Km)} l/100 km</dd></div>
                ${r.consumptionSource === "car" ? `
                    <div><dt>${t("row_battery_for_calc")}</dt><dd>${num(r.batteryPercent)}%</dd></div>
                    <div><dt>${t("row_car_current_battery")}</dt><dd>${t("row_car_current_battery_value", { soc: num(r.stateOfCharge), range: num(r.electricRangeKm) })}</dd></div>
                    <div><dt>${t("row_fuel")}</dt><dd>${t("row_fuel_value", { level: fuelLevel, range: fuelRange })}</dd></div>
                ` : ""}
                <div><dt>${t("row_full_charge")}</dt><dd>${num(r.fullChargeKwh)} kWh &rarr; ${formatCurrency(r.fullChargeCost)}</dd></div>
        </dl>
        <p class="note">
            ${t("note_break_even", {
                elecPrice: `<strong>${formatCurrency(r.breakEvenElecPrice)}/kWh</strong>`,
                fuelPrice: `${formatCurrency(r.breakEvenFuelPrice)}/l`
            })}
        </p>
    `;
}
