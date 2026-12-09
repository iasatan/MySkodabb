const navToggle = document.querySelector(".nav-toggle");
const primaryNav = document.querySelector("#primary-nav");

if (primaryNav) {
    const navItems = [
        ["index.html", "nav_home"],
        ["climate.html", "nav_climate"],
        ["charging.html", "nav_charging"],
        ["calculator.html", "nav_calculator"],
        ["nearby-chargers.html", "nav_chargers"],
        ["statistics.html", "nav_statistics"],
        ["settings.html", "nav_settings"]
    ];
    const currentPage = location.pathname.split("/").pop() || "index.html";
    const calculatorPages = new Set(["calculator.html", "charging-calculator.html", "relative.html", "gross.html"]);
    const settingsPages = new Set(["settings.html", "data.html", "storage.html", "changelog.html"]);

    primaryNav.replaceChildren(...navItems.map(([href, i18nKey]) => {
        const link = document.createElement("a");
        link.href = href;
        link.dataset.i18n = i18nKey;
        link.textContent = t(i18nKey);

        const isActive =
            currentPage === href ||
            (href === "calculator.html" && calculatorPages.has(currentPage)) ||
            (href === "settings.html" && settingsPages.has(currentPage));
        if (isActive) {
            link.classList.add("active");
            link.setAttribute("aria-current", "page");
        }
        return link;
    }));
}

if (isDemoMode()) {
    const notice = document.createElement("p");
    notice.className = "hint demo-notice";
    notice.setAttribute("role", "status");
    const settingsLink = document.createElement("a");
    settingsLink.href = "settings.html";
    settingsLink.textContent = t("credentials_missing");
    notice.append(t("demo_notice") + " ", settingsLink);
    (document.querySelector("main .page") || document.querySelector("main"))?.prepend(notice);
}

if (navToggle && primaryNav) {
    navToggle.addEventListener("click", () => {
        const isOpen = primaryNav.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    primaryNav.addEventListener("click", (event) => {
        if (event.target.closest("a")) {
            primaryNav.classList.remove("is-open");
            navToggle.setAttribute("aria-expanded", "false");
        }
    });
}

(() => {
    const topbar = document.querySelector(".topbar");
    if (!topbar) return;
    const testMatch = location.pathname.match(/^(.*?\/)test(\/|$)/);
    const isBeta = Boolean(testMatch);
    const base = isBeta ? testMatch[1] : location.pathname.replace(/[^/]*$/, "");
    const brandSub = topbar.querySelector(".brand-sub");
    if (isBeta && brandSub) brandSub.textContent = "Utility beta";
    document.title = isBeta ? document.title.replace(/Škoda Utility|MySkodabb/, "Škoda Utility beta") : document.title;

    const link = document.createElement("a");
    link.className = "env-switch" + (isBeta ? " is-beta" : "");
    link.href = isBeta ? base : base + "test/";
    link.textContent = isBeta ? "Škoda Utility beta → stabil verzió" : "Beta verzió →";
    topbar.querySelector(".brand")?.after(link);
})();
