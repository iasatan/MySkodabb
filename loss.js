const lossIds = ["current", "loss", "phases", "price"];
const lossInputs = Object.fromEntries(lossIds.map(id => [id, document.getElementById(`loss-${id}`)]));
const lossHint = document.getElementById("loss-hint");
const lossHead = document.getElementById("loss-head");
const lossBody = document.getElementById("loss-body");
const lossSettings = loadSkodaSettings();
const lossUnit = lossSettings.currency;
document.getElementById("loss-price-label").textContent = t("loss_price", { unit: `${lossUnit}/kWh` });

function lossNum(value, digits = 1) {
    return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(value);
}

function lossCell(tag, text, className) {
    const cell = document.createElement(tag);
    cell.textContent = text;
    if (className) cell.className = className;
    return cell;
}

function lossRender() {
    lossHint.textContent = "";
    lossHead.replaceChildren();
    lossBody.replaceChildren();
    const values = Object.fromEntries(lossIds.map(id => [id, lossInputs[id].value === "" ? 0 : Number(lossInputs[id].value)]));
    if (Object.values(values).some(value => !(value >= 0))) { lossHint.textContent = t("error_invalid_inputs"); return; }
    const rows = ChargingLoss.calculate({ current: values.current, lossAmps: values.loss, phases: values.phases,
        batteryKwh: lossSettings.batteryKwh, pricePerKwh: values.price });
    const head = document.createElement("tr");
    head.append(lossCell("th", t("loss_col_current")), lossCell("th", t("loss_col_power")), lossCell("th", t("loss_col_time")),
        lossCell("th", t("loss_col_share")),
        ...ChargingLoss.PERCENTS.map(percent => lossCell("th", `0–${percent}% (kWh)`)),
        lossCell("th", t("loss_col_cost", { unit: lossUnit })));
    lossHead.append(head);
    for (const row of rows) {
        const tr = document.createElement("tr");
        if (row.selected) tr.className = "selected";
        if (!row.usable) {
            tr.append(lossCell("td", `${lossNum(row.current, 1)} A`), lossCell("td", t("loss_too_high"), "loss-na"));
            tr.firstChild.nextSibling.colSpan = 7;
        } else {
            tr.append(lossCell("td", `${lossNum(row.current, 1)} A`), lossCell("td", `${lossNum(row.powerKw, 2)} kW`),
                lossCell("td", `${lossNum(row.hours, 1)} h`), lossCell("td", `${lossNum(row.lossPercent, 1)}%`),
                ...ChargingLoss.PERCENTS.map(percent => lossCell("td", lossNum(row.lossKwh[percent], 2))),
                lossCell("td", lossNum(row.lossCost[100], 0)));
        }
        lossBody.append(tr);
    }
}

document.getElementById("loss-form").addEventListener("submit", event => event.preventDefault());
for (const input of Object.values(lossInputs)) input.addEventListener("input", lossRender);
lossRender();
