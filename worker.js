import catalog from "./catalog.json";
import page from "./config.html";
import configScript from "./config-script.txt";
const sources = {
  appleLegacyHttp: "http://sylvan.apple.com/Aerials/2x/Videos/comp_C001_C005_PS_v01_SDR_PS_20180925_SDR_2K_HEVC.mov",
  appleLegacyHttps: "https://sylvan.apple.com/Aerials/2x/Videos/comp_C001_C005_PS_v01_SDR_PS_20180925_SDR_2K_HEVC.mov",
  appleModernHttps: "https://sylvan.apple.com/itunes-assets/Aerials116/v4/97/e9/06/97e90616-1227-c670-6118-bd5ae991b43b/comp_GMT026_363A_103NC_E1027_KOREA_JAPAN_NIGHT_v18_SDR_PS_20180907_SDR_2K_AVC.mov",
  control: "https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
};

async function probe(name, url) {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      method: "GET", redirect: "manual",
      headers: { Range: "bytes=0-1023", "Accept-Encoding": "identity" },
      signal: controller.signal
    });
    const result = {
      name, url, status: response.status,
      location: response.headers.get("location"),
      contentType: response.headers.get("content-type"),
      contentLength: response.headers.get("content-length"),
      contentRange: response.headers.get("content-range"),
      acceptRanges: response.headers.get("accept-ranges"),
      rangeHonored: response.status === 206 && !!response.headers.get("content-range"),
      elapsedMs: Date.now() - start
    };
    // Do not relay or download the full video, even if Range is ignored.
    if (response.body) await response.body.cancel();
    return result;
  } catch (error) {
    return { name, url, error: String(error), elapsedMs: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

const plain = (message, status = 200) => new Response(message, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
async function serveTest(request, env, url) {
  const token = env.TEST_TOKEN;
  if (!token || token.length < 24) return plain("Test disabled: configure TEST_TOKEN (at least 24 characters).", 503);
  if (url.searchParams.get("key") !== token) return plain("Not found", 404);
  if (url.pathname === "/test.json") {
    if (request.method !== "GET") return plain("Method not allowed", 405);
    const video = new URL("/test/video.mov", url.origin);
    video.searchParams.set("key", token);
    const uri = video.toString();
    return new Response(JSON.stringify([{ title: "Korea and Japan Night - proxy test", location: "Space", url_1080p: uri, url_1080p_hdr: uri, url_4k: uri, url_4k_hdr: uri }]), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
  return streamVideo(request, sources.appleModernHttps);
}
async function streamVideo(request, upstreamUrl) {
  if (!["GET", "HEAD"].includes(request.method)) return plain("Method not allowed", 405);
  const headers = new Headers({ "Accept-Encoding": "identity" });
  const range = request.headers.get("Range");
  if (range) {
    if (!/^bytes=(?:[0-9]+-[0-9]*|-[0-9]+)$/.test(range)) return plain("Only a single byte range is supported", 400);
    headers.set("Range", range);
  }
  for (const name of ["If-Range", "If-None-Match", "If-Modified-Since"]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  try {
    const upstream = await fetch(upstreamUrl, { method: request.method, headers, redirect: "manual", cf: { cacheTtl: 0 } });
    if (![200, 206, 304, 416].includes(upstream.status)) {
      if (upstream.body) await upstream.body.cancel();
      return plain("Upstream returned " + upstream.status, 502);
    }
    const out = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    for (const name of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified", "Content-Encoding"]) {
      const value = upstream.headers.get(name);
      if (value !== null) out.set(name, value);
    }
    return new Response(request.method === "HEAD" || upstream.status === 304 ? null : upstream.body, { status: upstream.status, headers: out });
  } catch (error) {
    return plain("Upstream connection failed", 502);
  }
}

function authorized(env, url) {
  return typeof env.TEST_TOKEN === "string" && env.TEST_TOKEN.length >= 24 && url.searchParams.get("key") === env.TEST_TOKEN;
}
function catalogFeed(request, env, url) {
  if (!authorized(env, url)) return plain("Not found", 404);
  if (request.method !== "GET") return plain("Method not allowed", 405);
  const mode = url.searchParams.get("quality") || "h264";
  if (!["h264","1080","1080hdr","4k","4khdr","auto"].includes(mode)) return plain("Invalid quality", 400);
  const scenes = (url.searchParams.get("scene") || "").split(",").filter(Boolean);
  if (scenes.some(s => !["space","nature","beach","city","sea"].includes(s))) return plain("Invalid scene", 400);
  const times = (url.searchParams.get("time") || "").split(",").filter(Boolean);
  if (times.some(t => !["day","sunrise","sunset","night"].includes(t))) return plain("Invalid time", 400);
  const ids = (url.searchParams.get("ids") || "").split(",").filter(Boolean);
  const excluded = (url.searchParams.get("exclude") || "").split(",").filter(Boolean);
  const known = new Set(catalog.map(x => x.id));
  if ([...ids,...excluded].some(id => !known.has(id))) return plain("Invalid wallpaper ID", 400);
  const include = new Set(ids), exclude = new Set(excluded);
  const videoUrl = (asset, quality) => {
    const fallback = [quality,"1080","h264"].find(q => asset.urls[q]);
    if (!fallback) return "";
    const target = new URL("/video/" + asset.id + "/" + fallback + ".mov", url.origin);
    target.searchParams.set("key", env.TEST_TOKEN);
    return target.toString();
  };
  const data = catalog.filter(x => (!scenes.length || scenes.includes(x.scene)) && (!times.length || times.includes(x.time)) && (!include.size || include.has(x.id)) && !exclude.has(x.id)).map(x => {
    const q = mode === "auto" ? ["1080","1080hdr","4k","4khdr"] : [mode,mode,mode,mode];
    return { title: x.title, location: x.scene, url_1080p: videoUrl(x,q[0]), url_1080p_hdr: videoUrl(x,q[1]), url_4k: videoUrl(x,q[2]), url_4k_hdr: videoUrl(x,q[3]) };
  });
  return new Response(JSON.stringify(data), { headers: { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"private, no-store" } });
}
async function serveCatalogVideo(request, env, url) {
  if (!authorized(env,url)) return plain("Not found",404);
  const match = /^\/video\/([a-f0-9-]+)\/(h264|1080|1080hdr|4k|4khdr)\.mov$/.exec(url.pathname);
  const asset = match && catalog.find(x => x.id === match[1]);
  const upstream = asset && asset.urls[match[2]];
  if (!upstream) return plain("Not found",404);
  return streamVideo(request,upstream);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/version") {
      return new Response(JSON.stringify({ version: "0.4.0", phase: "private-configurator", catalogCount: catalog.length, testTokenConfigured: typeof env.TEST_TOKEN === "string" && env.TEST_TOKEN.length >= 24 }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (path === "/catalog.json") return catalogFeed(request, env, url);
    if (path.startsWith("/video/")) return serveCatalogVideo(request, env, url);
    if (path === "/test.json" || path === "/test/video.mov") return serveTest(request, env, url);
    if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
    const webHeaders = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
    if (path === "/") return new Response(page, { headers: { ...webHeaders, "Content-Type": "text/html; charset=utf-8" } });
    if (path === "/config.js") return new Response(configScript, { headers: { ...webHeaders, "Content-Type": "text/javascript; charset=utf-8" } });
    if (path === "/assets.json") return new Response(JSON.stringify(catalog.map(({id,title,scene,time}) => ({id,title,scene,time}))), { headers: { ...webHeaders, "Content-Type": "application/json; charset=utf-8" } });
    if (path !== "/diagnostic") return new Response("Not found", { status: 404 });
    const results = await Promise.all(Object.entries(sources).map(([name,url]) => probe(name,url)));
    return new Response(JSON.stringify({ testedAt: new Date().toISOString(), colo: request.cf?.colo ?? null, note: "HTTP response evidence only; TLS internals are not exposed by fetch. Redirects are not followed. Diagnostic requests do not proxy media.", results }, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  }
};
