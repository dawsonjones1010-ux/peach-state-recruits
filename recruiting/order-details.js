/* After-payment order form: the buyer lands here from the Stripe payment link (?pkg=basic|pro|elite)
   and sends the player's info, clip links and uploads. Files go to the private "order-uploads" bucket;
   the details go to public.order_intake (insert-only for visitors; only the owner can read). */
(function () {
  "use strict";
  const C = window.PSR_CONFIG || {}, form = document.getElementById("odForm");
  if (!form) return;
  const $ = id => document.getElementById(id), status = $("odStatus"), list = $("odList"), filesIn = $("odFiles");
  const MAX_FILES = 15, MAX_BYTES = 50 * 1024 * 1024;
  const pkg = new URLSearchParams(location.search).get("pkg");
  if (["basic", "pro", "elite"].includes(pkg)) $("odPkg").value = pkg;
  const key = C.supabasePublishableKey || C.supabaseAnonKey;
  const sb = window.supabase && C.supabaseUrl && key ? (window.PSR_SB || (window.PSR_SB = window.supabase.createClient(C.supabaseUrl, key))) : null;
  const say = (t, err) => { status.textContent = t; status.classList.toggle("err", !!err); };
  const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function picked() {
    const files = Array.from(filesIn.files || []);
    list.innerHTML = files.map(f => `<li>${esc(f.name)} · ${mb(f.size)}${f.size > MAX_BYTES ? " · <b>too big: share a link instead</b>" : ""}</li>`).join("");
    if (files.length > MAX_FILES) say(`Pick up to ${MAX_FILES} files. Share the rest as links.`, true); else say("");
    return files;
  }
  filesIn.addEventListener("change", picked);

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    if (!sb) return say("The form couldn't connect. DM @peachstaterecruits on Instagram with your details instead.", true);
    const files = picked();
    if (files.length > MAX_FILES) return;
    const big = files.filter(f => f.size > MAX_BYTES);
    if (big.length) return say(`${big.length} file${big.length > 1 ? "s are" : " is"} over 50 MB. Remove ${big.length > 1 ? "them" : "it"} and paste a Google Drive or YouTube link instead.`, true);
    const fd = new FormData(form), v = k => String(fd.get(k) || "").trim();
    if (!files.length && !v("clip_links")) return say("Add at least one clip: upload a file or paste a link.", true);
    const btn = $("odSubmit"); btn.disabled = true;
    const folder = "intake/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
    const uploaded = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        say(`Uploading ${i + 1} of ${files.length}: ${f.name}… Keep this page open.`);
        const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-80) || "file";
        const path = `${folder}/${i + 1}-${safe}`;
        const { error } = await sb.storage.from("order-uploads").upload(path, f, { upsert: false, contentType: f.type || undefined });
        if (error) throw new Error(`Couldn't upload ${f.name}: ${error.message}`);
        uploaded.push({ path, name: f.name, size: f.size, type: f.type });
      }
      say("Sending your details…");
      const row = {
        package: v("package") || "other", buyer_name: v("buyer_name"), buyer_email: v("buyer_email").toLowerCase(),
        buyer_phone: v("buyer_phone") || null, player_name: v("player_name"), grad_year: Number(v("grad_year")) || null,
        position: v("position") || null, school: v("school") || null, team: v("team") || null, location: v("location") || null,
        height: v("height") || null, weight: v("weight") || null, player_instagram: v("player_instagram").replace(/^@/, "") || null,
        stats: v("stats") || null, clip_links: v("clip_links") || null, notes: v("notes") || null,
        files: uploaded, parent_ok: !!fd.get("parent_ok")
      };
      const { error } = await sb.from("order_intake").insert(row);
      if (error) throw new Error(error.message);
      try { window.PSR && window.PSR.track && window.PSR.track("order_details_sent", row.package); } catch (_) {}
      form.hidden = true; $("odDone").hidden = false; $("odDone").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      btn.disabled = false;
      say(`${err.message || "Something went wrong."} Try again, or DM @peachstaterecruits on Instagram.`, true);
    }
  });
})();
