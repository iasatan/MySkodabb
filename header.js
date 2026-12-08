const navToggle = document.querySelector(".nav-toggle");
const primaryNav = document.querySelector("#primary-nav");

if (primaryNav && !primaryNav.querySelector('a[href="nearby-chargers.html"]')) {
    const chargersLink = document.createElement("a");
    chargersLink.href = "nearby-chargers.html";
    chargersLink.dataset.i18n = "nav_chargers";
    chargersLink.textContent = t("nav_chargers");
    primaryNav.insertBefore(chargersLink, primaryNav.querySelector('a[href="statistics.html"]'));
}

if (primaryNav && !primaryNav.querySelector('a[href="charging.html"]')) {
    const chargingLink = document.createElement("a");
    chargingLink.href = "charging.html";
    chargingLink.dataset.i18n = "nav_charging";
    chargingLink.textContent = t("nav_charging");
    primaryNav.insertBefore(chargingLink, primaryNav.querySelector('a[href="calculator.html"]'));
}

if (primaryNav && !primaryNav.querySelector('a[href="relative.html"]')) {
    const relativeLink = document.createElement("a");
    relativeLink.href = "relative.html";
    relativeLink.dataset.i18n = "nav_relative";
    relativeLink.textContent = t("nav_relative");
    if (location.pathname.endsWith("/relative.html")) relativeLink.classList.add("active");
    primaryNav.insertBefore(relativeLink, primaryNav.querySelector('a[href="statistics.html"]'));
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
