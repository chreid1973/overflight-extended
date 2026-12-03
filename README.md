# Overflight Extended

Experimental compatibility diagnostics for Apple Aerial video wallpapers in Projectivy Launcher. Not affiliated with Apple, Projectivy or Aerial Views.

## Phase 1: CDN diagnostic

Deploy `worker.js` as a Cloudflare Worker (module syntax), or run `npx wrangler deploy` from a local checkout after authenticating. Open the deployed Worker URL with `/diagnostic` appended.

The endpoint checks legacy Apple HTTP and HTTPS, a newer Apple HTTPS H.264 asset from the Aerial Views tvOS 26 catalog, and a Google MP4 control. Each request asks for bytes 0–1023, uses manual redirects, and cancels the response body. A 206 with Content-Range indicates range support; 301/302/307/308 indicates a redirect; 5xx or an exception indicates a failed request but is not alone proof of a TLS error. A 200 does not prove range support. No arbitrary URL inputs, media proxy, or certificate bypass are implemented.

## Background

Fire TV Logcat reported `CertPathValidatorException: Trust anchor for certification path not found` during Overflight playback. Aerial Views documents Apple CDN certificate trust and HTTP-to-HTTPS redirects in its [network security configuration](https://github.com/theothernt/AerialViews/blob/master/app/src/main/res/xml/network_security_config.xml). Projectivy handles wallpaper playback separately. The Google control also failed on the device, so additional playback issues remain possible.

Phase 2 is contingent on diagnostic results, applicable hosting terms, and successful secure upstream connectivity. No video files are hosted here.
