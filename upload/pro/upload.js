/* Buyer upload page (/upload/pro/): Pro package ($49.99, up to 8 clips). For buyers who paid in Instagram DMs. No account, no payment.
   Reuses the order form's backend exactly: files go to the private "order-uploads" bucket under intake/<uuid>/
   and one row goes to public.order_intake (insert-only for visitors; only the owner can read), so the same owner
   alert and the same downstream hand-off apply. Rows are tagged source = 'dm_upload'.
   Collects only: photo, 3 clips, player name, position, class (grad year), school, Instagram @, and optional additional information. */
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
  const PKG = "pro";
  const MAX_SLOTS = 8, MIN_CLIPS = 1;
  const photoIn = $("upPhoto"), clipsIn = $("upClips");
  let chosen = []; // clips picked so far, in the order picked (File objects); the picker can be used more than once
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
  const badIdx = new Set(); // indexes of clips the server said were too big
  const countEl = $("upClipCount"), listEl = $("upClipList"), clipsBtnT = $("upClipsBtnT");
  const anyBig = () => chosen.some(f => f.size > MAX_CLIP);
  const renderClips = () => {
    listEl.textContent = "";
    chosen.forEach((f, i) => {
      const tooBig = f.size > MAX_CLIP || badIdx.has(i);
      const li = document.createElement("li"); li.className = "up-file" + (tooBig ? " bad" : "");
      const t = document.createElement("span"); t.className = "up-file-t";
      t.textContent = tooBig ? `${f.name} · ${mb(f.size)} · ${SIZE_MSG}` : `${f.name} · ${mb(f.size)}`;
      const rm = document.createElement("button"); rm.type = "button"; rm.className = "up-rm"; rm.textContent = "Remove";
      rm.setAttribute("aria-label", `Remove ${f.name}`);
      rm.addEventListener("click", () => { chosen.splice(i, 1); badIdx.clear(); renderClips(); if (!anyBig()) say(""); clipsIn.focus(); });
      li.append(t, rm); listEl.appendChild(li);
    });
    const n = chosen.length;
    countEl.textContent = n ? `${n} of ${MAX_SLOTS} clip${MAX_SLOTS === 1 ? "" : "s"} chosen.` : "No clips chosen yet.";
    clipsBtnT.textContent = n >= MAX_SLOTS ? "Replace clips" : n ? "Add more clips" : `Choose up to ${MAX_SLOTS} clips`;
  };
  clipsIn.addEventListener("change", () => {
    const picked = Array.from(clipsIn.files || []);
    clipsIn.value = ""; // so the same file can be picked again after removing it
    if (!picked.length) return;
    badIdx.clear();
    // choosing a full set again starts over; otherwise new picks are added to the ones already chosen
    if (chosen.length >= MAX_SLOTS) chosen = [];
    let skipped = 0;
    for (const f of picked) {
      if (chosen.some(c => c.name === f.name && c.size === f.size && c.lastModified === f.lastModified)) continue;
      if (chosen.length >= MAX_SLOTS) { skipped++; continue; }
      chosen.push(f);
    }
    renderClips();
    if (anyBig()) say(SIZE_MSG, true);
    else if (skipped) say(`You can send up to ${MAX_SLOTS} clips. We kept the first ${MAX_SLOTS} you picked.`, true);
    else say("");
  });
  renderClips();

  const sbUrl = String(C.supabaseUrl || "").replace(/\/+$/, "");
  const prog = $("upProg"), bar = $("upBar"), fill = $("upBarFill"), pmeta = $("upProgMeta");
  const setBar = pct => { pct = Math.max(0, Math.min(100, Math.round(pct))); fill.style.width = pct + "%"; bar.setAttribute("aria-valuenow", String(pct)); };
  const guard = e => { e.preventDefault(); e.returnValue = ""; return ""; };
  // One file to the private bucket via XHR so the browser reports real upload progress (plain, works in iOS Safari and in-app browsers).
  // Same endpoint, headers and bucket rules the Supabase client uses for upload() with upsert off.
  const putFile = (path, file, token, onBytes) => new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", `${sbUrl}/storage/v1/object/order-uploads/${path.split("/").map(encodeURIComponent).join("/")}`);
    x.setRequestHeader("apikey", key);
    x.setRequestHeader("Authorization", "Bearer " + token);
    x.setRequestHeader("x-upsert", "false");
    x.setRequestHeader("cache-control", "max-age=3600");
    if (file.type) x.setRequestHeader("Content-Type", file.type);
    x.upload.onprogress = ev => { if (ev.lengthComputable) onBytes(Math.min(ev.loaded, file.size)); };
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) return resolve();
      let m = "";
      try { m = JSON.parse(x.responseText).message || JSON.parse(x.responseText).error || ""; } catch (_) {}
      const err = new Error(m || `upload failed (${x.status})`);
      err.status = x.status;
      reject(err);
    };
    x.onerror = () => reject(new Error("the connection dropped"));
    x.onabort = () => reject(new Error("the upload was interrupted"));
    x.send(file);
  });

  const safeName = (n, fallback, len) => String(n || "").toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-len) || fallback;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const photo = photoIn.files && photoIn.files[0], clips = chosen.slice();
    if (!photo) return say("Add a photo of the player.", true);
    if (!isImage(photo)) return say("The photo must be a JPG, PNG, HEIC or WebP image.", true);
    if (photo.size > MAX_PHOTO) return say("The photo is over 15 MB. Pick a smaller one.", true);
    if (clips.length < MIN_CLIPS) return say("Add at least one clip.", true);
    if (clips.length > MAX_SLOTS) return say("You can send up to 8 clips. Remove the extras and try again.", true);
    const badType = clips.findIndex(c => !isVideo(c));
    if (badType >= 0) return say(`Clip ${badType + 1} isn't a video. Pick a video from your camera roll.`, true);
    const big = clips.findIndex(c => c.size > MAX_CLIP);
    if (big >= 0) {
      renderClips();
      const badEl = listEl.querySelector(".up-file.bad"); if (badEl) badEl.scrollIntoView({ block: "center", behavior: "smooth" });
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
      for (let i = 0; i < clips.length; i++) {
        const f = clips[i];
        const path = `${folder}/${i + 1}-${safeName(f.name, "clip", 80)}`;
        try { await send(path, f, `Clip ${i + 1} of ${clips.length}`); } catch (e) {
          if (isSizeErr(e.status, e.message)) {
            badIdx.add(i); renderClips();
            const err = new Error(SIZE_MSG);
            err.size = true;
            throw err;
          }
          throw new Error(`Couldn't upload clip ${i + 1}: ${e.message}`);
        }
        uploaded.push({ path, name: f.name, size: f.size, type: f.type });
      }
      setBar(100); pmeta.textContent = "Upload finished. Saving your details…";
      const row = {
        source: "dm_upload", package: PKG,
        buyer_name: v("player_name"),          // required by the table; reuses the player's name, no extra contact is collected
        player_name: v("player_name"), grad_year: year, position: v("position"), school: v("school"),
        player_instagram: ig, cover_file: coverFile, files: uploaded,
        additional_info: v("additional_info").slice(0, 2000) || null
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
        const bad = listEl.querySelector(".up-file.bad");
        if (bad) bad.scrollIntoView({ block: "center", behavior: "smooth" });
      } else {
        say(`${err.message || "Something went wrong."} Try again, or DM @peachstaterecruits on Instagram.`, true);
      }
    }
  });
})();
