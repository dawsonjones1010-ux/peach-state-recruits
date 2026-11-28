/* Start Here: the three-step path (find your level, pick colleges, email coaches), then everything else.
   Shows the signed-out result on this device, or the signed-in account's result (recruiting/levelsync.js). */
(function () {
  "use strict";
  const root = document.getElementById("startSteps");
  if (!root) return;
  const L = window.PSRLogic, P = window.PSRPicks;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let sum = null;
  try { const v = window.PSRLevelSync ? window.PSRLevelSync.anon() : JSON.parse(localStorage.getItem("psr_level_summary_v1") || "null"); if (v && v.v === 1 && !v.owner) sum = v; } catch (_) {}
  const homeState = () => { try { return localStorage.getItem((P && P.STATE_KEY) || "psr_home_state") || ""; } catch (_) { return ""; } };
  let programs = null, stale = false;
  const PICK_KEY = "psr_start_picks_v1", SENT_KEY = "psr_start_emailed_v1";
  const readSet = k => { try { const v = JSON.parse(localStorage.getItem(k) || "[]"); return Array.isArray(v) ? v.filter(x => typeof x === "string") : []; } catch (_) { return []; } };
  const writeSet = (k, a) => { try { localStorage.setItem(k, JSON.stringify(a)); } catch (_) {} };
  let picks = readSet(PICK_KEY), sent = readSet(SENT_KEY), acct = false;
  const cleanList = a => Array.isArray(a) ? a.filter(x => typeof x === "string" && x.length < 120).slice(0, 60) : [];
  // Signed in: the list lives in the account. Signed out: on this device.
  function persist() { if (acct && window.PSRWork) window.PSRWork.save("start", { picks, sent }); else { writeSet(PICK_KEY, picks); writeSet(SENT_KEY, sent); } }

  function when(iso) { const d = new Date(iso); return isNaN(d) ? "" : `${MON[d.getMonth()]} ${d.getDate()}`; }
  function step(n, state, title, body) {
    return `<li class="st-step st-${state}"><span class="st-n" aria-hidden="true">${state === "done" ? "✓" : n}</span>
      <div class="st-body"><h3>${title}${state === "done" ? '<span class="st-sr"> (done)</span>' : ""}</h3>${body}</div></li>`;
  }
  function step1() {
    if (!sum) return step(1, "now", "Find your level", `<p>Enter your measurements, like fastball velo, exit velo and 60 time. See which college levels your measurements line up with. It's free and takes about 3 minutes.</p>
      <a class="btn btn-peach" href="find-my-level.html">Find my level</a>`);
    const lv = sum.level;
    return step(1, "done", "Find your level", `<p class="st-result">${lv ? `<b>${esc(lv.label)}</b><span>${esc(lv.score)}/100 ${lv.primary ? "benchmark alignment" : "closest level"}</span>` : `<b>Working toward the published targets</b>`}</p>
      <p class="st-meta">${esc([sum.position ? sum.position.charAt(0).toUpperCase() + sum.position.slice(1) : "", sum.gradYear ? "Class of " + sum.gradYear : "", sum.t ? "checked " + when(sum.t) : ""].filter(Boolean).join(", "))}. <a href="find-my-level.html">See full results or update</a></p>`);
  }
  function step2() {
    if (!sum || !sum.bands || !sum.bands.length)
      return step(2, "locked", "Pick colleges at your level", `<p>Finish step 1 and we'll list colleges at your level, closest to home first.</p><p class="st-meta"><a href="colleges.html">Or browse all 1,600+ programs</a></p>`);
    return step(2, "now", "Pick colleges at your level", `<div id="stPicks"><p class="st-meta">Loading colleges…</p></div>`);
  }
  function step3() {
    const ready = sum && sum.bands && sum.bands.length;
    if (!ready) return step(3, "locked", "Email coaches", `<p>Pick colleges in step 2. Then you'll email each coach from here, one school at a time.</p>`);
    return step(3, picks.length ? "now" : "next", "Email coaches", `<div id="stEmails"></div>`);
  }
  function drawEmails() {
    const box = document.getElementById("stEmails");
    if (!box) return;
    if (!picks.length) { box.innerHTML = `<p>Check the colleges you like in step 2. They'll show up here, ready to email.</p>`; return; }
    const byslug = slug => (programs || []).find(p => p.slug === slug);
    const done = picks.filter(x => sent.includes(x)).length;
    box.innerHTML = `<p>Send each coach a short, personal email with your real measurements and a link to your video. We write the first draft. You review it and send it from your own email.</p>
      <p class="st-meta"><b>${done} of ${picks.length} emailed</b> · ${acct ? "Saved to your account." : `Saved on this device. <a href="my-recruiting.html">Sign in</a> to keep your list on every device.`}</p>
      <ul class="st-list">${picks.map(slug => { const p = byslug(slug); const name = p ? p.name : slug.replace(/-/g, " "); const did = sent.includes(slug);
        return `<li><div><b class="st-name">${did ? "✓ " : ""}${esc(name)}</b><span>${did ? "Email opened. Mark it sent in My Recruiting after you send it." : (p ? esc((L.BAND_LABELS[p.band] || p.level) + ", " + p.state) : "")}</span></div><a class="st-email${did ? " st-email-done" : ""}" href="email-coach.html?from=level&school=${encodeURIComponent(slug)}" data-st-email data-st-slug="${esc(slug)}" data-track="college_email_click">${did ? "Open again" : "Write email"}</a></li>`; }).join("")}</ul>`;
  }
  function drawPicks() {
    const box = document.getElementById("stPicks");
    if (!box || !programs || !P || !L) return;
    const st = homeState(), bands = sum.bands, label = bands.map(b => L.BAND_LABELS[b]).join(" and ");
    const r = P.pick(programs, bands, st);
    const opts = L.STATE_NAMES.map(n => `<option${n === st ? " selected" : ""}>${esc(n)}</option>`).join("");
    box.innerHTML = `<label class="st-state"><span>Your home state</span><select id="stState"><option value="">Choose a state</option>${opts}</select></label>
      ${!st ? `<p class="st-meta">Choose your state to see ${esc(label)} programs near you.</p>`
        : r.list.length ? `<p class="st-meta">Check the schools you want to contact. ${picks.length ? `<b>${picks.length} picked.</b>` : ""}</p><ul class="st-list st-checks">${r.list.map(p => `<li><label class="st-check"><input type="checkbox" value="${esc(p.slug)}"${picks.includes(p.slug) ? " checked" : ""}><span class="st-box" aria-hidden="true"></span><span class="st-txt"><b>${esc(p.name)}</b><span>${esc(L.BAND_LABELS[p.band] || p.level)}, ${esc(p.state)}</span></span></label><a class="st-info" href="colleges.html#school=${encodeURIComponent(p.slug)}" aria-label="About ${esc(p.name)}">Info</a></li>`).join("")}</ul>`
        : `<p class="st-meta">No ${esc(label)} programs in or next to ${esc(st)}.</p>`}
      ${stale ? `<p class="st-meta"><b>Using a saved copy of the college list.</b> Some schools may have changed; confirm in College Finder.</p>` : ""}
      <p class="st-meta">${st && r.list.length ? "Picked by level and distance from home, not by how you'd fit a program. " : ""}<a href="colleges.html?bands=${encodeURIComponent(bands.join(","))}&from=fml">See every ${esc(label)} program</a></p>`;
    document.getElementById("stState").addEventListener("change", e => { try { localStorage.setItem((P && P.STATE_KEY) || "psr_home_state", e.target.value); } catch (_) {} drawPicks(); const s = document.getElementById("stState"); if (s) s.focus(); });
    box.querySelectorAll('.st-checks input').forEach(cb => cb.addEventListener("change", () => {
      picks = cb.checked ? picks.concat(cb.value).filter((x, i, a) => a.indexOf(x) === i) : picks.filter(x => x !== cb.value);
      persist(); updateCount(); drawEmails(); updateStep3();
    }));
  }
  function updateCount() { const m = document.querySelector("#stPicks .st-meta"); if (m) m.innerHTML = `Check the schools you want to contact. ${picks.length ? `<b>${picks.length} picked.</b>` : ""}`; }
  function updateStep3() { const li = document.getElementById("stEmails") && document.getElementById("stEmails").closest(".st-step"); if (li) { li.classList.toggle("st-now", !!picks.length); li.classList.toggle("st-next", !picks.length); } }
  function render() {
    root.innerHTML = `<ol class="st-steps">${step1()}${step2()}${step3()}</ol>`;
    if (sum && sum.bands && sum.bands.length) {
      drawEmails();
      if (programs) drawPicks();
      else P.loadPrograms().then(r => { programs = r.programs; stale = r.stale; drawPicks(); drawEmails(); })
        .catch(() => { const b = document.getElementById("stPicks"); if (b) b.innerHTML = `<p class="st-meta">The school list couldn't load. <a href="colleges.html">Open College Finder</a>.</p>`; });
    }
  }
  render();
  // Signed in: load the account's list; a list made on this device before signing in moves into the account.
  if (window.PSRWork) window.PSRWork.load("start").then(r => {
    if (!r.signedIn) return;
    acct = true;
    if (r.value) { picks = cleanList(r.value.picks); sent = cleanList(r.value.sent); }
    else if (picks.length || sent.length) window.PSRWork.save("start", { picks, sent });
    try { localStorage.removeItem(PICK_KEY); localStorage.removeItem(SENT_KEY); } catch (_) {}
    render();
  }).catch(() => {});
  // Signed in on a new device: bring the latest result over from the account.
  if (window.PSRLevelSync) window.PSRLevelSync.current().then(s => { if ((s && s.t) !== (sum && sum.t)) { sum = s || null; render(); } }).catch(() => {});
  // Carry the player's numbers into Email Coach, the same way Find My Level does.
  root.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("[data-st-email]");
    if (a && a.dataset.stSlug && !sent.includes(a.dataset.stSlug)) { sent = sent.concat(a.dataset.stSlug); persist(); setTimeout(drawEmails, 300); }
    if (a && sum && sum.handoff) { try { sessionStorage.setItem("psr_email_handoff_v2", JSON.stringify(Object.assign({}, sum.handoff, { created_at: new Date().toISOString() }))); } catch (_) {} }
  });
})();
