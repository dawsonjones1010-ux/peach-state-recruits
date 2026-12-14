/* Buyer upload pages (/upload/ and /upload/pro/): for buyers who paid in Instagram DMs. No account, no payment.
   Reuses the order form's backend exactly: files go to the private "order-uploads" bucket under intake/<uuid>/
   and one row goes to public.order_intake (insert-only for visitors; only the owner can read), so the same owner
   alert and the same downstream hand-off apply. Rows are tagged source = 'dm_upload'.
   Collects only: photo, 3 clips (one slot each) plus optional backup clip links, player name, position, class (grad year), school, Instagram @, and optional additional information. */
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
  const countEl = $("upClipCount"), linksEl = $("upLinks"), addBtn = $("upAddClip");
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
  // Large clips go out in 4 MB resumable chunks (with retries) so a dropped Instagram
  // in-app connection can resume. Smaller files still use a plain POST, retried on drop.
  const putFile = (path, file, token, onBytes) => {
    if (!window.PSR_UPLOAD || !window.PSR_UPLOAD.putFile) return Promise.reject(new Error("The page couldn't load the uploader. Refresh and try again."));
    return window.PSR_UPLOAD.putFile({ sbUrl, key, token, path, file, onBytes });
  };

  const igHint = $("upIgHint");
  if (igHint && window.PSR_UPLOAD && window.PSR_UPLOAD.inInstagram && window.PSR_UPLOAD.inInstagram()) igHint.hidden = false;

  const safeName = (n, fallback, len) => String(n || "").toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-len) || fallback;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const photo = photoIn.files && photoIn.files[0], picked = chosenSlots(), clips = picked.map(x => x.file);
    const links = (linksEl ? linksEl.value : "").trim().slice(0, 2000);
    if (!photo) return say("Add a photo of the player.", true);
    if (!isImage(photo)) return say("The photo must be a JPG, PNG, HEIC or WebP image.", true);
    if (photo.size > MAX_PHOTO) return say("The photo is over 15 MB. Pick a smaller one.", true);
    if (clips.length < MIN_CLIPS && !links) {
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

    const btn = $("upSubmit"); btn.disabled = true;
    const folder = "intake/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
    const uploaded = []; let coverFile = null;
    const total = photo.size + clips.reduce((a, c) => a + c.size, 0); let done = 0;
    window.addEventListener("beforeunload", guard);
    try {
      let token = key;
      try { const ss = await sb.auth.getSession(); if (ss && ss.data && ss.data.session) token = ss.data.session.access_token; } catch (_) {}
      say(""); prog.hidden = false; setBar(0);
      const send = (path, f, label) => putFile(path, f, token, got => {
        const all = done + got; setBar(total ? all / total * 100 : 0);
        pmeta.textContent = `${label} · ${mb(all)} of ${mb(total)}`;
      }).then(() => { done += f.size; setBar(total ? done / total * 100 : 100); });
      const cpath = `${folder}/cover-${safeName(photo.name, "photo", 60)}`;
      pmeta.textContent = `Photo · starting, ${mb(total)} in all`;
      try { await send(cpath, photo, "Photo"); } catch (e) { throw new Error(`Couldn't upload the photo: ${e.message}`); }
      coverFile = { path: cpath, name: photo.name, size: photo.size, type: photo.type };
      for (let i = 0; i < picked.length; i++) {
        const x = picked[i], f = x.file;
        const path = `${folder}/${x.n}-${safeName(f.name, "clip", 80)}`;
        try { await send(path, f, `Clip ${i + 1} of ${picked.length}`); } catch (e) {
          if (isSizeErr(e.status, e.message)) {
            x.bad = true; renderClips();
            const err = new Error(SIZE_MSG);
            err.size = true;
            throw err;
          }
          throw new Error(`Couldn't upload clip ${x.n}: ${e.message}`);
        }
        uploaded.push({ path, name: f.name, size: f.size, type: f.type });
      }
      setBar(100); pmeta.textContent = "Upload finished. Saving your details…";
      const row = {
        source: "dm_upload", package: PKG,
        buyer_name: v("player_name"),          // required by the table; reuses the player's name, no extra contact is collected
        player_name: v("player_name"), grad_year: year, position: v("position"), school: v("school"),
        player_instagram: ig, cover_file: coverFile, files: uploaded,
        additional_info: v("additional_info").slice(0, 2000) || null,
        clip_links: links || null
      };
      const { error } = await sb.from("order_intake").insert(row);
      if (error) throw new Error(error.message);
      window.removeEventListener("beforeunload", guard); prog.hidden = true;
      form.hidden = true; $("upDone").hidden = false; $("upLead").hidden = true; $("upDone").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      window.removeEventListener("beforeunload", guard); prog.hidden = true; setBar(0); pmeta.textContent = "";
      btn.disabled = false;
      if (err && err.size) {
        say(SIZE_MSG, true);
        const bad = slots.find(x => x.bad);
        if (bad) bad.box.scrollIntoView({ block: "center", behavior: "smooth" });
      } else {
        const inIg = window.PSR_UPLOAD && window.PSR_UPLOAD.inInstagram && window.PSR_UPLOAD.inInstagram();
        const tip = inIg
          ? " Try again, or open this page in Safari (tap ••• then Open in Safari). If it still fails, DM @peachstaterecruits."
          : " Try again, or DM @peachstaterecruits on Instagram.";
        say(`${err.message || "Something went wrong."}${tip}`, true);
      }
    }
  });
})();
