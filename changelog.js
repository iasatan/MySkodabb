const CHANGELOG = [
    {
        date: "2026-12-08",
        hu: [
            "Új töltés oldal: állapot, teljesítmény, hátralévő idő, indítás/leállítás, töltési határ, mód és töltőáram"
        ],
        en: [
            "New charging page: status, power, time remaining, start/stop, charge limit, mode and charging current"
        ]
    },
    {
        date: "2026-12-07",
        hu: [
            "Új témák: Corporate, Soul és 4chan tribute (#19)",
            "Retro téma, a modern téma zöld lett (#18)",
            "Beállítások csoportosítása, az adatkezelés külön oldalra került (#17)"
        ],
        en: [
            "New themes: Corporate, Soul and 4chan tribute (#19)",
            "Retro theme added, the modern theme is now green (#18)",
            "Settings grouped, data management moved to a separate page (#17)"
        ]
    },
    {
        date: "2026-12-06",
        hu: [
            "Témaválasztó a beállításokban: Škoda, Modern, Oldschool (#16)",
            "GitHub Pages deploy: main → production, PR → /test (#15)",
            "Bruttó kWh ár: akkumulátor-korlát, töltőnkénti díjak, autó teljesítménye a beállításokból (#14)",
            "A bruttó kWh ár oldal újratervezve a közeli töltők stílusához (#13)",
            "A töltőfrissítés ablak gombjai felkerültek felülre (#12)",
            "Közeli töltők oldal visszaállítva (#10)",
            "Bruttó kWh ár kalkulátor oldal (#11)"
        ],
        en: [
            "Theme selector in settings: Škoda, Modern, Oldschool (#16)",
            "GitHub Pages deploy: main → production, PR → /test (#15)",
            "Gross price: battery cap, per-charger fees, car power from settings (#14)",
            "Gross kWh price page redesigned to match the nearby chargers style (#13)",
            "Charger refresh dialog buttons moved to the top (#12)",
            "Nearby chargers page restored (#10)",
            "Gross kWh price calculator page (#11)"
        ]
    },
    {
        date: "2026-12-03",
        hu: [
            "Teljes adat export/import a beállításokban (#8)",
            "Rokonok mentése és előhívása: név, cím, töltőáram (#7)",
            "Rokonlátogatás kalkulátor oldal (#6)"
        ],
        en: [
            "Full data export/import in settings (#8)",
            "Save and recall relatives: name, address, charging current (#7)",
            "Relative visit calculator page (#6)"
        ]
    },
    {
        date: "2026-11-29",
        hu: [
            "Apple touch ikon és web manifest iOS kezdőképernyőhöz (#5)",
            "Töltőfrissítés változásainak részletei (#4)"
        ],
        en: [
            "Apple touch icon and web manifest for the iOS home screen (#5)",
            "Charger details shown for refresh changes (#4)"
        ]
    },
    {
        date: "2026-11-26",
        hu: ["Töltőváltozások csoportosítása megye, majd típus szerint (#3)"],
        en: ["Charger changes grouped by county, then by type (#3)"]
    },
    {
        date: "2026-11-24",
        hu: [
            "A töltők IndexedDB-ben tárolódnak, fájltárolás optimalizálva",
            "JSON szépen formázva a tároló oldalon (#2)",
            "localStorage kezelő oldal (#1)"
        ],
        en: [
            "Chargers are stored in IndexedDB, file storage optimised",
            "JSON values formatted nicely on the storage page (#2)",
            "localStorage manager page (#1)"
        ]
    },
    {
        date: "2026-10-28",
        hu: [
            "Közeli töltők: térkép, fogyasztás szűrő, cím megadása, hibrid ár",
            "Apple Maps navigáció, távolság javítás"
        ],
        en: [
            "Nearby chargers: map, consumption filter, address input, hybrid price",
            "Apple Maps navigation, distance fix"
        ]
    },
    {
        date: "2026-10-27",
        hu: ["Közeli töltők oldal, worker frissítés"],
        en: ["Nearby chargers page, worker update"]
    },
    {
        date: "2026-10-19",
        hu: [
            "Demó mód",
            "Fogyasztási adatok mentése, az autó az alapértelmezett fogyasztási forrás",
            "Statisztikák fejlesztése (okt. 26.)"
        ],
        en: [
            "Demo mode",
            "Consumption data saving, the car is the default consumption source",
            "Statistics improvements (Oct 26)"
        ]
    },
    {
        date: "2026-10-06",
        hu: [
            "Statisztika oldal, mentett statisztikák, üzemanyag-fogyasztás alapú számítás",
            "Szebb felület, i18n javítások, az alapnyelv angol (okt. 7.)"
        ],
        en: [
            "Statistics page, saved statistics, fuel consumption based calculation",
            "Better UI, i18n fixes, default language set to English (Oct 7)"
        ]
    },
    {
        date: "2026-09-29",
        hu: ["Térkép a kezdőlapon, klíma, akkumulátor-limit javítás"],
        en: ["Map on the home page, air conditioning, battery limit fix"]
    },
    {
        date: "2026-09-10",
        hu: ["Fordítások (HU/EN), ikon, valós adatok"],
        en: ["Translations (HU/EN), icon, real data"]
    },
    {
        date: "2026-09-08",
        hu: [
            "Távolságszámítás, az autó parkolási pozíciója az eszköz helyzete helyett",
            "Apple Maps, jobb kalkulátor, üzemanyag-fogyasztás",
            "Kevesebb API-hívás gyorsítótárazással"
        ],
        en: [
            "Distance calculator, the car's parking position is used instead of the device position",
            "Apple Maps, better calculator, fuel consumption",
            "Fewer API calls thanks to further caching"
        ]
    },
    {
        date: "2026-09-07",
        hu: [
            "Első verzió: API hozzáférés, Cloudflare worker",
            "Töltési limit, akkumulátor gyorsítótár, jobb kezdőlap és mobil felület"
        ],
        en: [
            "First version: API access, Cloudflare worker",
            "Charge limit, battery cache, better home page and mobile UI"
        ]
    }
];

(function renderChangelog() {
    const root = document.getElementById("changelog");
    if (!root) return;
    const lang = currentLanguage();
    const dateFormat = new Intl.DateTimeFormat(getLocale(), { year: "numeric", month: "long", day: "numeric" });
    for (const entry of CHANGELOG) {
        const section = document.createElement("article");
        section.className = "cl-entry";
        const heading = document.createElement("h2");
        const time = document.createElement("time");
        time.dateTime = entry.date;
        time.textContent = dateFormat.format(new Date(entry.date));
        heading.append(time);
        const list = document.createElement("ul");
        for (const text of entry[lang] || entry.hu) {
            const li = document.createElement("li");
            li.textContent = text;
            list.append(li);
        }
        section.append(heading, list);
        root.append(section);
    }
})();
