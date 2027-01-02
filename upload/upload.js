/* Buyer upload pages (/upload/ and /upload/pro/): for buyers who paid in Instagram DMs. No account, no payment.
   Files go to the private "order-uploads" bucket under intake/<row id>/. The player's details are written to
   public.order_intake before the files finish, so a stopped upload is still listed and still notifies once.
   Later files update that same row. Visitors cannot read the row. Rows are tagged source = 'dm_upload'.
   Collects only: photo, clips (one slot each) plus optional backup clip links, player name, position, class (grad year), optional height (feet and inches) and weight (lbs), school, Instagram @,
   and optional additional information. */
(function () {
  "use strict";
  const C = window.PSR_CONFIG || {}, form = document.getElementById("upForm");
  if (!form) return;
  const $ = id => document.getElementById(id), status = $("upStatus");
  const MAX_CLIP = 50 * 1024 * 1024, MAX_PHOTO = 15 * 1024 * 1024;
  const key = C.supabasePublishableKey || C.supabaseAnonKey;
  const sb = window.supabase && C.supabaseUrl && key ? (window.PSR_SB || (window.PSR_SB = window.supabase.createClient(C.supabaseUrl, key))) : null;
  const say = (t, err) => { status.textContent = t; status.classList.toggle("err", !!err); };
  const mb = b => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";
  // The form says its package and clip limits (Basic page: 3 and 3; Pro page: pro, 8 and 1).
  const pkgParam = (new URLSearchParams(location.search).get("pkg") || "").toLowerCase();
  const PKG = form.dataset.pkg || (["basic", "pro", "elite"].includes(pkgParam) ? pkgParam : "other");
  const MAX_SLOTS = Number(form.dataset.maxClips) || 3, MIN_CLIPS = Number(form.dataset.minClips) || MAX_SLOTS;
  const photoIn = $("upPhoto");
  const isVideo = f => !f.type || /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
  const isImage = f => !f.type || /^image\/(jpeg|png|heic|heif|webp)$/.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name);

  photoIn.addEventListener("change", () => {
    const f = photoIn.files && photoIn.files[0], box = $("upPhotoBox"), img = $("upPhotoImg");
    if (!f) { box.hidden = true; $("upPhotoBtnT").textContent = "Choose a photo"; return; }
    $("upPhotoBtnT").textContent = "Change photo";
    $("upPhotoName").textContent = `${f.name} · ${mb(f.size)}${f.size > MAX_PHOTO ? " · too big (15 MB max)" : ""}`;
    img.removeAttribute("src"); img.hidden = false;
    img.onerror = () => { img.hidden = true; };
    try { if (img.dataset.u) URL.revokeObjectURL(img.dataset.u); img.dataset.u = URL.createObjectURL(f); img.src = img.dataset.u; } catch (_) { img.hidden = true; }
    box.hidden = false; say("");
  });
  const SIZE_MSG = "This clip is too big. Trim it to just the play (under 1 minute) and try again.";
  const isSizeErr = (status, msg) => {
    const m = String(msg || "").toLowerCase();
    return status === 413 || /payload too large|entitytoolarge|maximum size exceeded|exceeded the maximum allowed size/.test(m);
  };
  // Three separate slots (Clip 1, 2, 3), one video each: many phones only hand back one file from a multi-pick.
  // Pages with more than three (Pro) start with three showing and an "Add another clip" button for the rest.
  const slots = Array.from(form.querySelectorAll(".up-slot")).slice(0, MAX_SLOTS).map((box, i) => ({
    n: i + 1, file: null, bad: false, box, input: box.querySelector("input[type=file]"),
    t: box.querySelector(".up-drop-t"), s: box.querySelector(".up-drop-s"), rm: box.querySelector(".up-rm") }));
  const countEl = $("upClipCount"), linksEl = $("upLinks"), extraEl = $("upExtraDrive"), addBtn = $("upAddClip");
  const looksLikeUrl = raw => {
    const s = String(raw || "").trim();
    if (!s || /\s/.test(s)) return false;
    try {
      const u = new URL(/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) ? s : "https://" + s);
      return (u.protocol === "http:" || u.protocol === "https:") && !!u.hostname && u.hostname.indexOf(".") !== -1;
    } catch (_) { return false; }
  };
  const joinClipLinks = (extra, backup) => [extra, backup].filter(Boolean).join("\n").slice(0, 3000);
  const showNext = () => {
    const next = slots.find(x => x.box.hidden);
    if (next) { next.box.hidden = false; next.input.focus(); }
    if (addBtn) addBtn.hidden = !slots.some(x => x.box.hidden);
  };
  if (addBtn) { addBtn.addEventListener("click", showNext); addBtn.hidden = !slots.some(x => x.box.hidden); }
  const chosenSlots = () => slots.filter(x => x.file);
  const tooBig = x => x.file && (x.file.size > MAX_CLIP || x.bad);
  const anyBig = () => slots.some(tooBig);
  const renderClips = () => {
    slots.forEach(x => {
      const f = x.file, big = tooBig(x);
      x.box.classList.toggle("has-file", !!f); x.box.classList.toggle("bad", !!big);
      x.t.textContent = f ? `Clip ${x.n}: ${f.name}` : `Clip ${x.n}`;
      x.s.textContent = !f ? "Tap to pick a video" : big ? `${mb(f.size)} · ${SIZE_MSG}` : `${mb(f.size)} · tap to change`;
      x.rm.hidden = !f; x.rm.setAttribute("aria-label", `Remove clip ${x.n}`);
    });
    const n = chosenSlots().length;
    countEl.textContent = n ? (MIN_CLIPS < MAX_SLOTS ? `${n} clip${n === 1 ? "" : "s"} added (up to ${MAX_SLOTS}).` : `${n} of ${MAX_SLOTS} clips added.`) : "No clips chosen yet.";
  };
  slots.forEach(x => {
    x.input.addEventListener("change", () => {
      const f = x.input.files && x.input.files[0];
      x.input.value = ""; // so the same file can be picked again after removing it
      if (!f) return;
      x.file = f; x.bad = false;
      renderClips();
      if (anyBig()) say(SIZE_MSG, true); else say("");
    });
    x.rm.addEventListener("click", () => { x.file = null; x.bad = false; renderClips(); if (!anyBig()) say(""); x.input.focus(); });
  });
  renderClips();

  const sbUrl = String(C.supabaseUrl || "").replace(/\/+$/, "");
  const prog = $("upProg"), bar = $("upBar"), fill = $("upBarFill"), pmeta = $("upProgMeta");
  const setBar = pct => { pct = Math.max(0, Math.min(100, Math.round(pct))); fill.style.width = pct + "%"; bar.setAttribute("aria-valuenow", String(pct)); };
  const guard = e => { e.preventDefault(); e.returnValue = ""; return ""; };
  // Large clips go out in resumable chunks (with retries) so a dropped Instagram
  // in-app connection can resume. In-app browsers use 1 MB chunks. Smaller files
  // still use a plain POST, retried on drop.
  const putFile = (path, file, token, onBytes) => {
    if (!window.PSR_UPLOAD || !window.PSR_UPLOAD.putFile) return Promise.reject(new Error("The page couldn't load the uploader. Refresh and try again."));
    return window.PSR_UPLOAD.putFile({ sbUrl, key, token, path, file, onBytes });
  };

  const igHint = $("upIgHint");
  if (igHint && window.PSR_UPLOAD && window.PSR_UPLOAD.inInstagram && window.PSR_UPLOAD.inInstagram()) igHint.hidden = false;

  const sessionKey = "psr-intake-dm-" + PKG, draftKey = "psr-draft-dm-" + PKG;
  // Typed details are kept on the device as they type (14 days), so an Instagram reload or a closed tab loses nothing.
  const draftStore = window.PSR_INTAKE ? window.PSR_INTAKE.deviceStorage(window) : null;
  const draft = window.PSR_INTAKE && draftStore
    ? window.PSR_INTAKE.bindDraft(form, draftStore, draftKey, { maxAgeMs: window.PSR_INTAKE.DRAFT_MAX_AGE_MS }) : null;
  if (draft && draft.restore() && $("upBack")) $("upBack").hidden = false;
  if (draft) window.PSR_INTAKE.autoSaveDraft(form, draft, window);
  if (window.PSR && window.PSR.buyStep) window.PSR.buyStep.refField($("upRef"));
  let active = null;
  window.addEventListener("pagehide", () => {
    if (!active || active.done) return;
    window.PSR_INTAKE.keepalivePartial({ sbUrl: sbUrl, apiKey: key, id: active.id, token: active.token });
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const photo = photoIn.files && photoIn.files[0], picked = chosenSlots(), clips = picked.map(x => x.file);
    const backupLinks = (linksEl ? linksEl.value : "").trim().slice(0, 2000);
    const extraLink = (extraEl ? extraEl.value : "").trim().slice(0, 2000);
    if (extraLink && !looksLikeUrl(extraLink)) {
      if (extraEl) { extraEl.setAttribute("aria-invalid", "true"); extraEl.focus(); }
      return say("Paste a link that looks like a URL, such as a Google Drive folder link.", true);
    }
    if (extraEl) extraEl.removeAttribute("aria-invalid");
    const links = joinClipLinks(extraLink, backupLinks);
    if (!photo) return say("Add a photo of the player.", true);
    if (!isImage(photo)) return say("The photo must be a JPG, PNG, HEIC or WebP image.", true);
    if (photo.size > MAX_PHOTO) return say("The photo is over 15 MB. Pick a smaller one.", true);
    if (clips.length < MIN_CLIPS && !backupLinks) {
      const empty = slots.find(x => !x.file && !x.box.hidden); if (empty) empty.box.scrollIntoView({ block: "center", behavior: "smooth" });
      if (MIN_CLIPS < MAX_SLOTS) return say("Add at least one clip, or paste a link in the backup box.", true);
      return say(clips.length ? `Add Clip ${empty.n}, or paste a link to it in the backup box.` : "Add your three clips, one in each slot.", true);
    }
    const badType = picked.find(x => !isVideo(x.file));
    if (badType) return say(`Clip ${badType.n} isn't a video. Pick a video from your camera roll.`, true);
    const big = picked.find(x => x.file.size > MAX_CLIP);
    if (big) {
      renderClips(); big.box.scrollIntoView({ block: "center", behavior: "smooth" });
      return say(SIZE_MSG, true);
    }
    if (!sb) return say("The page couldn't connect. DM @peachstaterecruits on Instagram instead.", true);
    const v = k => String(new FormData(form).get(k) || "").trim();
    const year = Number(v("grad_year"));
    if (!(year >= 2024 && year <= 2045)) return say("Choose the graduation year.", true);
    const ig = v("player_instagram").replace(/^@+/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) return say("Enter the Instagram handle with letters, numbers, periods or underscores, like @name.", true);

    if (!window.PSR_INTAKE) return say("The page couldn't load the uploader. Refresh and try again.", true);
    const size = window.PSR_INTAKE.playerSize(v("height_ft"), v("height_in"), v("weight"));
    if (size.error) {
      const bad = $({ feet: "upHtFt", inches: "upHtIn", weight: "upWt" }[size.field]);
      if (bad) bad.focus();
      return say(size.error, true);
    }
    const btn = $("upSubmit"); btn.disabled = true;
    // "Who referred you?": blank, or a real Peach State username (the database checks it again).
    const refR = window.PSR && window.PSR.buyStep ? await window.PSR.buyStep.checkRefField(v("ref_username"), ig) : { ok: true, handle: null };
    if (!refR.ok) { btn.disabled = false; if ($("upRef")) { $("upRef").setAttribute("aria-invalid", "true"); $("upRef").focus(); } return say(refR.msg, true); }
    const total = photo.size + clips.reduce((a, c) => a + c.size, 0); let done = 0;
    if (draft) draft.save();
    window.addEventListener("beforeunload", guard);
    try {
      let authToken = key;
      try { const ss = await sb.auth.getSession(); if (ss && ss.data && ss.data.session) authToken = ss.data.session.access_token; } catch (_) {}
      say(""); prog.hidden = false; setBar(0);
      pmeta.textContent = `Saving your details… ${mb(total)} to send`;
      const labelFor = item => item.kind === "cover" ? "Photo" : `Clip ${item.n}`;
      await window.PSR_INTAKE.submitIntake({
        sb, storage: window.sessionStorage, sessionKey,
        row: {
          source: "dm_upload", package: PKG,
          ref_username: refR.handle || null,
          buyer_name: v("player_name"),          // required by the table; reuses the player's name, no extra contact is collected
          player_name: v("player_name"), grad_year: year, position: v("position"), school: v("school"),
          height: size.height, weight: size.weight,
          player_instagram: ig,
          additional_info: v("additional_info").slice(0, 2000) || null,
          clip_links: links || null
        },
        coverFile: photo,
        clips: picked.map(x => ({ file: x.file, n: x.n })),
        onReady: sub => { active = sub; },
        onStart: item => { pmeta.textContent = `${labelFor(item)} · ${mb(done)} of ${mb(total)}`; },
        onSkip: item => { done += item.file.size; setBar(total ? done / total * 100 : 100); pmeta.textContent = `${labelFor(item)} · ${mb(done)} of ${mb(total)}`; },
        putFile: (path, file) => putFile(path, file, authToken, got => {
          const all = done + got; setBar(total ? all / total * 100 : 0);
          pmeta.textContent = `${path.indexOf("/cover-") !== -1 ? "Photo" : "Clip"} · ${mb(all)} of ${mb(total)}`;
        }).then(() => { done += file.size; setBar(total ? done / total * 100 : 100); }, e => {
          if (isSizeErr(e && e.status, e && e.message)) {
            const err = new Error(SIZE_MSG);
            err.size = true; err.status = e.status;
            throw err;
          }
          throw e;
        })
      });
      if (active) active.done = true;
      setBar(100); pmeta.textContent = "Upload finished.";
      window.removeEventListener("beforeunload", guard); prog.hidden = true;
      if (draft) { draft.stop(); draft.clear(); }
      if (window.PSR && window.PSR.markPaidDone) window.PSR.markPaidDone();
      if ($("upBack")) $("upBack").hidden = true;
      form.hidden = true; $("upDone").hidden = false; $("upLead").hidden = true; $("upDone").focus();
      window.PSR_INTAKE.clearSaved(window.sessionStorage, sessionKey, draftKey);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      window.removeEventListener("beforeunload", guard); prog.hidden = true; setBar(0); pmeta.textContent = "";
      btn.disabled = false;
      if (err && err.size) {
        const slot = slots.find(x => x.n === err.clipNumber);
        if (slot) { slot.bad = true; renderClips(); slot.box.scrollIntoView({ block: "center", behavior: "smooth" }); }
        say(SIZE_MSG, true);
      } else {
        const inApp = window.PSR_UPLOAD && ((window.PSR_UPLOAD.inAppBrowser && window.PSR_UPLOAD.inAppBrowser())
          || (window.PSR_UPLOAD.inInstagram && window.PSR_UPLOAD.inInstagram()));
        const saved = active ? " Your details are saved." : "";
        const tip = inApp
          ? `${saved} Tap the menu (⋯) and open this page in Safari or Chrome, then try again. You can also send your clips in Instagram DMs to @peachstaterecruits.`
          : `${saved} Try the upload again, or DM @peachstaterecruits on Instagram.`;
        let msg = err && err.message || "Something went wrong.";
        if (err && err.step === "cover" && !/photo/i.test(msg)) msg = `Couldn't upload the photo: ${msg}`;
        if (err && err.step === "clip" && !/clip/i.test(msg)) msg = `Couldn't upload clip ${err.clipNumber}: ${msg}`;
        say(`${msg}${tip}`, true);
      }
    }
  });
})();
