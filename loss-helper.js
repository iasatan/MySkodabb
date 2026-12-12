const helperBody = document.getElementById("helper-body");
const helperHint = document.getElementById("helper-hint");
const helperResult = document.getElementById("helper-result");
const helperApply = document.getElementById("helper-apply");

function helperNum(value, digits = 1) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(value);
}

function helperAddRow(hours = "", phases = "1", current = "16") {
    const tr = document.createElement("tr");
    const cell = child => { const td = document.createElement("td"); td.append(child); tr.append(td); return td; };
    const field = (type, value, step) => { const input = document.createElement("input"); input.type = type; input.min = "0"; input.step = step; input.value = value; input.inputMode = "decimal"; return input; };
    const select = document.createElement("select");
    for (const value of ["1", "3"]) select.append(new Option(value, value, false, value === phases));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", t("helper_remove"));
    remove.addEventListener("click", () => { tr.remove(); helperRender(); });
    cell(field("number", hours, "0.1")); cell(select); cell(field("number", current, "1"));
    cell(remove);
    tr.addEventListener("input", helperRender);
    tr.addEventListener("change", helperRender);
    helperBody.append(tr);
}

function helperRender() {
    helperHint.textContent = "";
    helperResult.textContent = "";
    helperApply.hidden = true;
    const measurements = [...helperBody.children].map(tr => {
        const [hours, phases, current] = [...tr.querySelectorAll("input, select")].map(el => Number(el.value));
        return { hours, phases, current };
    });
    const estimate = ChargingLoss.estimateLoss(measurements);
    if (!estimate) { helperHint.textContent = t("helper_need_two"); return; }
    if (estimate.lossAmps < 0 || estimate.chargeAh <= 0) { helperHint.textContent = t("helper_negative", { amps: helperNum(estimate.lossAmps, 2) }); return; }
    const rounded = Math.round(estimate.lossAmps * 10) / 10;
    helperResult.textContent = t("helper_result", { amps: helperNum(rounded), kwh: helperNum(estimate.energyKwh) });
    helperApply.href = `loss.html?loss=${rounded}`;
    helperApply.hidden = false;
}

document.getElementById("helper-add").addEventListener("click", () => { helperAddRow(); helperRender(); });
helperAddRow("10", "1", "10");
helperAddRow("23", "1", "5");
helperRender();
