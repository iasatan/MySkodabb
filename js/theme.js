(function () {
    var THEME_KEY = "myskodabb.theme";
    var THEMES = ["skoda", "modern", "oldschool", "retro", "corporate", "soul", "fourchan"];

    function loadTheme() {
        try {
            var stored = localStorage.getItem(THEME_KEY);
            return THEMES.indexOf(stored) >= 0 ? stored : "skoda";
        } catch (error) {
            return "skoda";
        }
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", THEMES.indexOf(theme) >= 0 ? theme : "skoda");
    }

    function saveTheme(theme) {
        if (THEMES.indexOf(theme) < 0) return;
        try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* tárolás nem elérhető */ }
        applyTheme(theme);
    }

    window.SKODA_THEMES = THEMES;
    window.loadTheme = loadTheme;
    window.saveTheme = saveTheme;
    applyTheme(loadTheme());
    // Szinkron betöltés, hogy a téma villogás nélkül, az oldal többi CSS-e után érvényesüljön.
    document.write('<link rel="stylesheet" href="css/themes.css" />');
})();
