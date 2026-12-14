const chargingHint = document.getElementById("charging-hint");
const chargingCards = document.getElementById("charging-cards");
const chargingShowcase = document.getElementById("charging-showcase");
const chargeGauge = document.getElementById("charge-gauge");
const chargingControls = document.getElementById("charging-controls");
const chargingStatus = document.getElementById("charging-status");
const refreshChargingButton = document.getElementById("refresh-charging");
const startChargingButton = document.getElementById("start-charging");
const stopChargingButton = document.getElementById("stop-charging");
const limitForm = document.getElementById("limit-form");
const limitInput = document.getElementById("charge-limit");
const modeForm = document.getElementById("mode-form");
const modeSelect = document.getElementById("charge-mode");
const currentForm = document.getElementById("current-form");
const currentSelect = document.getElementById("charge-current");

const STATE_LABELS = {
    CHARGING: "charging_charging",
    CONNECT_CABLE: "charging_connect_cable",
    READY_FOR_CHARGING: "charging_ready_for_charging",
    CONSERVING: "charging_conserving",
    CHARGING_ERROR: "charging_error",
    CHARGING_INTERRUPTED: "charging_state_interrupted",
    DISCHARGING: "charging_state_discharging"
};

function label(key, fallback) {
    const text = t(key);
    return text === key ? fallback : text;
}

function chargingDataSource(result) {
    if (result.stale) return t("source_stale");
    if (result.demo) return t("source_demo");
    if (result.fromCache) return t("source_cache");
    return t("source_fresh");
}

function showUnavailableCharging(summary, result) {
    chargingShowcase.hidden = !summary.errors;
    if (summary.errors) renderShowcase(summary);
    chargingControls.hidden = true;
    chargingHint.className = summary.errors ? "hint" : "hint error";
    chargingHint.textContent = summary.errors
        ? t("charging_temporarily_unavailable", { errors: summary.errors })
        : t("charging_unsupported");
    if (result.stale) chargingHint.textContent += t("charging_stale", { reason: result.staleReason });
}

function addCard(title, value) {
    if (value === null || value === undefined || value === "") return;
    const card = document.createElement("article");
    card.className = "card";
    const heading = document.createElement("h2");
    heading.textContent = value;
    const caption = document.createElement("p");
    caption.textContent = title;
    card.append(heading, caption);
    chargingCards.appendChild(card);
}

function formatDuration(minutes) {
    if (minutes === null) return null;
    const hours = Math.floor(minutes / 60);
    const rest = Math.round(minutes % 60);
    return hours > 0 ? `${hours} h ${rest} min` : `${rest} min`;
}

function formatFullAt(iso) {
    const date = iso ? new Date(iso) : null;
    if (!date || Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(getLocale(), { dateStyle: "short", timeStyle: "short" }).format(date);
}

function renderCards(summary) {
    chargingCards.textContent = "";
    const number = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });

    addCard(t("charging_rate"), summary.rateKmPerHour === null ? null : `${number.format(summary.rateKmPerHour)} km/h`);
    addCard(t("charging_type"), summary.chargeType && summary.chargeType !== "OFF" ? summary.chargeType : null);
    addCard(t("charging_error_reason"), summary.errorReason);
    addCard(t("charging_care"), summary.chargingCareMode
        ? t(summary.chargingCareMode === "ACTIVATED" ? "charging_care_on" : "charging_care_off") : null);
}

function renderShowcase(summary) {
    const number = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });
    const whole = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 0 });
    const soc = summary.stateOfCharge;
    const state = summary.state ? label(STATE_LABELS[summary.state] || "", summary.state) : "--";
    const range = summary.rangeKm === null ? "--" : `${whole.format(summary.rangeKm)} km`;
    const power = summary.powerKw === null ? "--" : `${number.format(summary.powerKw)} kW`;
    const socLabel = soc === null ? "--%" : `${soc}%`;

    chargeGauge.style.setProperty("--charge-progress", `${Math.max(0, Math.min(100, soc ?? 0))}%`);
    document.getElementById("charge-soc").textContent = socLabel;
    document.getElementById("charge-range").textContent = range;
    document.getElementById("charge-target").textContent = summary.targetSoc === null ? "--%" : `${summary.targetSoc}%`;
    document.getElementById("charge-state").textContent = state;
    document.getElementById("charge-session-message").textContent = summary.errorReason || "";
    document.getElementById("charge-power").textContent = power;
    document.getElementById("charge-remaining").textContent = formatDuration(summary.remainingMinutes) || "--";
    document.getElementById("charge-full-at").textContent = formatFullAt(summary.fullyChargedAt) || "--";
}

