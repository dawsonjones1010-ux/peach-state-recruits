/* After-payment order form: the buyer lands here from the Stripe payment link (?pkg=basic|pro|elite)
   or comes back through /order/. Payment is remembered on the device and typed details are saved as they type.
   and sends the player's info, clip links and uploads. Files go to the private "order-uploads" bucket.
   The details are written to public.order_intake before the files finish, so a stopped upload is still
   listed and still notifies once. Later files update that same row. Visitors cannot read the row.
   v2: one required cover photo (order_intake.cover_file) and structured, optional metrics (order_intake.metrics).
   The stats text column is still written as a readable summary of the same metrics. */
(function () {
  "use strict";
  const C = window.PSR_CONFIG || {}, form = document.getElementById("odForm");
  if (!form) return;
  const $ = id => document.getElementById(id), status = $("odStatus"), list = $("odList"), filesIn = $("odFiles");
  const MAX_FILES = 15, MAX_BYTES = 50 * 1024 * 1024;
  const params = new URLSearchParams(location.search), PKGS = ["basic", "pro", "elite"];
  const P = window.PSR || {};
  // Arriving from Stripe (or with its session id) means this device has paid: remember it, so a reload, a closed
  // tab or a later visit to the site leads back here instead of to checkout. The link /order/ comes back here too.
  const fromStripe = /^https:\/\/(buy|checkout)\.stripe\.com\//i.test(document.referrer || "") || params.has("session_id");
  if (fromStripe && P.markPaid) P.markPaid({ pkg: params.get("pkg"), session: params.get("session_id") || "" });
  const pass = P.paidPass ? P.paidPass() : null;
  const pkg = PKGS.includes(params.get("pkg")) ? params.get("pkg") : (pass && pass.pkg) || "";
  if (pkg) $("odPkg").value = pkg;
  if (/Instagram|FBAN|FBAV/i.test(navigator.userAgent || "")) $("odIg").hidden = false;
  const key = C.supabasePublishableKey || C.supabaseAnonKey;
  const sb = window.supabase && C.supabaseUrl && key ? (window.PSR_SB || (window.PSR_SB = window.supabase.createClient(C.supabaseUrl, key))) : null;
  const say = (t, err) => { status.textContent = t; status.classList.toggle("err", !!err); };
  const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));


  // Metric fields: the same metrics Find My Level (estimator/ui.js + config.js RANGES) and player profiles use.
  // [key, label, unit, min, max, hint]. min/max are Find My Level's typo guards; leave a field blank to skip it.
  const METRIC_GROUPS = [
    { id: "hitting", title: "Hitting", fields: [
      ["maxEv", "Max exit velocity", "mph", 30, 130, "Hardest ball on a measuring device."],
      ["avgEv", "Average exit velocity", "mph", 20, 130, ""],
      ["batSpeed", "Bat speed", "mph", 30, 100, "Blast or a similar sensor."],
      ["avg", "Batting average", "", 0, 1, "Like .345"],
      ["obp", "On-base percentage", "", 0, 1, "Like .420"],
      ["slg", "Slugging", "", 0, 4, "Like .510"],
      ["pa", "Plate appearances", "PA", 0, 400, "Season total."],
      ["hk", "Strikeouts (hitter)", "K", 0, 300, "Season total."],
      ["hbb", "Walks (hitter)", "BB", 0, 300, "Season total."]
    ] },
    { id: "pitching", title: "Pitching", fields: [
      ["maxFb", "Peak fastball", "mph", 35, 110, "Highest valid reading."],
      ["typFb", "Sitting fastball", "mph", 35, 110, "What he usually sits at."],
      ["cbVelo", "Curveball velocity", "mph", 40, 100, ""],
      ["slVelo", "Slider velocity", "mph", 40, 100, ""],
      ["chVelo", "Changeup velocity", "mph", 40, 100, ""],
      ["era", "ERA", "", 0, 100, "Season ERA."],
      ["whip", "WHIP", "", 0, 20, "Season WHIP."],
      ["ip", "Innings pitched", "IP", 0, 200, "Like 45.1"],
      ["so", "Strikeouts (pitcher)", "K", 0, 400, "Season total."],
      ["bb", "Walks (pitcher)", "BB", 0, 300, "Season total."],
      ["strikePct", "Strike %", "%", 0, 100, ""],
      ["fpsPct", "First-pitch strike %", "%", 0, 100, ""],
      ["zonePct", "Zone %", "%", 0, 100, ""],
      ["bbWhiff", "Breaking ball whiff %", "%", 0, 100, ""],
      ["chWhiff", "Changeup whiff %", "%", 0, 100, ""],
      ["fbSpin", "Fastball spin", "rpm", 500, 3500, ""],
      ["bbSpin", "Breaking ball spin", "rpm", 500, 3800, ""],
      ["extension", "Extension", "ft", 3, 9, "Like 6.1"],
      ["ivb", "Induced vertical break", "in", -30, 30, "Four-seam IVB."]
    ] },
    { id: "defense", title: "Defense", fields: [
      ["ifVelo", "Infield throwing velocity", "mph", 35, 110, "Position throw, not a pitch."],
      ["ofVelo", "Outfield throwing velocity", "mph", 35, 110, "Position throw, not a pitch."],
      ["cVelo", "Catcher throwing velocity", "mph", 35, 110, ""],
      ["pop", "Best pop time to 2B", "sec", 1.5, 3.5, "Like 2.05"]
    ] },
    { id: "speed", title: "Speed", fields: [
      ["sixty", "60-yard dash", "sec", 5.5, 11, "Best time, like 6.95"],
      ["thirty", "30-yard sprint", "sec", 3, 7, "Like 4.20"]
    ] }
  ];
  const METRIC_FIELDS = METRIC_GROUPS.flatMap(g => g.fields.map(f => ({ key: f[0], label: f[1], unit: f[2], min: f[3], max: f[4], hint: f[5], group: g.id, groupTitle: g.title })));
  const metricsBox = document.getElementById("odMetrics");
  if (metricsBox) metricsBox.innerHTML = METRIC_GROUPS.map(g => `<details class="od-mg" data-group="${g.id}"><summary>${g.title} <span class="od-mcount" data-count="${g.id}"></span></summary><div class="od-grid">${g.fields.map(f => {
    const m = METRIC_FIELDS.find(x => x.key === f[0]);
    return `<label><span class="od-ml">${esc(m.label)}${m.unit ? ` <span class="od-unit">(${esc(m.unit)})</span>` : ""}</span><input type="number" step="any" inputmode="decimal" min="${m.min}" max="${m.max}" data-metric="${m.key}" autocomplete="off">${m.hint ? `<span class="od-hint">${esc(m.hint)}</span>` : ""}</label>`;
  }).join("")}</div></details>`).join("");
  function metricCounts() {
    METRIC_GROUPS.forEach(g => {
      const n = g.fields.filter(f => { const i = metricsBox.querySelector(`[data-metric="${f[0]}"]`); return i && i.value.trim() !== ""; }).length;
      const el = metricsBox.querySelector(`[data-count="${g.id}"]`); if (el) el.textContent = n ? `· ${n} added` : "";
    });
  }
  if (metricsBox) metricsBox.addEventListener("input", metricCounts);
  // Opens a group that holds a bad value so the browser can show the message.
  const openBad = () => { const bad = metricsBox && metricsBox.querySelector("input:invalid"); if (bad) { const d = bad.closest("details"); if (d) d.open = true; } };
  function readMetrics(otherText) {
    const items = [];
    METRIC_FIELDS.forEach(m => {
      const i = metricsBox && metricsBox.querySelector(`[data-metric="${m.key}"]`), raw = i ? i.value.trim() : "";
      if (raw === "" || !isFinite(Number(raw))) return;
      items.push({ key: m.key, label: m.label, value: raw, unit: m.unit, group: m.group });
    });
    const lines = items.map(m => `${m.label}: ${m.value}${m.unit ? " " + m.unit : ""}`);
    const stats = lines.concat(otherText ? ["Other metrics: " + otherText] : []).join("\n");
    return { metrics: { items, other: otherText || "" }, stats: stats.slice(0, 3000) || null };
  }

  const coverIn = $("odCover"), MAX_COVER = 15 * 1024 * 1024;
  coverIn.addEventListener("change", () => {
    const f = coverIn.files && coverIn.files[0], box = $("odCoverBox"), img = $("odCoverImg");
    if (!f) { box.hidden = true; return; }
    $("odCoverName").textContent = `${f.name} · ${mb(f.size)}${f.size > MAX_COVER ? " · too big (15 MB max)" : ""}`;
    img.removeAttribute("src"); img.hidden = false;
    img.onerror = () => { img.hidden = true; };
    try { if (img.dataset.u) URL.revokeObjectURL(img.dataset.u); img.dataset.u = URL.createObjectURL(f); img.src = img.dataset.u; } catch (_) { img.hidden = true; }
    box.hidden = false; say("");
  });

  function picked() {
    const files = Array.from(filesIn.files || []);
    list.innerHTML = files.map(f => `<li>${esc(f.name)} · ${mb(f.size)}${f.size > MAX_BYTES ? " · <b>too big: share a link instead</b>" : ""}</li>`).join("");
    if (files.length > MAX_FILES) say(`Pick up to ${MAX_FILES} files. Share the rest as links.`, true); else say("");
    return files;
  }
  filesIn.addEventListener("change", picked);

  const sessionKey = "psr-intake-order", draftKey = "psr-draft-order";
  // The draft lives on the device (localStorage), is saved as the buyer types and is kept 14 days.
  const draftStore = window.PSR_INTAKE ? window.PSR_INTAKE.deviceStorage(window) : null;
  const draft = window.PSR_INTAKE && draftStore ? window.PSR_INTAKE.bindDraft(form, draftStore, draftKey, {
    read() {
      const metrics = {};
      if (!metricsBox) return { metrics: metrics };
      metricsBox.querySelectorAll("[data-metric]").forEach(i => { if (i.value.trim()) metrics[i.dataset.metric] = i.value.trim().slice(0, 40); });
      return { metrics: metrics };
    },
    write(data) {
      const metrics = data && data.metrics;
      if (!metrics || typeof metrics !== "object" || !metricsBox) return;
      metricsBox.querySelectorAll("[data-metric]").forEach(i => {
        const v = metrics[i.dataset.metric];
        if (typeof v === "string" || typeof v === "number") i.value = String(v);
      });
      metricCounts();
    }
  }, { maxAgeMs: window.PSR_INTAKE.DRAFT_MAX_AGE_MS }) : null;
  if (draft && draft.restore()) $("odBack").hidden = false;
  if (draft) window.PSR_INTAKE.autoSaveDraft(form, draft, window);
  if (pkg) $("odPkg").value = pkg;
  let active = null;
  const sbUrl = String(C.supabaseUrl || "").replace(/\/+$/, "");
  window.addEventListener("pagehide", () => {
    if (!active || active.done) return;
    window.PSR_INTAKE.keepalivePartial({ sbUrl: sbUrl, apiKey: key, id: active.id, token: active.token });
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    openBad();
    if (!form.reportValidity()) return;
    const cover = coverIn.files && coverIn.files[0];
    if (!cover) return say("Add a cover photo. A clear vertical action or portrait photo works best.", true);
    if (cover.size > MAX_COVER) return say("The cover photo is over 15 MB. Pick a smaller photo.", true);
    if (cover.type && !/^image\/(jpeg|png|heic|heif|webp)$/.test(cover.type)) return say("The cover photo must be a JPG, PNG, HEIC or WebP image.", true);
    if (!sb) return say("The form couldn't connect. DM @peachstaterecruits on Instagram with your details instead.", true);
    const files = picked();
    if (files.length > MAX_FILES) return;
    const big = files.filter(f => f.size > MAX_BYTES);
    if (big.length) return say(`${big.length} file${big.length > 1 ? "s are" : " is"} over 50 MB. Remove ${big.length > 1 ? "them" : "it"} and paste a Google Drive or YouTube link instead.`, true);
    const fd = new FormData(form), v = k => String(fd.get(k) || "").trim();
    if (!files.length && !v("clip_links")) return say("Add at least one clip: upload a file or paste a link.", true);
    if (!window.PSR_INTAKE) return say("The form couldn't connect. DM @peachstaterecruits on Instagram with your details instead.", true);
    const btn = $("odSubmit"); btn.disabled = true;
    if (draft) draft.save();
    const mt = readMetrics(v("other_metrics"));
    const row = {
      package: v("package") || "other", buyer_name: v("buyer_name"), buyer_email: v("buyer_email").toLowerCase(),
      buyer_phone: v("buyer_phone") || null, player_name: v("player_name"), grad_year: Number(v("grad_year")) || null,
      position: v("position") || null, school: v("school") || null, team: v("team") || null, location: v("location") || null,
      height: v("height") || null, weight: v("weight") || null, player_instagram: v("player_instagram").replace(/^@/, "") || null,
      stats: mt.stats, metrics: mt.metrics, clip_links: v("clip_links") || null, notes: v("notes") || null,
      parent_ok: !!fd.get("parent_ok"), source: "order_form"
    };
    try {
      say("Saving your details… Keep this page open.");
      await window.PSR_INTAKE.submitIntake({
        sb, storage: window.sessionStorage, sessionKey, row,
        coverFile: cover,
        clips: files.map((f, i) => ({ file: f, n: i + 1 })),
        onReady: sub => { active = sub; },
        onStart: item => {
          say(item.kind === "cover"
            ? "Uploading your cover photo… Keep this page open."
            : `Uploading ${item.n} of ${files.length}: ${item.file.name}… Keep this page open.`);
        },
        putFile: async (path, file) => {
          const { error } = await sb.storage.from("order-uploads").upload(path, file, { upsert: false, contentType: file.type || undefined });
          if (error) {
            const err = new Error(error.message || "upload failed");
            err.status = Number(error.statusCode || error.status) || 0;
            if (itemStep(path) === "cover") err.step = "cover";
            throw err;
          }
        }
      });
      if (active) active.done = true;
      try { window.PSR && window.PSR.track && window.PSR.track("order_details_sent", row.package); } catch (_) {}
      if (draft) { draft.stop(); draft.clear(); }
      if (P.markPaidDone) P.markPaidDone();
      form.hidden = true; $("odBack").hidden = true; $("odIg").hidden = true; $("odKeep").hidden = true;
      $("odDone").hidden = false; $("odDone").focus();
      window.PSR_INTAKE.clearSaved(window.sessionStorage, sessionKey, draftKey);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      btn.disabled = false;
      let msg = err && err.message || "Something went wrong.";
      if (err && err.step === "cover" && !/cover photo/i.test(msg)) msg = `Couldn't upload the cover photo: ${msg}`;
      if (err && err.step === "clip" && !/Couldn't upload/i.test(msg)) msg = `Couldn't upload clip ${err.clipNumber}: ${msg}`;
      const saved = active ? " Your details are saved." : "";
      say(`${msg}${saved} Try again, or DM @peachstaterecruits on Instagram.`, true);
    }
  });
  function itemStep(path) { return String(path || "").indexOf("/cover-") !== -1 ? "cover" : "clip"; }
})();
