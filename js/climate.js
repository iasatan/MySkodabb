const climateForm = document.getElementById("climate-form");
const targetTemperatureInput = document.getElementById("target-temperature");
const withoutExternalPowerInput = document.getElementById("without-external-power");
const startClimateButton = document.getElementById("start-climate");
const stopClimateButton = document.getElementById("stop-climate");
const climateStatus = document.getElementById("climate-status");
const temperatureDownButton = document.getElementById("temperature-down");
const temperatureUpButton = document.getElementById("temperature-up");

function setControlsDisabled(disabled) {
    startClimateButton.disabled = disabled;
    stopClimateButton.disabled = disabled;
    temperatureDownButton.disabled = disabled;
    temperatureUpButton.disabled = disabled;
    targetTemperatureInput.disabled = disabled;
    withoutExternalPowerInput.disabled = disabled;
}

async function runClimateAction(action) {
    setControlsDisabled(true);
    climateStatus.className = "climate-status hint";
    climateStatus.textContent = t("climate_requesting");

    try {
        const configuration = action === "start" ? {
            targetTemperature: { value: targetTemperatureInput.value },
            airConditioningWithoutExternalPower: withoutExternalPowerInput.checked
        } : undefined;
        await setAirConditioning(action, configuration);
        climateStatus.className = "climate-status success";
        climateStatus.textContent = t(action === "start" ? "climate_started" : "climate_stopped");
    } catch (error) {
        climateStatus.className = "climate-status error";
        climateStatus.textContent = error.message;
    } finally {
        setControlsDisabled(false);
    }
}

climateForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void runClimateAction("start");
});

stopClimateButton.addEventListener("click", () => void runClimateAction("stop"));

temperatureDownButton.addEventListener("click", () => targetTemperatureInput.stepDown());
temperatureUpButton.addEventListener("click", () => targetTemperatureInput.stepUp());