/* Shared submit flow for /upload/, /upload/pro/ and /order-details.html.
   The player's details are inserted into order_intake before any file upload finishes.
   Each file that lands is then attached to that same row. A retry in this tab reuses the
   row and the intake/<id>/ folder, so it does not open a second folder or send a second
   notification. The upload token stays in sessionStorage; the database stores only its hash. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PSR_INTAKE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Keys save_order_intake_upload accepts in p_details. The live function (and
  // 20261215_order_intake_save_before_files.sql) stops at source; ref_username is
  // insert-only and must not be sent on a same-tab retry.
  const SAVE_DETAIL_KEYS = [
    "package", "buyer_name", "buyer_email", "buyer_phone", "player_name", "grad_year",
    "position", "school", "team", "location", "height", "weight", "player_instagram",
    "stats", "clip_links", "notes", "parent_ok", "metrics", "additional_info", "source"
  ];
  const DETAIL_KEYS = SAVE_DETAIL_KEYS.concat(["ref_username"]);

  // Optional height (feet + inches selects) and weight (lbs) from the upload pages.
  // Returns the strings saved to order_intake ("6'1\"" and "175"), or an error and the field to fix.
  function playerSize(feet, inches, weight) {
    const ft = String(feet == null ? "" : feet).trim(), inch = String(inches == null ? "" : inches).trim();
    const wt = String(weight == null ? "" : weight).trim().replace(/\s*(lbs?|pounds)\.?$/i, "").trim();
    if (ft && !/^[4-7]$/.test(ft)) return { error: "Choose the height in feet.", field: "feet" };
    if (inch && !/^(\d|1[01])$/.test(inch)) return { error: "Choose the height in inches.", field: "inches" };
    if (ft && !inch) return { error: "Choose inches for the height too (0 if it's even, like 6'0\").", field: "inches" };
    if (inch && !ft) return { error: "Choose feet for the height too.", field: "feet" };
    if (wt && !(/^\d{2,3}$/.test(wt) && Number(wt) >= 70 && Number(wt) <= 400)) {
      return { error: "Enter the weight in pounds, like 175.", field: "weight" };
    }
    return { height: ft ? ft + "'" + inch + '"' : null, weight: wt || null };
  }

  function safeName(name, fallback, len) {
    let s = String(name || "").toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
    s = s.slice(-len).replace(/^[-.]+/, "");
    if (!s || !/[a-z0-9]/.test(s)) s = fallback;
    return s.slice(0, len);
  }

  function coverPath(prefix, file) {
    return prefix + "/cover-" + safeName(file && file.name, "photo", 60);
  }

  function clipPath(prefix, n, file) {
    return prefix + "/" + n + "-" + safeName(file && file.name, "clip", 80);
  }

  function fileMeta(path, file) {
    return {
      path: path,
      name: String(file && file.name || "").slice(0, 180),
      size: file && file.size || 0,
      type: String(file && file.type || "").slice(0, 80)
    };
  }

  function alreadyStored(err) {
    if (!err) return false;
    const status = Number(err.status || err.statusCode || 0);
    const msg = String(err.message || err.error || "").toLowerCase();
    return status === 409 || /already exists|duplicate/.test(msg);
  }

  function isDenied(error) {
    if (!error) return false;
    const code = String(error.code || "");
    const msg = String(error.message || "").toLowerCase();
    return code === "42501" || msg.indexOf("not allowed") !== -1;
  }

  function randomToken() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    let out = "";
    for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
    return out;
  }

  function createIdentity() {
    const id = crypto.randomUUID();
    return { id: id, token: randomToken(), prefix: "intake/" + id };
  }

  function sha256Hex(text) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text))).then(buf => {
      const bytes = new Uint8Array(buf);
      let out = "";
      for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
      return out;
    });
  }

  function pickKeys(row, keys) {
    const out = {};
    keys.forEach(k => {
      if (row && Object.prototype.hasOwnProperty.call(row, k)) out[k] = row[k];
    });
    return out;
  }

  function detailsFromRow(row) {
    return pickKeys(row, DETAIL_KEYS);
  }

  function saveDetailsFromRow(row) {
    return pickKeys(row, SAVE_DETAIL_KEYS);
  }

  function storageSession(storage, key) {
    return {
      load() {
        try {
          const raw = storage.getItem(key);
          return raw ? JSON.parse(raw) : null;
        } catch (_) { return null; }
      },
      save(value) {
        try { storage.setItem(key, JSON.stringify(value)); } catch (_) {}
      },
      clear() {
        try { storage.removeItem(key); } catch (_) {}
      }
    };
  }

  function validSaved(saved) {
    return !!(saved && saved.id && saved.token && typeof saved.prefix === "string"
      && saved.prefix === "intake/" + saved.id);
  }

  async function recordProgress(sb, sub, patch) {
    const args = { p_id: sub.id, p_token: sub.token };
    if (patch.files) args.p_files = patch.files;
    if (patch.cover) args.p_cover_file = patch.cover;
    if (patch.upload_state) args.p_upload_state = patch.upload_state;
    if (patch.details) args.p_details = saveDetailsFromRow(patch.details);
    const { error } = await sb.rpc("save_order_intake_upload", args);
    if (error) {
      const wrapped = new Error(error.message || "Couldn't save your details.");
      wrapped.code = error.code;
      throw wrapped;
    }
  }

  async function beginOrResume(sb, session, row) {
    const details = detailsFromRow(row);
    const saved = session.load();
    if (validSaved(saved)) {
      try {
        await recordProgress(sb, saved, { upload_state: "uploading", details: saveDetailsFromRow(row) });
        return { id: saved.id, token: saved.token, prefix: saved.prefix, resumed: true };
      } catch (err) {
        if (!isDenied(err)) throw err;
        session.clear();
      }
    }
    const ident = createIdentity();
    const hash = await sha256Hex(ident.token);
    const insertRow = Object.assign({}, details, {
      id: ident.id,
      storage_prefix: ident.prefix,
      upload_token_hash: hash,
      upload_state: "uploading",
      files: [],
      cover_file: null
    });
    const inserted = await sb.from("order_intake").insert(insertRow, { returning: "minimal" });
    if (inserted.error) throw new Error(inserted.error.message || "Couldn't save your details.");
    session.save({ id: ident.id, token: ident.token, prefix: ident.prefix, done: [] });
    return { id: ident.id, token: ident.token, prefix: ident.prefix, resumed: false };
  }

  // Inserts the details first, then uploads. Throws after marking the row partial
  // when a file fails. Calls onReady once the row exists so the page can flush a
  // partial mark if the tab closes.
  async function submitIntake(opts) {
    const sb = opts.sb, storage = opts.storage, sessionKey = opts.sessionKey;
    if (!sb || !storage || !sessionKey) throw new Error("The page couldn't connect.");
    const session = storageSession(storage, sessionKey);
    const sub = await beginOrResume(sb, session, opts.row || {});
    if (opts.onReady) opts.onReady(sub);

    const plan = [];
    if (opts.coverFile) plan.push({ kind: "cover", file: opts.coverFile, path: coverPath(sub.prefix, opts.coverFile) });
    (opts.clips || []).forEach(c => {
      plan.push({ kind: "clip", file: c.file, n: c.n, path: clipPath(sub.prefix, c.n, c.file) });
    });

    const saved = session.load() || {};
    const done = new Set(Array.isArray(saved.done) ? saved.done : []);
    let files = [];
    let cover = null;
    try {
      for (let i = 0; i < plan.length; i++) {
        const item = plan[i];
        if (opts.onStart) opts.onStart(item, i, plan.length);
        const skipped = done.has(item.path);
        if (!skipped) {
          try {
            await opts.putFile(item.path, item.file);
          } catch (err) {
            if (!alreadyStored(err)) {
              const wrapped = err instanceof Error ? err : new Error(String(err && err.message || err || "Something went wrong."));
              wrapped.step = item.kind;
              wrapped.clipNumber = item.n;
              if (err && err.size) wrapped.size = true;
              if (err && err.status) wrapped.status = err.status;
              throw wrapped;
            }
          }
        } else if (opts.onSkip) {
          opts.onSkip(item, i, plan.length);
        }
        const meta = fileMeta(item.path, item.file);
        if (item.kind === "cover") cover = meta;
        else files.push(meta);
        done.add(item.path);
        session.save({ id: sub.id, token: sub.token, prefix: sub.prefix, done: Array.from(done) });
        await recordProgress(sb, sub, {
          files: item.kind === "clip" ? files.slice() : null,
          cover: item.kind === "cover" ? cover : null,
          upload_state: "uploading"
        });
        if (opts.onUploaded) opts.onUploaded(item, i, plan.length);
      }
      await recordProgress(sb, sub, { files: files.slice(), cover: cover, upload_state: "complete" });
      return { id: sub.id, prefix: sub.prefix, resumed: sub.resumed, files: files, cover: cover };
    } catch (err) {
      try {
        await recordProgress(sb, sub, {
          files: files.length ? files.slice() : null,
          cover: cover,
          upload_state: "partial"
        });
      } catch (_) {}
      throw err;
    }
  }

  function clearSaved(storage, sessionKey, draftKey) {
    try { storage.removeItem(sessionKey); } catch (_) {}
    if (draftKey) { try { storage.removeItem(draftKey); } catch (_) {} }
  }

  function keepalivePartial(opts) {
    if (!opts || !opts.sbUrl || !opts.apiKey || !opts.id || !opts.token) return;
    const fetchFn = opts.fetchImpl || (typeof fetch === "function" ? fetch : null);
    if (!fetchFn) return;
    const url = String(opts.sbUrl).replace(/\/+$/, "") + "/rest/v1/rpc/save_order_intake_upload";
    const body = JSON.stringify({ p_id: opts.id, p_token: opts.token, p_upload_state: "partial" });
    try {
      fetchFn(url, {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: opts.apiKey,
          Authorization: "Bearer " + opts.apiKey,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: body
      }).catch(function () {});
    } catch (_) {}
  }

  function collectDraft(fields) {
    const out = {};
    (fields || []).forEach(el => {
      if (!el || !el.name || el.type === "file" || el.type === "password") return;
      if (el.type === "checkbox") out[el.name] = !!el.checked;
      else out[el.name] = String(el.value == null ? "" : el.value).slice(0, 4000);
    });
    return out;
  }

  function applyDraft(fields, data) {
    if (!data || typeof data !== "object") return;
    (fields || []).forEach(el => {
      if (!el || !el.name || el.type === "file" || el.type === "password") return;
      if (!Object.prototype.hasOwnProperty.call(data, el.name)) return;
      const v = data[el.name];
      if (v != null && typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") return;
      if (el.type === "checkbox") el.checked = !!v;
      else el.value = v == null ? "" : String(v);
    });
  }

  // Typed fields saved on the device. opts.maxAgeMs drops a draft older than that.
  // restore() returns true when it put back at least one typed value.
  function bindDraft(form, storage, key, hooks, opts) {
    const maxAge = opts && opts.maxAgeMs;
    const fields = () => Array.prototype.slice.call(form.querySelectorAll("input, textarea, select"));
    const read = () => {
      const data = collectDraft(fields());
      if (hooks && hooks.read) {
        const extra = hooks.read();
        if (extra && typeof extra === "object") Object.keys(extra).forEach(k => { data[k] = extra[k]; });
      }
      return data;
    };
    // Only typed text counts: a package or class picked from a menu, or a ticked box, is not worth a "your details are back".
    const typedNames = () => {
      const out = {};
      fields().forEach(el => {
        if (el.name && el.tagName !== "SELECT" && el.type !== "checkbox" && el.type !== "radio" && el.type !== "file" && !(el.hasAttribute && el.hasAttribute("data-not-typed"))) out[el.name] = true;
      });
      return out;
    };
    const hasTyped = data => {
      const text = typedNames();
      return Object.keys(data || {}).some(k => {
        if (k === "_at") return false;
        const v = data[k];
        if (typeof v === "string") return !!text[k] && v.trim() !== "";
        if (v && typeof v === "object") return Object.keys(v).length > 0;
        return false;
      });
    };
    let off = false;
    return {
      save() {
        if (off) return;
        try {
          const data = read();
          if (!hasTyped(data)) return;
          data._at = Date.now();
          const json = JSON.stringify(data);
          if (json.length <= 30000) storage.setItem(key, json);
        } catch (_) {}
      },
      restore() {
        try {
          const raw = storage.getItem(key);
          if (!raw) return false;
          const data = JSON.parse(raw);
          if (maxAge && data && typeof data._at === "number" && Date.now() - data._at > maxAge) {
            storage.removeItem(key);
            return false;
          }
          applyDraft(fields(), data);
          if (hooks && hooks.write) hooks.write(data);
          return hasTyped(data);
        } catch (_) { return false; }
      },
      clear() { try { storage.removeItem(key); } catch (_) {} },
      stop() { off = true; }
    };
  }

  // Saves the draft as the buyer types and when the page is hidden or closed, so a reload
  // (the Instagram in-app browser can reload while photos or videos are picked) loses nothing typed.
  function autoSaveDraft(form, draft, win) {
    if (!form || !draft) return;
    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(() => draft.save(), 250); };
    form.addEventListener("input", later);
    form.addEventListener("change", later);
    if (win && win.addEventListener) {
      win.addEventListener("pagehide", () => draft.save());
      if (win.document && win.document.addEventListener) {
        win.document.addEventListener("visibilitychange", () => { if (win.document.visibilityState === "hidden") draft.save(); });
      }
    }
  }

  // localStorage keeps the draft if the tab is closed or the in-app browser starts over; sessionStorage if it can't.
  function deviceStorage(win) {
    try {
      const ls = win && win.localStorage;
      if (ls) { ls.setItem("psr_ls_test", "1"); ls.removeItem("psr_ls_test"); return ls; }
    } catch (_) {}
    try { return (win && win.sessionStorage) || null; } catch (_) { return null; }
  }

  return {
    safeName: safeName,
    playerSize: playerSize,
    coverPath: coverPath,
    clipPath: clipPath,
    fileMeta: fileMeta,
    alreadyStored: alreadyStored,
    isDenied: isDenied,
    createIdentity: createIdentity,
    sha256Hex: sha256Hex,
    detailsFromRow: detailsFromRow,
    saveDetailsFromRow: saveDetailsFromRow,
    SAVE_DETAIL_KEYS: SAVE_DETAIL_KEYS,
    submitIntake: submitIntake,
    clearSaved: clearSaved,
    keepalivePartial: keepalivePartial,
    collectDraft: collectDraft,
    applyDraft: applyDraft,
    bindDraft: bindDraft,
    autoSaveDraft: autoSaveDraft,
    deviceStorage: deviceStorage,
    DRAFT_MAX_AGE_MS: 14 * 24 * 3600 * 1000
  };
});
