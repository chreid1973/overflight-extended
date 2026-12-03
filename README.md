# Overflight Extended

Experimental compatibility diagnostics for Apple Aerial video wallpapers in Projectivy Launcher. Not affiliated with Apple, Projectivy or Aerial Views.

## Phase 1: CDN diagnostic

Deploy `worker.js` as a Cloudflare Worker (module syntax), or run `npx wrangler deploy` from a local checkout after authenticating. Open the deployed Worker URL with `/diagnostic` appended.

The endpoint checks legacy Apple HTTP and HTTPS, a newer Apple HTTPS H.264 asset from the Aerial Views tvOS 26 catalog, and a Google MP4 control. Each request asks for bytes 0–1023, uses manual redirects, and cancels the response body. A 206 with Content-Range indicates range support; 301/302/307/308 indicates a redirect; 5xx or an exception indicates a failed request but is not alone proof of a TLS error. A 200 does not prove range support. No arbitrary URL inputs, media proxy, or certificate bypass are implemented.

## Background

Fire TV Logcat reported `CertPathValidatorException: Trust anchor for certification path not found` during Overflight playback. Aerial Views documents Apple CDN certificate trust and HTTP-to-HTTPS redirects in its [network security configuration](https://github.com/theothernt/AerialViews/blob/master/app/src/main/res/xml/network_security_config.xml). Projectivy handles wallpaper playback separately. The Google control also failed on the device, so additional playback issues remain possible.

Phase 2 is contingent on diagnostic results, applicable hosting terms, and successful secure upstream connectivity. No video files are hosted here.

## Phase 2: Private catalog (v0.3.0)

The catalog contains 139 assets and five quality variants per asset, sourced from the [Aerial Views tvOS 26 resource](https://github.com/theothernt/AerialViews/blob/master/app/src/main/res/raw/tvos26.json). All upstream video URLs are fixed Apple HTTPS URLs. The catalog is bundled with the Worker; no remote catalog fetch occurs during playback.

Set the runtime secret `TEST_TOKEN` to a private random value of at least 24 characters. Use `/catalog.json?key=YOUR_TOKEN&quality=h264` as the Overflight media source. Supported quality values: `h264` (default), `1080`, `1080hdr`, `4k`, `4khdr`, `auto`. In auto mode the four native Overflight quality fields map to corresponding HEVC variants. Optionally append `&scene=space,nature,beach,city,sea` with the desired categories. Omit scene to include all categories. Keep URLs private because they contain the access token.

The existing `/test.json`, `/diagnostic`, and `/version` endpoints are retained. Video routes support GET, HEAD and single byte ranges; no arbitrary upstream URL inputs or TLS bypass. Video responses are marked private/no-store. Quality fallback covers absent catalog variants only, not runtime decoder or network failures.

Private experimental use only, subject to applicable Cloudflare terms and media rights. No public streaming launch is planned without reviewing those restrictions. The catalog has been structurally validated, but individual assets and the v0.3.0 deployment have not all been runtime-tested.

## v0.4.0: Configuration website

Open the deployed Worker root URL (`/`) to configure a private catalog. Enter your existing runtime `TEST_TOKEN`, choose categories, recorded time of day, quality and individual wallpapers, then copy the generated catalog URL into Overflight. The site defaults to native Overflight quality selection (`quality=auto`); existing API URLs without a quality parameter retain the previous H.264 default.

The catalog endpoint additionally supports `time=day,sunrise,sunset,night`, `ids` (comma-separated catalog IDs to include), and `exclude` (IDs to omit). Filters intersect. `/assets.json` exposes only public catalog metadata, not tokens or proxy URLs. The page uses no external scripts or browser storage. The token is included in authenticated URLs, so keep those URLs private. Existing test, diagnostic and video routes remain available. Visual previews and custom-domain binding are not included in this release. Deployment and browser testing remain required.
