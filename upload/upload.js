/* Buyer upload page (/upload/): for buyers who paid in Instagram DMs. No account, no payment.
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
  const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";
  const pkgParam = (new URLSearchParams(location.search).get("pkg") || "").toLowerCase();
  const PKG = ["basic", "pro", "elite"].includes(pkgParam) ? pkgParam : "other";
  const photoIn = $("upPhoto"), clipIns = [1, 2, 3].map(n => $("upClip" + n));
  const isVideo = f => !f.type || /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
  const isImage = f => !f.type || /^image\/(jpeg|png|heic|heif|webp)$/.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name);

  photoIn.addEventListener("change", () => {
    const f = photoIn.files && photoIn.files[0], box = $("upPhotoBox"), img = $("upPhotoImg");
    if (!f) { box.hidden = true; return; }
    $("upPhotoName").textContent = `${f.name} · ${mb(f.size)}${f.size > MAX_PHOTO ? " · too big (15 MB max)" : ""}`;
    img.removeAttribute("src"); img.hidden = false;
    img.onerror = () => { img.hidden = true; };
    try { if (img.dataset.u) URL.revokeObjectURL(img.dataset.u); img.dataset.u = URL.createObjectURL(f); img.src = img.dataset.u; } catch (_) { img.hidden = true; }
    box.hidden = false; say("");
  });
  clipIns.forEach((inp, i) => inp.addEventListener("change", () => {
    const f = inp.files && inp.files[0], info = $("upClip" + (i + 1) + "Info");
    if (!f) { info.hidden = true; return; }
    const big = f.size > MAX_CLIP;
    info.textContent = `${f.name} · ${mb(f.size)}${big ? " · over 50 MB, pick a shorter or smaller clip" : ""}`;
    info.classList.toggle("bad", big); info.hidden = false; say("");
  }));

  const safeName = (n, fallback, len) => String(n || "").toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-len) || fallback;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const photo = photoIn.files && photoIn.files[0], clips = clipIns.map(i => i.files && i.files[0]);
    if (!photo) return say("Add a photo of the player.", true);
    if (!isImage(photo)) return say("The photo must be a JPG, PNG, HEIC or WebP image.", true);
    if (photo.size > MAX_PHOTO) return say("The photo is over 15 MB. Pick a smaller one.", true);
    if (clips.some(c => !c)) return say("Add all three clips.", true);
    const badType = clips.findIndex(c => !isVideo(c));
    if (badType >= 0) return say(`Clip ${badType + 1} isn't a video. Pick a video from your camera roll.`, true);
    const big = clips.findIndex(c => c.size > MAX_CLIP);
    if (big >= 0) return say(`Clip ${big + 1} is over 50 MB. Pick a shorter or smaller clip, or DM @peachstaterecruits and we'll sort it out.`, true);
    if (!sb) return say("The page couldn't connect. DM @peachstaterecruits on Instagram instead.", true);
    const v = k => String(new FormData(form).get(k) || "").trim();
    const year = Number(v("grad_year"));
    if (!(year >= 2024 && year <= 2045)) return say("Enter the graduation year as four digits, like 2028.", true);
    const ig = v("player_instagram").replace(/^@+/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) return say("Enter the Instagram handle with letters, numbers, periods or underscores, like @name.", true);

    const btn = $("upSubmit"); btn.disabled = true;
    const folder = "intake/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
    const uploaded = []; let coverFile = null;
    try {
      say("Uploading the photo… Keep this page open.");
      const cpath = `${folder}/cover-${safeName(photo.name, "photo", 60)}`;
      const cr = await sb.storage.from("order-uploads").upload(cpath, photo, { upsert: false, contentType: photo.type || undefined });
      if (cr.error) throw new Error(`Couldn't upload the photo: ${cr.error.message}`);
      coverFile = { path: cpath, name: photo.name, size: photo.size, type: photo.type };
      for (let i = 0; i < clips.length; i++) {
        const f = clips[i];
        say(`Uploading clip ${i + 1} of 3 (${mb(f.size)})… Keep this page open.`);
        const path = `${folder}/${i + 1}-${safeName(f.name, "clip", 80)}`;
        const { error } = await sb.storage.from("order-uploads").upload(path, f, { upsert: false, contentType: f.type || undefined });
        if (error) throw new Error(`Couldn't upload clip ${i + 1}: ${error.message}`);
        uploaded.push({ path, name: f.name, size: f.size, type: f.type });
      }
      say("Sending your details…");
      const row = {
        source: "dm_upload", package: PKG,
        buyer_name: v("player_name"),          // required by the table; reuses the player's name, no extra contact is collected
        player_name: v("player_name"), grad_year: year, position: v("position"), school: v("school"),
        player_instagram: ig, cover_file: coverFile, files: uploaded,
        additional_info: v("additional_info").slice(0, 2000) || null
      };
      const { error } = await sb.from("order_intake").insert(row);
      if (error) throw new Error(error.message);
      form.hidden = true; $("upDone").hidden = false; $("upLead").hidden = true; $("upDone").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      btn.disabled = false;
      say(`${err.message || "Something went wrong."} Try again, or DM @peachstaterecruits on Instagram.`, true);
    }
  });
})();
