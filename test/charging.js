const chargingHint = document.getElementById("charging-hint");
const chargingCards = document.getElementById("charging-cards");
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

function plugText(summary) {
    if (!summary.plugConnectionState) return null;
    const base = summary.plugConnectionState === "CONNECTED" ? t("charging_plug_connected") : t("charging_plug_disconnected");
    const lock = summary.plugLockState === "LOCKED" ? t("charging_plug_locked")
        : summary.plugLockState === "UNLOCKED" ? t("charging_plug_unlocked") : null;
    return lock ? `${base} (${lock})` : base;
}

function renderCards(summary) {
    chargingCards.textContent = "";
    const number = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });
    const whole = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 0 });

    addCard(t("card_soc"), summary.stateOfCharge === null ? null : `${summary.stateOfCharge}%`);
    addCard(t("card_charge_limit"), summary.targetSoc === null ? null : `${summary.targetSoc}%`);
    addCard(t("card_charging_state"), summary.state ? label(STATE_LABELS[summary.state] || "", summary.state) : null);
    addCard(t("card_ev_range"), summary.rangeKm === null ? null : `${whole.format(summary.rangeKm)} km`);
    addCard(t("charging_power"), summary.powerKw === null ? null : `${number.format(summary.powerKw)} kW`);
    addCard(t("charging_rate"), summary.rateKmPerHour === null ? null : `${number.format(summary.rateKmPerHour)} km/h`);
    addCard(t("charging_remaining"), formatDuration(summary.remainingMinutes));
    addCard(t("charging_full_at"), formatFullAt(summary.fullyChargedAt));
    addCard(t("charging_type"), summary.chargeType && summary.chargeType !== "OFF" ? summary.chargeType : null);
    addCard(t("charging_plug"), plugText(summary));
    addCard(t("charging_error_reason"), summary.errorReason);
    addCard(t("charging_care"), summary.chargingCareMode
        ? t(summary.chargingCareMode === "ACTIVATED" ? "charging_care_on" : "charging_care_off") : null);
    addCard(t("charging_mode"), summary.preferredChargeMode
        ? label(`charging_mode_${summary.preferredChargeMode}`, summary.preferredChargeMode) : null);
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

function renderControls(summary) {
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
        const result = await fetchVehicle({ forceRefresh });
        const summary = summarizeCharging(result.data);
        chargingCards.textContent = "";
        if (!summary.supported) {
            chargingControls.hidden = true;
            chargingHint.className = "hint error";
            chargingHint.textContent = [t("charging_unsupported"), summary.errors].filter(Boolean).join(" ");
            return;
        }
        renderCards(summary);
        renderControls(summary);
        const source = result.demo ? t("source_demo") : result.fromCache ? t("source_cache") : t("source_fresh");
        const time = new Intl.DateTimeFormat(getLocale(), { hour: "2-digit", minute: "2-digit" }).format(result.fetchedAt);
        chargingHint.textContent = t("charging_data", { source, time })
            + (summary.errors ? t("hint_missing", { errors: summary.errors }) : "");
    } catch (error) {
        chargingCards.textContent = "";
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
