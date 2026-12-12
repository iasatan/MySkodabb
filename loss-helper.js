const helperEnergy = document.getElementById("helper-energy");
const helperBody = document.getElementById("helper-body");
const helperHint = document.getElementById("helper-hint");
const helperResult = document.getElementById("helper-result");
const helperApply = document.getElementById("helper-apply");
helperEnergy.value = loadSkodaSettings().batteryKwh;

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
    const result = cell(document.createTextNode("–"));
    result.className = "helper-row-loss";
    cell(remove);
    tr.addEventListener("input", helperRender);
    tr.addEventListener("change", helperRender);
    helperBody.append(tr);
}

function helperRender() {
    helperHint.textContent = "";
    helperResult.textContent = "";
    helperApply.hidden = true;
    const energyKwh = Number(helperEnergy.value);
    const amps = [];
    let invalid = false;
    for (const tr of helperBody.children) {
        const [hours, phases, current] = [...tr.querySelectorAll("input, select")].map(el => Number(el.value));
        const loss = ChargingLoss.estimateLossAmps({ hours, phases, current, energyKwh });
        const cell = tr.querySelector(".helper-row-loss");
        cell.textContent = loss === null ? "–" : `${helperNum(loss)} A`;
        if (loss === null) invalid = true; else amps.push(loss);
    }
    if (invalid || !amps.length) { helperHint.textContent = t("error_invalid_inputs"); }
    if (!amps.length) return;
    const average = amps.reduce((sum, value) => sum + value, 0) / amps.length;
    if (average < 0) { helperHint.textContent = t("helper_negative"); return; }
    const rounded = Math.round(average * 10) / 10;
    helperResult.textContent = t("helper_result", { amps: helperNum(rounded) });
    helperApply.href = `loss.html?loss=${rounded}`;
    helperApply.hidden = false;
}

document.getElementById("helper-form").addEventListener("submit", event => event.preventDefault());
helperEnergy.addEventListener("input", helperRender);
document.getElementById("helper-add").addEventListener("click", () => { helperAddRow(); helperRender(); });
helperAddRow("8");
helperRender();
