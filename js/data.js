const statusBox = document.getElementById("settings-status");

function showStatus(message, kind) {
    statusBox.hidden = false;
    statusBox.className = `result ${kind === "error" ? "fuel" : "charge"}`;
    statusBox.textContent = "";
    const p = document.createElement("p");
    p.className = kind === "error" ? "error" : "verdict";
    p.textContent = message;
    statusBox.appendChild(p);
}

const consumptionDataStatus = document.getElementById("consumption-data-status");
function renderConsumptionDataStatus() {
    try {
        const readings = loadConsumptionReadings();
        consumptionDataStatus.classList.remove("error");
        consumptionDataStatus.textContent = t(readings.length ? "consumption_history_count" : "consumption_history_empty", { count: readings.length });
    } catch {
        consumptionDataStatus.classList.add("error");
        consumptionDataStatus.textContent = t("consumption_load_failed");
    }
}
renderConsumptionDataStatus();

document.getElementById("export-consumption").addEventListener("click", () => {
    let url;
    try {
        const readings = loadConsumptionReadings();
        const savedTrips = localStorage.getItem("myskodabb.tripStatistics.v1");
        if (savedTrips !== null) TripStatistics.deserializeTrips(savedTrips);
        const data = { version: 1, exportedAt: new Date().toISOString(), readings,
            tripStatistics: savedTrips === null ? null : JSON.parse(savedTrips) };
        url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `myskodabb-consumption-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        showStatus(t("consumption_exported"), "ok");
    } catch {
        showStatus(t("consumption_export_failed"), "error");
    } finally {
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
});

document.getElementById("clear-consumption").addEventListener("click", () => {
    try {
        localStorage.removeItem(SKODA_CONSUMPTION_KEY);
        renderConsumptionDataStatus();
        showStatus(t("consumption_cleared"), "ok");
    } catch {
        showStatus(t("consumption_clear_failed"), "error");
    }
});

function idbRequest(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function dumpIndexedDb() {
    if (!indexedDB.databases) return [];
    const dumps = [];
    for (const info of await indexedDB.databases()) {
        const db = await idbRequest(indexedDB.open(info.name));
        try {
            const stores = [];
            for (const name of db.objectStoreNames) {
                const tx = db.transaction(name, "readonly");
                const store = tx.objectStore(name);
                const keys = await idbRequest(store.getAllKeys());
                const values = await idbRequest(store.getAll());
                stores.push({
                    name,
                    keyPath: store.keyPath,
                    autoIncrement: store.autoIncrement,
                    indexes: [...store.indexNames].map((indexName) => {
                        const index = store.index(indexName);
                        return { name: indexName, keyPath: index.keyPath, unique: index.unique, multiEntry: index.multiEntry };
                    }),
                    entries: keys.map((key, i) => ({ key, value: values[i] }))
                });
            }
            dumps.push({ name: db.name, version: db.version, stores });
        } finally {
            db.close();
        }
    }
    return dumps;
}

async function restoreIndexedDb(dumps) {
    if (indexedDB.databases) {
        for (const info of await indexedDB.databases()) {
            await new Promise((resolve, reject) => {
                const request = indexedDB.deleteDatabase(info.name);
                request.onsuccess = resolve;
                request.onerror = () => reject(request.error);
                request.onblocked = () => reject(new Error("IndexedDB blocked"));
            });
        }
    }
    for (const dump of dumps) {
        const request = indexedDB.open(dump.name, dump.version);
        request.onupgradeneeded = () => {
            for (const s of dump.stores) {
                const options = { autoIncrement: s.autoIncrement };
                if (s.keyPath !== null) options.keyPath = s.keyPath;
                const store = request.result.createObjectStore(s.name, options);
                for (const index of s.indexes) {
                    store.createIndex(index.name, index.keyPath, { unique: index.unique, multiEntry: index.multiEntry });
                }
            }
        };
        const db = await idbRequest(request);
        try {
            for (const s of dump.stores) {
                const tx = db.transaction(s.name, "readwrite");
                const store = tx.objectStore(s.name);
                for (const entry of s.entries) {
                    if (store.keyPath !== null) store.put(entry.value);
                    else store.put(entry.value, entry.key);
                }
                await new Promise((resolve, reject) => {
                    tx.oncomplete = resolve;
                    tx.onerror = tx.onabort = () => reject(tx.error);
                });
            }
        } finally {
            db.close();
        }
    }
}

document.getElementById("export-all").addEventListener("click", async () => {
    let url;
    try {
        const localStorageData = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            localStorageData[key] = localStorage.getItem(key);
        }
        const data = {
            app: "myskodabb-backup",
            version: 1,
            exportedAt: new Date().toISOString(),
            localStorage: localStorageData,
            indexedDB: await dumpIndexedDb()
        };
        url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `myskodabb-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        showStatus(t("backup_exported"), "ok");
    } catch {
        showStatus(t("backup_export_failed"), "error");
    } finally {
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
});

const importAllFile = document.getElementById("import-all-file");
document.getElementById("import-all").addEventListener("click", () => importAllFile.click());
importAllFile.addEventListener("change", async () => {
    const file = importAllFile.files[0];
    importAllFile.value = "";
    if (!file) return;
    let data;
    try {
        data = JSON.parse(await file.text());
        const valid = data && data.app === "myskodabb-backup" && data.version === 1
            && data.localStorage && typeof data.localStorage === "object" && Array.isArray(data.indexedDB)
            && Object.values(data.localStorage).every((value) => typeof value === "string");
        if (!valid) throw new Error("invalid");
    } catch {
        showStatus(t("backup_import_failed"), "error");
        return;
    }
    if (!window.confirm(t("backup_import_confirm"))) return;
    try {
        await restoreIndexedDb(data.indexedDB);
        localStorage.clear();
        for (const [key, value] of Object.entries(data.localStorage)) localStorage.setItem(key, value);
        window.location.reload();
    } catch {
        showStatus(t("backup_import_failed"), "error");
    }
});