function fillSelect(select, options, selected) {
    select.textContent = "";
    for (const [value, text] of options) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = text;
        option.selected = value === selected;
        select.appendChild(option);
    }
}

function renderControls(summary, readOnly) {
    chargingControls.hidden = !summary.supported;
    if (summary.targetSoc !== null) limitInput.value = summary.targetSoc;

    const modes = summary.availableChargeModes.length
        ? summary.availableChargeModes
        : summary.preferredChargeMode ? [summary.preferredChargeMode] : [];
    modeForm.hidden = modes.length === 0;
    fillSelect(modeSelect, modes.map((mode) => [mode, label(`charging_mode_${mode}`, mode)]), summary.preferredChargeMode);

    currentForm.hidden = summary.currentUnit === null;
    if (summary.currentUnit === "ampere") {
        fillSelect(currentSelect, [5, 10, 13, 32].map((a) => [String(a), `${a} A`]), String(summary.maxChargeCurrentAcAmpere));
    } else if (summary.currentUnit === "level") {
        fillSelect(currentSelect, [
            ["REDUCED", t("charging_current_reduced")],
            ["MAXIMUM", t("charging_current_maximum")]
        ], summary.maxChargeCurrentAc);
    }
    for (const element of chargingControls.querySelectorAll("button, input, select")) element.disabled = readOnly;
}

function setBusy(busy) {
    for (const el of chargingControls.querySelectorAll("button, input, select")) el.disabled = busy;
    refreshChargingButton.disabled = busy;
}

async function loadCharging(forceRefresh) {
    refreshChargingButton.disabled = true;
    chargingHint.className = "hint";
    chargingHint.textContent = t("loading");
    try {
        const result = await fetchVehicle({ forceRefresh, allowStale: true });
        const summary = summarizeCharging(result.data);
        chargingCards.textContent = "";
        if (!summary.supported) {
            showUnavailableCharging(summary, result);
            return;
        }
        chargingShowcase.hidden = false;
        renderShowcase(summary);
        renderCards(summary);
        renderControls(summary, result.fromCache);
        const source = chargingDataSource(result);
        const time = new Intl.DateTimeFormat(getLocale(), { hour: "2-digit", minute: "2-digit" }).format(result.fetchedAt);
        chargingHint.textContent = t("charging_data", { source, time })
            + (summary.errors ? t("hint_missing", { errors: summary.errors }) : "");
        if (result.stale) chargingHint.textContent += t("charging_stale", { reason: result.staleReason });
        else if (result.fromCache) chargingHint.textContent += t("charging_cached_readonly");
    } catch (error) {
        chargingCards.textContent = "";
        chargingShowcase.hidden = true;
        chargingControls.hidden = true;
        chargingHint.className = "hint error";
        chargingHint.textContent = error.message;
    } finally {
        refreshChargingButton.disabled = false;
    }
}

async function runChargingCommand(action, value) {
    setBusy(true);
    chargingStatus.className = "climate-status hint";
    chargingStatus.textContent = t("charging_requesting");
    try {
        if (action === "limit") {
            const target = Number(value);
            if (!Number.isFinite(target) || target < 1 || target > 100) throw new Error(t("charging_invalid_limit"));
            await setChargingLimit(target);
        } else {
            await sendChargingCommand(action, value);
        }
        chargingStatus.className = "climate-status success";
        chargingStatus.textContent = t("charging_accepted");
    } catch (error) {
        chargingStatus.className = "climate-status error";
        chargingStatus.textContent = error.message;
    } finally {
        setBusy(false);
    }
}

startChargingButton.addEventListener("click", () => runChargingCommand("start"));
stopChargingButton.addEventListener("click", () => runChargingCommand("stop"));
limitForm.addEventListener("submit", (event) => {
    event.preventDefault();
    runChargingCommand("limit", limitInput.value);
});
modeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    runChargingCommand("mode", modeSelect.value);
});
currentForm.addEventListener("submit", (event) => {
    event.preventDefault();
    runChargingCommand("current", currentSelect.value);
});
refreshChargingButton.addEventListener("click", () => loadCharging(true));
window.addEventListener("DOMContentLoaded", () => loadCharging(false));
