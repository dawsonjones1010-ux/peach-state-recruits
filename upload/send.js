/* Shared upload sender for /upload/, /upload/pro/, and the order form.
   Large clips use TUS (chunked, retries) so a dropped Instagram in-app
   connection can resume instead of failing the whole send. Smaller files use
   a plain POST with retries, the same endpoint as before. In-app browsers
   (Instagram, Facebook, TikTok) use 1 MB chunks and extra retries. */
(function (w) {
  "use strict";
  const CHUNK_DEFAULT = 4 * 1024 * 1024;
  const CHUNK_IN_APP = 1024 * 1024;
  const TUS_MIN_DEFAULT = 4 * 1024 * 1024;
  const TUS_MIN_IN_APP = 1024 * 1024;
  const ATTEMPTS = 6;
  const IN_APP_UA = /Instagram|FBAN|FBAV|musical_ly|TikTok/i;
  const IN_APP_VIDEO_MSG = "The video didn't finish uploading. Tap the menu (⋯) and open this page in Safari or Chrome, then try again. You can also send your clips in Instagram DMs to @peachstaterecruits.";

  const ua = () => String(w.navigator && w.navigator.userAgent || "");
  const inAppBrowser = () => IN_APP_UA.test(ua());
  const chunkSize = () => inAppBrowser() ? CHUNK_IN_APP : CHUNK_DEFAULT;
  const tusMin = () => inAppBrowser() ? TUS_MIN_IN_APP : TUS_MIN_DEFAULT;
  const backoffMs = n => Math.min(4000, 400 * Math.pow(2, Math.max(0, n - 1)));

  const b64 = s => btoa(unescape(encodeURIComponent(String(s))));
  const mimeOf = file => {
    const t = String(file.type || "").toLowerCase();
    if (t && t !== "application/octet-stream") return t;
    const n = String(file.name || "").toLowerCase();
    if (/\.mov$/.test(n)) return "video/quicktime";
    if (/\.m4v$/.test(n)) return "video/x-m4v";
    if (/\.mp4$/.test(n)) return "video/mp4";
    if (/\.webm$/.test(n)) return "video/webm";
    if (/\.png$/.test(n)) return "image/png";
    if (/\.webp$/.test(n)) return "image/webp";
    if (/\.jpe?g$/.test(n)) return "image/jpeg";
    if (/\.heic$/.test(n)) return "image/heic";
    if (/\.heif$/.test(n)) return "image/heif";
    return t || "application/octet-stream";
  };
  const isVideo = file => /^video\//.test(mimeOf(file)) || /\.(mov|mp4|m4v|webm)$/i.test(String(file && file.name || ""));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const raceTime = (p, ms, msg) => Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))
  ]);
  const dropMsg = "the connection dropped";
  const isDrop = err => {
    const m = String(err && err.message || err || "").toLowerCase();
    const st = err && err.status;
    return /connection dropped|interrupted|timed out|timeout|network|failed to fetch|load failed/.test(m)
      || st === 0 || st === 408 || st === 429 || st === 500 || st === 502 || st === 503 || st === 504;
  };
  const xhrTimeout = size => Math.min(10 * 60 * 1000, Math.max(90 * 1000, 20000 + Math.ceil(size / 1024) * 30));

  const xhr = (opts) => new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(opts.method, opts.url);
    Object.keys(opts.headers || {}).forEach(k => x.setRequestHeader(k, opts.headers[k]));
    x.timeout = opts.timeout || 120000;
    x.responseType = opts.responseType || "text";
    if (opts.onBytes && x.upload) {
      x.upload.onprogress = ev => { if (ev.lengthComputable) opts.onBytes(ev.loaded); };
    }
    x.onload = () => {
      const h = name => x.getResponseHeader(name);
      if (x.status >= 200 && x.status < 300) return resolve({ status: x.status, body: x.response, header: h, xhr: x });
      let m = "";
      try {
        const t = typeof x.response === "string" ? x.response : "";
        const j = JSON.parse(t);
        m = j.message || j.error || j.msg || "";
      } catch (_) {}
      const err = new Error(m || `upload failed (${x.status})`);
      err.status = x.status;
      reject(err);
    };
    x.onerror = () => reject(new Error(dropMsg));
    x.onabort = () => reject(new Error("the upload was interrupted"));
    x.ontimeout = () => reject(new Error("the upload timed out"));
    x.send(opts.body == null ? null : opts.body);
  });

  const putDirect = async ({ sbUrl, key, token, path, file, onBytes }) => {
    const url = `${sbUrl}/storage/v1/object/order-uploads/${path.split("/").map(encodeURIComponent).join("/")}`;
    const type = mimeOf(file);
    let last;
    for (let i = 0; i < ATTEMPTS; i++) {
      try {
        let sent = 0;
        await xhr({
          method: "POST",
          url,
          timeout: xhrTimeout(file.size),
          headers: {
            apikey: key,
            Authorization: "Bearer " + token,
            "x-upsert": "false",
            "cache-control": "max-age=3600",
            "Content-Type": type
          },
          body: file,
          onBytes: n => { sent = n; if (onBytes) onBytes(Math.min(n, file.size)); }
        });
        if (onBytes) onBytes(file.size);
        return;
      } catch (err) {
        last = err;
        if (!isDrop(err) || i === ATTEMPTS - 1) throw err;
        if (onBytes) onBytes(0);
        await wait(backoffMs(i + 1));
      }
    }
    throw last || new Error(dropMsg);
  };

  const tusMeta = (path, file) => {
    const type = mimeOf(file);
    const parts = [
      ["bucketName", "order-uploads"],
      ["objectName", path],
      ["contentType", type],
      ["cacheControl", "3600"]
    ];
    return parts.map(([k, v]) => k + " " + b64(v)).join(",");
  };

  const putTus = async ({ sbUrl, key, token, path, file, onBytes }) => {
    const endpoint = `${sbUrl}/storage/v1/upload/resumable`;
    const auth = {
      apikey: key,
      Authorization: "Bearer " + token,
      "x-upsert": "false",
      "Tus-Resumable": "1.0.0"
    };
    let offset = 0;
    try {
      const created = await xhr({
        method: "POST",
        url: endpoint,
        timeout: 60000,
        headers: Object.assign({}, auth, {
          "Upload-Length": String(file.size),
          "Upload-Metadata": tusMeta(path, file)
        })
      });
      let loc = created.header("Location") || created.header("location");
      if (!loc) throw new Error("upload failed (no resume URL)");
      if (loc.startsWith("/")) loc = sbUrl + loc;

      const head = async () => {
        try {
          const r = await xhr({
            method: "HEAD",
            url: loc,
            timeout: 30000,
            headers: auth
          });
          const off = parseInt(r.header("Upload-Offset") || r.header("upload-offset") || "0", 10);
          if (!isNaN(off)) offset = off;
        } catch (_) {}
      };

      const chunk = chunkSize();
      let tries = 0;
      while (offset < file.size) {
        const end = Math.min(offset + chunk, file.size);
        const piece = file.slice(offset, end);
        try {
          const r = await xhr({
            method: "PATCH",
            url: loc,
            timeout: xhrTimeout(end - offset),
            headers: Object.assign({}, auth, {
              "Content-Type": "application/offset+octet-stream",
              "Upload-Offset": String(offset)
            }),
            body: piece,
            onBytes: n => { if (onBytes) onBytes(Math.min(offset + n, file.size)); }
          });
          const next = parseInt(r.header("Upload-Offset") || r.header("upload-offset") || String(end), 10);
          offset = !isNaN(next) ? next : end;
          tries = 0;
          if (onBytes) onBytes(offset);
        } catch (err) {
          if (!isDrop(err) || ++tries >= ATTEMPTS) throw err;
          await wait(backoffMs(tries));
          await head();
          if (onBytes) onBytes(offset);
        }
      }
      return offset;
    } catch (err) {
      if (err && typeof err === "object") err.uploaded = offset;
      throw err;
    }
  };

  const ensureReadable = async file => {
    try {
      const buf = await raceTime(file.slice(0, 64).arrayBuffer(), 12000, "timed out reading the file");
      if (!buf || !buf.byteLength) throw new Error("empty");
    } catch (err) {
      throw new Error("This clip isn't ready to send. If it's in iCloud, wait for it to download and try again. If you're in Instagram, open this page in Safari (tap ••• then Open in Safari).");
    }
  };

  const wrapInAppVideo = (file, err) => {
    if (!(isVideo(file) && inAppBrowser())) return err;
    const wrapped = new Error(IN_APP_VIDEO_MSG);
    wrapped.status = err && err.status;
    wrapped.cause = err;
    return wrapped;
  };

  const putFile = async ({ sbUrl, key, token, path, file, onBytes }) => {
    try {
      await ensureReadable(file);
      if (file.size >= tusMin()) {
        try {
          await putTus({ sbUrl, key, token, path, file, onBytes });
          return;
        } catch (err) {
          const uploaded = Number(err && err.uploaded) || 0;
          const missing = err && (err.status === 404 || err.status === 405 || /resume URL|not found|method not allowed/.test(String(err.message || "")));
          // If resumable upload never started, or isn't available, fall back once to a retried single POST.
          if (missing || uploaded === 0) {
            await putDirect({ sbUrl, key, token, path, file, onBytes });
            return;
          }
          throw err;
        }
      }
      await putDirect({ sbUrl, key, token, path, file, onBytes });
    } catch (err) {
      throw wrapInAppVideo(file, err);
    }
  };

  const inInstagram = () => inAppBrowser() || /IABMV/i.test(ua());

  w.PSR_UPLOAD = { putFile, mimeOf, inInstagram, inAppBrowser, chunkSize, tusMin };
})(window);
