/* After-payment order form: the buyer lands here from the Stripe payment link (?pkg=basic|pro|elite)
   or comes back through /order/. Payment is remembered on the device and typed details are saved as they type.
   and sends the player's info, cover photo and clips (one slot per clip). Files go to the private "order-uploads" bucket.
   The details are written to public.order_intake before the files finish, so a stopped upload is still
   listed and still notifies once. Later files update that same row. Visitors cannot read the row.
   v2: one required cover photo (order_intake.cover_file) and structured, optional metrics (order_intake.metrics).
   The stats text column is still written as a readable summary of the same metrics. */
(function () {
  "use strict";
  const C = window.PSR_CONFIG || {}, form = document.getElementById("odForm");
  if (!form) return;
  const $ = id => document.getElementById(id), status = $("odStatus");
  const MAX_BYTES = 50 * 1024 * 1024;
  // Clips per package: Basic up to 3, Pro up to 8, Elite (unlimited) and anything else up to 15 on this form.
  const CLIP_CAP = { basic: 3, pro: 8, elite: 15, other: 15 };
  const PKG_NAME = { basic: "The Basic Feature", pro: "The Pro Feature", elite: "The Elite Recruiting Kit" };
  const SIZE_MSG = "This clip is over 50 MB. Trim it to just the play (under 1 minute) and pick it again.";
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

  // One slot per clip (Clip 1, 2, 3…), one video each: many phones and computers hand back only one file
  // from a multi-pick. Three show at first; Pro and Elite get "Add another clip" up to their limit.
  const slots = Array.from(form.querySelectorAll(".up-slot")).map((box, i) => ({
    n: i + 1, file: null, bad: false, box, input: box.querySelector("input[type=file]"),
    t: box.querySelector(".up-drop-t"), s: box.querySelector(".up-drop-s"), rm: box.querySelector(".up-rm") }));
  const countEl = $("odClipCount"), addBtn = $("odAddClip"), pkgSel = $("odPkg");
  const cap = () => CLIP_CAP[pkgSel.value] || 15;
  const chosenSlots = () => slots.filter(x => x.file);
  const tooBig = x => x.file && (x.file.size > MAX_BYTES || x.bad);
  const anyBig = () => slots.some(tooBig);
  const layoutSlots = () => {
    const c = cap(), first = Math.min(3, c);
    slots.forEach(x => { if (x.n <= first || x.file) x.box.hidden = false; else if (x.n > c) x.box.hidden = true; });
    addBtn.hidden = !slots.some(x => x.box.hidden && x.n <= c);
    $("odClipLead").textContent = c === 3
      ? "Add your three best clips, one in each slot."
      : `Add your best clips, one in each slot (up to ${c}).`;
  };
  const renderClips = () => {
    slots.forEach(x => {
      const f = x.file, big = tooBig(x);
      x.box.classList.toggle("has-file", !!f); x.box.classList.toggle("bad", !!big);
      x.t.textContent = f ? `Clip ${x.n}: ${f.name}` : `Clip ${x.n}`;
      x.s.textContent = !f ? "Tap to pick a video" : big ? `${mb(f.size)} · ${SIZE_MSG}` : `${mb(f.size)} · tap to change`;
      x.rm.hidden = !f; x.rm.setAttribute("aria-label", `Remove clip ${x.n}`);
    });
    const n = chosenSlots().length, c = cap();
    countEl.textContent = n ? (c === 3 ? `${n} of 3 clips added.` : `${n} clip${n === 1 ? "" : "s"} added (up to ${c}).`) : "No clips chosen yet.";
  };
  addBtn.addEventListener("click", () => {
    const next = slots.find(x => x.box.hidden && x.n <= cap());
    if (next) { next.box.hidden = false; next.input.focus(); }
    layoutSlots();
  });
  slots.forEach(x => {
    x.input.addEventListener("change", () => {
      const f = x.input.files && x.input.files[0];
      x.input.value = ""; // so the same file can be picked again after removing it
      if (!f) return;
      x.file = f; x.bad = false;
      renderClips();
      if (anyBig()) say(SIZE_MSG, true); else say("");
    });
    x.rm.addEventListener("click", () => {
      x.file = null; x.bad = false;
      layoutSlots(); renderClips(); if (!anyBig()) say("");
      (x.box.hidden ? slots[Math.min(3, cap()) - 1] : x).input.focus();
    });
  });
  pkgSel.addEventListener("change", () => { layoutSlots(); renderClips(); });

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
  if (P.buyStep) P.buyStep.refField($("odRef"));
  if (pkg) $("odPkg").value = pkg;
  layoutSlots(); renderClips();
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
    const chosen = chosenSlots(), files = chosen.map(x => x.file);
    if (!files.length) {
      slots[0].box.scrollIntoView({ block: "center", behavior: "smooth" });
      return say("Add at least one clip. Tap Clip 1 to pick a video.", true);
    }
    const big = chosen.find(tooBig);
    if (big) { renderClips(); big.box.scrollIntoView({ block: "center", behavior: "smooth" }); return say(`Clip ${big.n}: ${SIZE_MSG}`, true); }
    if (files.length > cap()) {
      const extra = files.length - cap();
      return say(`${PKG_NAME[pkgSel.value] || "This package"} includes up to ${cap()} clips. Remove ${extra} clip${extra === 1 ? "" : "s"}.`, true);
    }
    const fd = new FormData(form), v = k => String(fd.get(k) || "").trim();
    if (!window.PSR_INTAKE) return say("The form couldn't connect. DM @peachstaterecruits on Instagram with your details instead.", true);
    const btn = $("odSubmit"); btn.disabled = true;
    // "Who referred you?": blank, or a real Peach State username (the database checks it again).
    const refR = P.buyStep ? await P.buyStep.checkRefField(v("ref_username"), v("player_instagram")) : { ok: true, handle: null };
    if (!refR.ok) { btn.disabled = false; $("odRef").setAttribute("aria-invalid", "true"); $("odRef").focus(); return say(refR.msg, true); }
    if (draft) draft.save();
    const mt = readMetrics(v("other_metrics"));
    const row = {
      package: v("package") || "other", buyer_name: v("buyer_name"), buyer_email: v("buyer_email").toLowerCase(),
      buyer_phone: v("buyer_phone") || null, player_name: v("player_name"), grad_year: Number(v("grad_year")) || null,
      position: v("position") || null, school: v("school") || null, team: v("team") || null, location: v("location") || null,
      height: v("height") || null, weight: v("weight") || null, player_instagram: v("player_instagram").replace(/^@/, "") || null,
      stats: mt.stats, metrics: mt.metrics, clip_links: null, notes: v("notes") || null,
      parent_ok: !!fd.get("parent_ok"), source: "order_form",
      // "Who referred you?" (filled from a friend's referral link; a real account username, checked again by the database).
      ref_username: refR.handle || null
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
          if (!window.PSR_UPLOAD || !window.PSR_UPLOAD.putFile) {
            throw new Error("The form couldn't load the uploader. Refresh and try again.");
          }
          let authToken = key;
          try {
            const ss = await sb.auth.getSession();
            if (ss && ss.data && ss.data.session) authToken = ss.data.session.access_token;
          } catch (_) {}
          try {
            await window.PSR_UPLOAD.putFile({
              sbUrl, key, token: authToken, path, file,
              onBytes: n => {
                const label = itemStep(path) === "cover" ? "your cover photo" : "clip";
                say(`Uploading ${label}… ${mb(n)} of ${mb(file.size)}. Keep this page open.`);
              }
            });
          } catch (err) {
            if (itemStep(path) === "cover" && err) err.step = "cover";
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
      // Files upload in order (1, 2, 3…); point the message at the slot the buyer used.
      const slot = err && err.clipNumber ? chosen[err.clipNumber - 1] : null;
      if (slot) { slot.box.scrollIntoView({ block: "center", behavior: "smooth" }); }
      if (err && err.step === "clip" && !/Couldn't upload/i.test(msg)) msg = `Couldn't upload clip ${slot ? slot.n : err.clipNumber}: ${msg}`;
      const saved = active ? " Your details are saved." : "";
      const inApp = window.PSR_UPLOAD && window.PSR_UPLOAD.inAppBrowser && window.PSR_UPLOAD.inAppBrowser();
      const tip = inApp
        ? `${saved} Tap the menu (⋯) and open this page in Safari or Chrome, then try again. You can also send your clips in Instagram DMs to @peachstaterecruits.`
        : `${saved} Try again, or DM @peachstaterecruits on Instagram.`;
      say(`${msg}${tip}`, true);
    }
  });
  function itemStep(path) { return String(path || "").indexOf("/cover-") !== -1 ? "cover" : "clip"; }
})();
