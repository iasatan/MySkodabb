const helperInputs = Object.fromEntries(["hours", "phases", "current", "energy"]
    .map(id => [id, document.getElementById(`helper-${id}`)]));
const helperHint = document.getElementById("helper-hint");
const helperResult = document.getElementById("helper-result");
const helperApply = document.getElementById("helper-apply");
helperInputs.energy.value = loadSkodaSettings().batteryKwh;

function helperRender() {
    helperHint.textContent = "";
    helperResult.textContent = "";
    helperApply.hidden = true;
    const values = Object.fromEntries(Object.entries(helperInputs).map(([key, input]) => [key, Number(input.value)]));
    const amps = ChargingLoss.estimateLossAmps({ hours: values.hours, phases: values.phases, current: values.current, energyKwh: values.energy });
    if (amps === null || Object.values(values).some(value => !(value >= 0))) { helperHint.textContent = t("error_invalid_inputs"); return; }
    if (amps < 0) { helperHint.textContent = t("helper_negative"); return; }
    const rounded = Math.round(amps * 10) / 10;
    helperResult.textContent = t("helper_result", { amps: new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 }).format(rounded) });
    helperApply.href = `loss.html?loss=${rounded}&phases=${values.phases}&current=${values.current}`;
    helperApply.hidden = false;
}

document.getElementById("helper-form").addEventListener("submit", event => event.preventDefault());
for (const input of Object.values(helperInputs)) {
    input.addEventListener("input", helperRender);
    input.addEventListener("change", helperRender);
}
helperRender();
