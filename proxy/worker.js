// Cloudflare Worker: CORS proxy a MyŠkoda Public API elé.
// A böngésző az X-API-Key fejléc miatt preflightot küldene, az OPTIONS viszont
// nem viszi magával a kulcsot -> 401. Itt a kulcs query paraméterben érkezik,
// így nincs preflight, és a fejlécet a worker teszi rá.

const UPSTREAM = "https://public.api.connect.skoda-auto.cz";
const ALLOWED_ORIGIN = "https://iasatan.github.io";
const VEHICLE_PATH = /^\/api\/v1\/vehicles\/[A-HJ-NPR-Z0-9]{17}$/;
const CHARGING_LIMIT_PATH = /^\/api\/v1\/vehicles\/[A-HJ-NPR-Z0-9]{17}\/charging\/limit$/;
const AIR_CONDITIONING_PATH = /^\/api\/v1\/vehicles\/[A-HJ-NPR-Z0-9]{17}\/air-conditioning\/(start|stop)$/;

function corsHeaders(origin = ALLOWED_ORIGIN) {
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        "Access-Control-Expose-Headers": "X-API-Key-Expires-At, RateLimit-Remaining, RateLimit-Limit, RateLimit-Reset, Retry-After",
        "Vary": "Origin"
    };
}

function withCors(upstream, origin = ALLOWED_ORIGIN) {
    const headers = new Headers(upstream.headers);
    for (const [key, value] of Object.entries(corsHeaders(origin))) {
        headers.set(key, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
}

async function fetchChargerCatalog(pathname) {
    try {
        const upstream = await fetch("https://olcsontoltok.hu/api" + pathname, {
            headers: { "Accept": "application/json", "User-Agent": "MySkodaBB/1.0" }, redirect: "manual"
        });
        if (upstream.status >= 300 && upstream.status < 400) {
            return new Response("Charger catalogue redirected unexpectedly", { status: 502, headers: corsHeaders("*") });
        }
        return withCors(upstream, "*");
    } catch {
        return new Response("Charger catalogue unavailable", { status: 502, headers: corsHeaders("*") });
    }
}

export default {
    async fetch(request) {
        const url = new URL(request.url);
        const publicCatalogue = /^\/chargers\/map-catalog(?:\/delta)?$/.test(url.pathname);
        if (request.method === "OPTIONS") {
            return new Response(null, { status: 204, headers: corsHeaders(publicCatalogue ? "*" : ALLOWED_ORIGIN) });
        }

        if (request.method === "GET" && publicCatalogue) {
            return fetchChargerCatalog(url.pathname);
        }
        const apiKey = url.searchParams.get("apiKey");
        if (!apiKey) {
            return new Response("Missing apiKey", { status: 400, headers: corsHeaders() });
        }

        if (request.method === "PUT" && CHARGING_LIMIT_PATH.test(url.pathname)) {
            const upstream = await fetch(UPSTREAM + url.pathname, {
                method: "PUT",
                headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
                body: await request.text()
            });
            return withCors(upstream);
        }

        if (request.method === "POST" && AIR_CONDITIONING_PATH.test(url.pathname)) {
            const upstream = await fetch(UPSTREAM + url.pathname, {
                method: "POST",
                headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
                body: await request.text() || undefined
            });
            return withCors(upstream);
        }

        if (request.method !== "GET") {
            return new Response("Method not allowed", { status: 405, headers: corsHeaders() });
        }
        if (!VEHICLE_PATH.test(url.pathname)) {
            return new Response("Not found", { status: 404, headers: corsHeaders() });
        }

        const target = new URL(UPSTREAM + url.pathname);
        const include = url.searchParams.get("include");
        if (include) {
            target.searchParams.set("include", include);
        }

        const upstream = await fetch(target.toString(), {
            headers: { "X-API-Key": apiKey }
        });
        return withCors(upstream);
    }
};
