/* My Recruiting: plan, saved schools, emails, tracker, saved camps, profile (my-recruiting.html) */
(function () {
  "use strict";
  const L = window.PSRLogic, U = window.PSRUI, { esc, $, $$ } = U;
  const api = window.PSRData.init();
  const TABS = [["plan", "Plan"], ["saved", "Saved schools"], ["emails", "Emails"], ["tracker", "Tracker"], ["camps", "Camps"], ["profile", "Profile"]];
  const STAGES = [["researching", "Researching"], ["contacted", "Contacted"], ["talking", "Talking"], ["visited", "Visited"], ["offered", "Offered"], ["committed", "Committed"], ["not_a_fit", "Not a fit"]];
  const PREP = [["video", "Highlight video ready"], ["ncaa_registered", "Registered with NCAA Eligibility Center"], ["naia_registered", "Registered with NAIA Eligibility Center (PlayNAIA)"], ["transcript", "Unofficial transcript ready to send"], ["test_scores", "SAT/ACT taken (if needed)"], ["schedule", "Summer/fall schedule ready to share"]];
  const RULE_TEXT = {
    profile_basics: "Shows when your name, grad year, position, high school or email is missing.",
    followups_due: "Shows when a follow-up date you set on a logged message has arrived.",
    reply_waiting: "Shows when the latest message you logged for a school came from the coach.",
    d1_contact_window: "Shows in the 75 days before the general U.S. high-school Aug 1 class-year boundary, if you're interested in D1 (or haven't picked levels). Calendar periods and exceptions still apply.",
    video: "Shows until your profile has a video link or you check 'Highlight video ready'.",
    first_intros: "Shows when saved schools have no logged message and your profile is complete.",
    updates_due: "Shows when a school you've contacted hasn't heard from you in 60+ days.",
    build_list: "Shows until you've saved 10 schools.",
    ncaa_register: "Shows for sophomores and up interested in NCAA D1/D2 (or no level picked) until you check it off.",
    naia_register: "Shows for juniors and seniors with NAIA on their list until you check it off.",
    second_level: "Shows when 5+ saved schools are all the same level.",
    find_camp: "Shows when you have saved schools but no saved camps."
  };

  const S = { user: null, profile: null, programs: [], byId: new Map(), saved: [], drafts: [], comms: [], tasks: [], camps: [], savedCamps: [], rules: [], progress: [] };
  const today = () => L.toISO(L.todayET());
  const pname = id => (S.byId.get(id) || {}).name || "";
  const plevel = id => (S.byId.get(id) || {}).level || "";

  async function loadAll(generation) {
    const [profile, programs, saved, drafts, comms, tasks, camps, savedCamps, rules] = await Promise.all([
      api.getProfile(), api.listPrograms(), api.table("saved_schools").list(), api.table("email_drafts").list(),
      api.table("communications").list(), api.table("plan_tasks").list(), api.listCamps(), api.table("saved_camps").list(), api.listRules()
    ]);
    const historical = await api.listSavedCamps(savedCamps.map(c => c.camp_id));
    // This week's checked items. If the table is not there yet the card still works for the session.
    const progress = await api.table("weekly_plan_progress").list().catch(() => []);
    if (generation != null && generation !== loadGeneration) return;
    const mergedCamps = [...new Map(camps.concat(historical).map(c => [c.id, c])).values()];
    Object.assign(S, { profile, programs, saved, drafts, comms, tasks, camps: mergedCamps, savedCamps, rules, progress });
    S.byId = new Map(programs.map(p => [p.id, p]));
    await fillFromLevel();
  }

  // Fill empty profile fields from the latest Find My Level result. Never overwrites what the player typed.
  async function fillFromLevel() {
    const LS = window.PSRLevelSync; if (!LS || !S.profile) return;
    let s = null;
    try { s = await LS.current(); } catch (_) {}
    const src = s && s.handoff && s.handoff.profile; if (!src) return;
    const p = S.profile, patch = {}, empty = v => v == null || v === "";
    ["grad_year", "primary_position", "secondary_position", "bats", "throws", "height_in", "weight_lb"].forEach(k => { if (empty(p[k]) && !empty(src[k])) patch[k] = src[k]; });
    const m = Object.assign({}, p.metrics || {}); let mAdded = false;
    Object.entries(src.metrics || {}).forEach(([k, v]) => { if (empty(m[k]) && typeof v === "number") { m[k] = v; mAdded = true; } });
    if (mAdded) patch.metrics = m;
    if (s.level && (!p.find_my_level || p.find_my_level.t !== s.t)) patch.find_my_level = { t: s.t, key: s.level.key, label: s.level.label, score: s.level.score, bands: s.bands || [] };
    const filled = Object.keys(patch).filter(k => k !== "find_my_level");
    if (!Object.keys(patch).length) return;
    try {
      S.profile = await api.saveProfile(Object.assign({}, p, patch)) || Object.assign({}, p, patch);
      if (filled.length) U.toast("Filled in your profile from Find My Level");
    } catch (_) {}
  }

  // ------------------------------------------------------------ routing
  function parseHash() {
    const h = location.hash.replace(/^#/, "");
    const [tab, qs] = h.split("?");
    return { tab: TABS.some(t => t[0] === tab) ? tab : "plan", params: new URLSearchParams(qs || "") };
  }
  // Username and password for the signed-in account. recovery = arrived from a password-reset link.
  function accountDialog(recovery) {
    U.openDialog(`<form method="dialog" class="rc-acct">
      <h2>${recovery ? "Set a new password" : "Account"}</h2>
      <p class="rc-muted" style="margin-top:0">Signed in as <b>${esc(S.user.email || "")}</b></p>
      ${recovery ? "" : `<label class="rc-field">Username<input class="rc-input" id="acctUser" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" pattern="[A-Za-z0-9_.]{3,20}" maxlength="20" placeholder="Not set"><span class="rc-small">Sign in with this instead of your email. 3 to 20 letters, numbers, dots or underscores.</span></label>
      <button class="rc-btn" type="button" id="acctUserSave">Save username</button>
      <hr class="rc-hr">`}
      ${recovery ? "" : `<label class="rc-field"><span>Current password</span><input class="rc-input" id="acctPwOld" type="password" autocomplete="current-password"></label>`}
      <label class="rc-field"><span>New password <span class="rc-muted">(8+ characters)</span></span><input class="rc-input" id="acctPw" type="password" autocomplete="new-password" minlength="8"></label>
      <label class="rc-field"><span>New password again</span><input class="rc-input" id="acctPw2" type="password" autocomplete="new-password" minlength="8"></label>
      <button class="rc-btn primary" type="button" id="acctPwSave">${recovery ? "Save new password" : "Change password"}</button>
      <p class="rc-small" id="acctMsg" role="status" aria-live="polite"></p>
      <div class="rc-row" style="justify-content:flex-end"><button class="rc-btn" value="close">Close</button></div>
    </form>`, d => {
      const msg = (t, ok) => { const m = $("#acctMsg", d); m.textContent = t; m.classList.toggle("rc-gate-err", !ok && !/saved|changed/i.test(t)); };
      const ui = $("#acctUser", d);
      if (ui) api.getUsername().then(u => { if (u) ui.value = u; }).catch(() => {});
      if (ui) $("#acctUserSave", d).onclick = async () => {
        if (!ui.reportValidity()) return;
        try { const u = await api.setUsername(ui.value.trim()); ui.value = u; msg(`Username saved. You can sign in as ${u}.`); } catch (e) { msg(e.message); }
      };
      $("#acctPwSave", d).onclick = async () => {
        const pi = $("#acctPw", d);
        if (!pi.value || !pi.reportValidity()) { msg("Use a password with at least 8 characters."); return; }
        if (pi.value !== $("#acctPw2", d).value) { msg("The two new passwords don't match."); return; }
        const old = $("#acctPwOld", d);
        if (old && !old.value) { msg("Enter your current password."); return; }
        try { await api.updatePassword(pi.value, old ? old.value : undefined); if (old) old.value = ""; $("#acctPw2", d).value = ""; pi.value = ""; try { sessionStorage.removeItem("psr_pw_recovery"); } catch (_) {} msg("Password changed."); } catch (e) { msg(e.message); }
      };
    });
  }

  function shell() {
    const { tab } = parseHash();
    const counts = { saved: S.saved.length, emails: S.drafts.filter(d => d.status === "draft").length, tracker: L.dueFollowUps(S.comms, today()).length, camps: S.savedCamps.length };
    $("#app").innerHTML = `
      ${U.demoBanner(api)}
      <div class="rc-userbar"><p>Signed in${S.user.email ? ` as <b>${esc(S.user.email)}</b>` : ` as <b id="rcWho"></b>`}</p><span class="rc-row"><a class="rc-btn sm primary" id="myFeat" href="account.html" hidden>Edit my featured profile</a><button class="rc-btn sm" id="acctBtn">Account</button><button class="rc-btn sm" id="signOut">Sign out</button></span></div>
      ${tab === "plan" ? `<div id="mrHome"></div>` : ""}
      <nav class="rc-tabs" role="tablist" aria-label="My Recruiting">${TABS.map(([k, l]) => `<a class="rc-tab" role="tab" href="#${k}" aria-selected="${k === tab}">${l}${counts[k] ? `<span class="rc-count">${counts[k]}</span>` : ""}</a>`).join("")}</nav>
      <div id="tab"></div>`;
    $("#signOut").onclick = async () => { if (window.PSRLevelSync) window.PSRLevelSync.forgetAccount(); await api.signOut(); location.hash = "signin"; start(); };
    $("#acctBtn").onclick = () => accountDialog(false);
    let recovering = false; try { recovering = sessionStorage.getItem("psr_pw_recovery") === "1"; } catch (_) {}
    // A featured player's first sign-in uses a temporary password: they pick their own before anything else.
    if (recovering || S.user.mustChangePassword) accountDialog(true);
    if (!S.user.email) api.getUsername().then(u => { const w = $("#rcWho"); if (w && u) w.textContent = u; }).catch(() => {});
    if (api.myFeaturedProfile) api.myFeaturedProfile().then(p => { const a = $("#myFeat"); if (a && p) { a.hidden = false; a.title = "Edit " + p.name + "'s profile page"; } }).catch(() => {});
    if (tab === "plan") fillHome();
    ({ plan: renderPlan, saved: renderSaved, emails: renderEmails, tracker: renderTracker, camps: renderCamps, profile: renderProfile })[tab]();
  }


  // ------------------------------------------------------------ HOME (top of the Plan tab)
  // One next action, what's done, what needs attention, and where they left off. Built only from this
  // account's own rows (profile, saved schools, emails, logged messages, saved camps, Find My Level).
  const addDays = (iso, n) => { const d = L.parseISO(iso); d.setDate(d.getDate() + n); return L.toISO(d); };
  function homeModel(level) {
    const t = today(), comms = S.comms || [], drafts = S.drafts || [];
    const sentComms = comms.filter(c => c.direction === "sent");
    const sentDrafts = drafts.filter(d => d.status === "sent" && !sentComms.some(c => c.draft_id === d.id));
    const openDrafts = drafts.filter(d => d.status === "draft");
    const emailsSent = sentComms.length + sentDrafts.length;
    const due = L.dueFollowUps(comms, t);
    // Schools where the latest logged message is one they sent 7+ days ago, with no reply logged since and no follow-up date set.
    const byProg = new Map();
    comms.filter(c => c.program_id).forEach(c => { const k = c.program_id, cur = byProg.get(k); if (!cur || String(c.occurred_on) > String(cur.occurred_on) || (c.occurred_on === cur.occurred_on && String(c.created_at) > String(cur.created_at))) byProg.set(k, c); });
    const quiet = [...byProg.values()].filter(c => c.direction === "sent" && !c.follow_up_on && c.occurred_on <= addDays(t, -7) && !due.some(d => d.program_id === c.program_id))
      .sort((a, b) => String(a.occurred_on).localeCompare(String(b.occurred_on)));
    const campById = new Map((S.camps || []).map(c => [c.id, c]));
    const lvl = level && level.level ? { label: level.level.label, bands: level.bands || [] } : (S.profile && S.profile.find_my_level ? { label: S.profile.find_my_level.label, bands: S.profile.find_my_level.bands || [] } : null);
    const bandsQ = lvl && lvl.bands.length ? `?bands=${encodeURIComponent(lvl.bands.join(","))}&from=fml` : "";
    const campName = x => x.c.title || "camp";
    const school = id => pname(id) || "this school";
    // Upcoming = saved camps whose end date has not passed in Eastern time, still marked interested/registered.
    const upcoming = (S.savedCamps || []).filter(sc => sc.status !== "skipped" && sc.status !== "attended")
      .map(sc => ({ sc, c: campById.get(sc.camp_id) }))
      .filter(x => x.c && L.isUpcomingCamp(x.c, t))
      .sort((a, b) => a.c.start_date.localeCompare(b.c.start_date));
    const colleges = (S.saved || []).map(s => {
      const p = S.byId.get(s.program_id) || {};
      return p.name ? { name: p.name, level: p.level || "", stage: s.stage || "", href: "#saved" } : null;
    }).filter(Boolean);
    // Next action is this week's open roadmap step, not a separate invented queue.
    const week = plan();
    const step = (week.next || [])[0];
    let next;
    if (step) {
      next = { t: step.title, d: step.detail || "", href: (step.action && step.action.href) || "#plan", label: (step.action && step.action.label) || "Open this step", k: step.rule_key || "plan_task" };
    } else {
      next = { t: "You're caught up this week", d: "Nothing is open on your roadmap right now. Saved schools and upcoming camps are below.", href: "#plan", label: "See my roadmap", k: "caught_up" };
    }
    const attention = due.map(c => ({ t: `Follow-up due: ${school(c.program_id)}`, s: `set for ${L.fmtDate(c.follow_up_on)}`, href: `#emails?kind=follow_up&program=${c.program_id}` }))
      .concat(upcoming.filter(x => x.c.start_date <= addDays(t, 14)).map(x => ({ t: `Camp coming up: ${campName(x)}`, s: L.fmtDate(x.c.start_date, { weekday: "short", month: "short", day: "numeric" }), href: "#camps" })));
    // Last thing they did, from row timestamps.
    const ev = [];
    S.saved.forEach(r => ev.push({ at: r.created_at, t: `Saved ${school(r.program_id)}`, href: "#saved", label: "Saved schools" }));
    drafts.forEach(d => ev.push({ at: d.updated_at || d.created_at, t: d.status === "sent" ? `Sent an email to ${school(d.program_id)}` : `Started an email to ${school(d.program_id)}`, href: d.status === "sent" ? "#emails" : `#emails?draft=${d.id}`, label: d.status === "sent" ? "Emails" : "Finish the draft" }));
    comms.forEach(c => ev.push({ at: c.created_at, t: `Logged a ${c.direction === "received" ? "message from" : "message to"} ${school(c.program_id)}`, href: c.program_id ? `#tracker?program=${c.program_id}` : "#tracker", label: "Tracker" }));
    (S.savedCamps || []).forEach(sc => { const c = campById.get(sc.camp_id); ev.push({ at: sc.updated_at || sc.created_at, t: `Saved ${c ? c.title || "a camp" : "a camp"}`, href: "#camps", label: "My camps" }); });
    if (level && level.t) ev.push({ at: new Date(level.t).toISOString(), t: `Ran Find My Level (${lvl ? lvl.label : ""})`, href: "find-my-level.html", label: "See my results" });
    const last = ev.filter(e => e.at && !isNaN(new Date(e.at))).sort((a, b) => String(new Date(b.at).toISOString()).localeCompare(new Date(a.at).toISOString()))[0] || null;
    const openFu = L.openFollowUps(comms, t);
    return { next, lvl, savedN: colleges.length, emailsSent, draftsN: openDrafts.length, campsN: upcoming.length, colleges, upcoming, attention, last, due, openFu };
  }
  // "This week" plan (recruiting/weekly-plan.js). Counted once per page load, after the Find My Level result is known.
  let wpViewed = false;
  function wpModel(level, roadmap) {
    const WP = window.PSRWeeklyPlan; if (!WP) return null;
    let home = ""; try { home = localStorage.getItem("psr_home_state") || ""; } catch (_) {}
    return WP.build({
      today: today(), profile: S.profile, saved: S.saved, programs: S.programs, comms: S.comms, drafts: S.drafts, level, progress: S.progress, homeState: home,
      pick: window.PSRPicks ? window.PSRPicks.pick : null, roadmap
    });
  }
  function wpTrack(action, detail) { try { if (window.PSR && window.PSR.track) window.PSR.track(action, detail); } catch (_) {} }
  function wireWeekly(box, level) {
    const card = $("#wpCard", box); if (!card) return;
    const WP = window.PSRWeeklyPlan, ws = WP.weekStart(today());
    const refresh = () => {
      const boxes = $$("input[data-wp-key]", card), done = boxes.filter(b => b.checked).length;
      const t = $(".wp-prog-t", card), bar = $(".wp-bar i", card);
      if (t) t.innerHTML = `<b>${done}</b> of ${boxes.length} done`;
      if (bar) bar.style.width = (boxes.length ? Math.round(100 * done / boxes.length) : 0) + "%";
      $$(".wp-item", card).forEach(li => li.classList.toggle("done", !!(li.querySelector("input") || {}).checked));
    };
    const redraw = () => { const open = (document.getElementById("wpHow") || {}).open; drawHome(level); const h = document.getElementById("wpHow"); if (h && open) h.open = true; };
    $$("input[data-wp-key]", card).forEach(cb => cb.onchange = async () => {
      const key = cb.dataset.wpKey, sec = cb.dataset.wpSec; cb.disabled = true;
      try {
        if (cb.checked) {
          if (!S.progress.some(r => r.week_start === ws && r.item_key === key)) S.progress.push(await api.table("weekly_plan_progress").insert({ week_start: ws, item_key: key }));
          wpTrack("weekly_plan_item_done", sec);
        } else {
          const rows = S.progress.filter(r => r.week_start === ws && r.item_key === key);
          for (const r of rows) await api.table("weekly_plan_progress").remove(r.id);
          S.progress = S.progress.filter(r => !rows.includes(r));
        }
      } catch (_) { cb.checked = !cb.checked; U.toast("Couldn't save that. Try again."); }
      cb.disabled = false; refresh();
    });
    // One-tap save from the plan: builds the college list the outreach tracker runs on.
    $$("[data-wp-save]", card).forEach(b => b.onclick = async () => {
      const id = b.dataset.wpSave; b.disabled = true;
      try {
        if (!S.saved.some(x => x.program_id === id)) S.saved.push(await api.table("saved_schools").insert({ program_id: id, interest: "medium", stage: "researching" }));
        wpTrack("weekly_plan_item_click", "save");
        const n = S.saved.length; U.toast(n >= 3 ? "Saved. Your list has " + n + " schools." : "Saved. " + n + " of 3.");
        redraw();
      } catch (_) { b.disabled = false; U.toast("Couldn't save that. Try again."); }
    });
    // For emails sent outside the tool: log them here so follow-ups work from now on. Nothing is ever sent for you.
    $$("[data-wp-log]", card).forEach(b => b.onclick = async () => {
      const id = b.dataset.wpLog; b.disabled = true;
      try {
        const row = await api.table("communications").insert({ program_id: id, direction: "sent", kind: "introduction", channel: "email", occurred_on: today(), follow_up_on: addDays(today(), 10), summary: "Marked as emailed from This week" });
        S.comms.push(row);
        const sv = S.saved.find(x => x.program_id === id);
        if (sv && sv.stage === "researching") { try { Object.assign(sv, await api.table("saved_schools").update(sv.id, { stage: "contacted" })); } catch (_) {} }
        wpTrack("weekly_plan_item_done", "contact");
        U.toast("Logged. A follow-up shows up here in 10 days if no reply is logged.");
        redraw();
      } catch (_) { b.disabled = false; U.toast("Couldn't save that. Try again."); }
    });
    $$("[data-wp-reply]", card).forEach(b => b.onclick = async () => {
      const id = b.dataset.wpReply; b.disabled = true;
      try {
        S.comms.push(await api.table("communications").insert({ program_id: id, direction: "received", kind: "reply", channel: "email", occurred_on: today(), summary: "Marked as replied from This week" }));
        if (!S.progress.some(r => r.week_start === ws && r.item_key === "followup:" + id)) S.progress.push(await api.table("weekly_plan_progress").insert({ week_start: ws, item_key: "followup:" + id }));
        wpTrack("weekly_plan_item_done", "follow");
        redraw();
      } catch (_) { b.disabled = false; U.toast("Couldn't save that. Try again."); }
    });
  }
  function drawHome(level, final) {
    const box = $("#mrHome"); if (!box) return;
    const m = homeModel(level), n = m.next;
    const RP = window.PSRReturnPanel;
    const rpModel = RP ? RP.build({
      user: S.user, profile: S.profile, level, saved: S.saved, programs: S.byId,
      camps: S.camps, comms: S.comms, drafts: S.drafts, savedCamps: S.savedCamps, today: today()
    }, { allowPlayerLogin: true }) : { show: false };
    const wp = wpModel(level, n && n.k !== "caught_up" ? n : null);
    // The card's own empty state replaces the "nothing saved yet" panel; the full return panel shows once there is something to pick up.
    const rpHtml = rpModel.show && !(wp && rpModel.empty) ? RP.html(rpModel) : "";
    const when = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
    const name = (S.profile && S.profile.first_name || "").trim().split(/\s+/)[0];
    const campWhen = c => L.fmtDate(c.start_date, { weekday: "short", month: "short", day: "numeric" });
    const collegeItems = m.colleges.length
      ? `<ul class="mr-list">${m.colleges.slice(0, 5).map(s => `<li><a href="${esc(s.href)}">${esc(s.name)}</a>${s.level || s.stage ? `<small>${esc([s.level, s.stage && s.stage.replace(/_/g, " ")].filter(Boolean).join(" · "))}</small>` : ""}</li>`).join("")}</ul>${m.colleges.length > 5 ? `<p class="rc-small"><a class="rc-link" href="#saved">See all ${m.colleges.length}</a></p>` : ""}`
      : `<p class="rc-muted">No schools saved yet.</p><a class="rc-btn sm" href="colleges.html">Find colleges</a>`;
    const campItems = m.upcoming.length
      ? `<ul class="mr-list">${m.upcoming.slice(0, 5).map(x => `<li><a href="#camps">${esc(x.c.title || "Camp")}</a><small>${esc([campWhen(x.c), x.c.program_name || x.c.host_name || ""].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul>${m.upcoming.length > 5 ? `<p class="rc-small"><a class="rc-link" href="#camps">See all ${m.upcoming.length}</a></p>` : ""}`
      : `<p class="rc-muted">No upcoming camps saved.</p><a class="rc-btn sm" href="camps.html">Find camps</a>`;
    const fuItems = (m.due && m.due.length)
      ? `<ul class="mr-list">${m.due.map(c => `<li><a href="#emails?kind=follow_up&program=${esc(c.program_id)}">${esc("Follow up with " + (pname(c.program_id) || "this school"))}</a><small>Due ${esc(L.fmtDate(c.follow_up_on))}${c.subject ? " · " + esc(c.subject) : ""}</small></li>`).join("")}</ul>`
      : `<p class="rc-muted">Nothing is due.${(m.openFu && m.openFu.length) ? " Upcoming: " + m.openFu.filter(c => !m.due.some(d => d.id === c.id)).map(c => (pname(c.program_id) || "this school") + " on " + L.fmtDate(c.follow_up_on)).join("; ") + "." : " After you log a first email, a follow-up date is set for 10 days later."}</p>`;
    const fuBox = `<div class="mr-box" id="mrFollowups"><h3>Follow-ups due</h3>${fuItems}
      <p class="rc-small">We never send the follow-up for you — draft it in Email Coach when the date arrives.</p>
      ${(m.openFu && m.openFu.length) ? `<button class="rc-btn sm" type="button" id="icsFollowups">Add follow-ups to calendar (.ics)</button>` : ""}
      <p class="rc-small"><a class="rc-link" href="#tracker">Open the due list in Tracker</a></p></div>`;
    const attn = m.attention.length
      ? `<div class="mr-box mr-attn"><h3>Needs attention</h3><ul class="mr-list">${m.attention.slice(0, 6).map(a => `<li><a href="${esc(a.href)}">${esc(a.t)}</a><small>${esc(a.s)}</small></li>`).join("")}</ul>${m.attention.length > 6 ? `<p class="rc-small">+${m.attention.length - 6} more in Tracker and Camps</p>` : ""}</div>`
      : "";
    // When the return panel is showing, skip the duplicate saved-school / camp / progress grid.
    const rest = rpHtml ? `${fuBox}${attn}` : `<div class="mr-grid">
        <div class="mr-box"><h3>Your progress</h3><ul class="mr-stats">
          <li><b>${m.lvl ? esc(m.lvl.label) : "Not yet"}</b><span>Find My Level</span></li>
          <li><b>${m.savedN}</b><span>saved school${m.savedN === 1 ? "" : "s"}</span></li>
          <li><b>${m.emailsSent}</b><span>email${m.emailsSent === 1 ? "" : "s"} sent${m.draftsN ? ` · ${m.draftsN} draft${m.draftsN === 1 ? "" : "s"}` : ""}</span></li>
          <li><b>${m.campsN}</b><span>upcoming camp${m.campsN === 1 ? "" : "s"}</span></li></ul>
          ${m.last ? `<p class="mr-left">Last: ${esc(m.last.t)}${when(m.last.at) ? ` <small class="rc-muted">· ${esc(when(m.last.at))}</small>` : ""}</p>` : ""}</div>
        <div class="mr-box"><h3>Saved colleges</h3>${collegeItems}</div>
        <div class="mr-box"><h3>Upcoming camps</h3>${campItems}</div>
      </div>
      ${fuBox}
      <div class="mr-box mr-attn"><h3>Needs attention</h3>${m.attention.length ? `<ul class="mr-list">${m.attention.slice(0, 6).map(a => `<li><a href="${esc(a.href)}">${esc(a.t)}</a><small>${esc(a.s)}</small></li>`).join("")}</ul>${m.attention.length > 6 ? `<p class="rc-small">+${m.attention.length - 6} more in Tracker and Camps</p>` : ""}` : `<p class="rc-muted">Nothing needs attention. Follow-ups that are due and camps in the next 14 days show up here.</p>`}</div>`;
    // The weekly card replaces the old single "this week's step" banner; that step now sits at the bottom of the card.
    const stepBanner = wp ? "" : `<div class="mr-next"><p class="mr-k" id="mrHomeT">${name ? `${esc(name)}, this week's step` : "This week's step"}</p><h2>${esc(n.t)}</h2>${n.d ? `<p>${esc(n.d)}</p>` : ""}
        <a class="rc-btn primary" href="${esc(n.href)}" data-track="mr_next_click" data-track-detail="${esc(n.k)}">${esc(n.label)}</a></div>`;
    box.innerHTML = `${wp ? window.PSRWeeklyPlan.html(wp) : ""}${rpHtml}<section class="mr-home" aria-label="Your recruiting at a glance">
      ${stepBanner}
      ${rest}
    </section>`;
    wireWeekly(box, level);
    if (final && wp && !wpViewed) { wpViewed = true; wpTrack("weekly_plan_view", wp.emptyKind === "none" ? "empty" : wp.emptyKind ? "partial" : "filled"); }
    const icsBtn = $("#icsFollowups", box);
    if (icsBtn) icsBtn.onclick = () => U.download("follow-ups.ics", L.buildFollowUpICS((m.openFu || []).map(c => ({ id: c.id, program_id: c.program_id, follow_up_on: c.follow_up_on, subject: c.subject, school: pname(c.program_id) || "this school" }))), "text/calendar");
  }
    function fillHome() {
    drawHome(null);
    const LS = window.PSRLevelSync;
    if (LS) LS.current().then(s => drawHome(s, true)).catch(() => drawHome(null, true));
    else drawHome(null, true);
  }

  // ------------------------------------------------------------ PLAN
  function ruleLink(key) {
    const r = S.rules.find(x => x.rule_key === key);
    if (!r || !U.safeUrl(r.source_url)) return "";
    return `<a class="rc-link" href="${esc(r.source_url)}" target="_blank" rel="noopener">Official source</a>${r.last_checked ? ` <span class="rc-small">(checked ${esc(L.fmtDate(r.last_checked))})</span>` : ""}`;
  }
  function plan() {
    const cands = L.planCandidates({ profile: S.profile, saved: S.saved, comms: S.comms, savedCamps: S.savedCamps, camps: S.camps, today: today(), programName: pname, programLevel: plevel });
    return L.planView(cands, S.tasks, today(), 3);
  }
  function taskCard(t, compact) {
    const a = t.action;
    return `<article class="rc-task${t.status === "done" ? " done" : ""}" data-task="${esc(t.rule_key || t.id)}">
      <h3>${esc(t.title)}</h3>
      ${t.detail ? `<p>${esc(t.detail)}</p>` : ""}
      ${t.status === "postponed" && t.postponed_until ? `<p class="rc-why">Postponed until ${esc(L.fmtDate(t.postponed_until))}</p>` : ""}
      ${compact ? `<p class="rc-why">Why this shows: ${esc(t.why || "")}</p>` : `<div class="rc-task-btns">
        ${a ? `<a class="rc-btn sm primary" href="${esc(a.href)}"${a.external ? ' target="_blank" rel="noopener"' : ""}>${esc(a.label)}</a>` : ""}
        ${t.status !== "done" ? `<button class="rc-btn sm" data-act="done">Done</button>` : `<button class="rc-btn sm" data-act="reopen">Reopen</button>`}
        <details class="rc-task-more"><summary>More</summary><div class="rc-task-more-b">
          <p class="rc-why">Why this shows: ${esc(t.why || "")}${t.ruleRef ? ` · ${ruleLink(t.ruleRef)}` : ""}</p>
          ${t.status !== "done" ? `<button class="rc-btn sm" data-act="postpone">Postpone</button>` : ""}
          <button class="rc-btn sm" data-act="edit">Edit</button>
          ${t.custom ? `<button class="rc-btn sm danger" data-act="delete">Delete</button>` : `<button class="rc-btn sm" data-act="dismiss">Not relevant</button>`}
        </div></details>
      </div>`}
    </article>`;
  }
  // Progress history: every Find My Level result saved to the account, with what changed since the last one.
  const HIST_METRICS = [
    ["maxEv", "Exit velo", "mph", 1], ["sixty", "60", "s", -1], ["ifVelo", "IF arm", "mph", 1], ["ofVelo", "OF arm", "mph", 1],
    ["pop", "Pop", "s", -1], ["cVelo", "C arm", "mph", 1], ["typFb", "FB sits", "mph", 1], ["maxFb", "FB peak", "mph", 1], ["strikePct", "Strike %", "%", 1]
  ];
  function histMetrics(r) { return (r && r.input && r.input.metrics) || {}; }
  function drawHistory(list) {
    const el = $("#levelHistory"); if (!el) return;
    const rows = (list || []).filter(r => r && r.level);
    if (rows.length < 2) { el.innerHTML = `<p class="rc-small rc-hist-empty">Retest anytime: each result you save here is kept, so you can see your numbers move toward the next level.</p>`; return; }
    const keys = HIST_METRICS.filter(([k]) => rows.some(r => histMetrics(r)[k] != null));
    const fmt = (v, u) => v == null ? "–" : (u === "s" ? Number(v).toFixed(2) : String(Math.round(v * 10) / 10));
    const chg = (now, prev, dir, u) => {
      if (now == null || prev == null || now === prev) return "";
      const d = Math.round((now - prev) * 100) / 100, better = d * dir > 0;
      return `<small class="${better ? "rc-up" : "rc-down"}">${d > 0 ? "+" : "−"}${fmt(Math.abs(d), u)}</small>`;
    };
    const first = rows[rows.length - 1], last = rows[0];
    const gains = keys.map(([k, lbl, u, dir]) => { const a = histMetrics(first)[k], b = histMetrics(last)[k]; return a != null && b != null && b !== a ? { lbl, u, d: b - a, better: (b - a) * dir > 0 } : null; }).filter(Boolean);
    const headline = gains.length ? gains.filter(g => g.better).map(g => `${g.lbl} ${g.d > 0 ? "+" : "−"}${fmt(Math.abs(g.d), g.u)}${g.u === "%" ? " pts" : " " + g.u}`).join(", ") : "";
    const date = t => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" }); };
    el.innerHTML = `<details class="rc-hist" open><summary>Your progress <span class="rc-small">(${rows.length} results)</span></summary>
      ${headline ? `<p class="rc-hist-win">Since ${esc(new Date(first.t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }))}: ${esc(headline)}</p>` : ""}
      <div class="rc-hist-wrap"><table class="rc-hist-t"><thead><tr><th>Date</th><th>Level</th>${keys.map(([, l]) => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>
      ${rows.slice(0, 10).map((r, i) => { const prev = rows[i + 1], m = histMetrics(r), pm = histMetrics(prev);
        return `<tr><td>${esc(date(r.t))}</td><td>${esc(r.level.short || r.level.label)} <small>${esc(r.level.score)}</small></td>${keys.map(([k, , u, dir]) => `<td>${fmt(m[k], u)}${prev ? chg(m[k], pm[k], dir, u) : ""}</td>`).join("")}</tr>`; }).join("")}
      </tbody></table></div>
      <p class="rc-small">Your own entered numbers. Retest under the same conditions so changes are real.</p></details>`;
  }
  // Find My Level result from the account (or this device), with the next two steps.
  function fillLevelCard() {
    const box = $("#levelCard"); if (!box) return;
    const draw = s => {
      if (!$("#levelCard")) return;
      const LB = L.BAND_LABELS || {};
      if (!s || !s.level) { box.innerHTML = `<div class="rc-card rc-levelcard"><h2>Your level</h2><p class="rc-muted">Find out which college levels your measurements line up with. It takes about 3 minutes and saves here.</p><a class="rc-btn primary" href="find-my-level.html">Find my level</a></div>`; return; }
      const d = new Date(s.t), when = isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      const bands = (s.bands || []).join(",");
      box.innerHTML = `<div class="rc-card rc-levelcard"><p class="rc-levelcard-k">Your level</p>
        <p class="rc-levelcard-l"><b>${esc(s.level.label)}</b><span>${esc(s.level.score)}/100 ${s.level.primary ? "best college match" : "closest level"}</span></p>
        <p class="rc-small">${esc([s.position ? s.position.charAt(0).toUpperCase() + s.position.slice(1) : "", s.gradYear ? "Class of " + s.gradYear : "", when ? "checked " + when : ""].filter(Boolean).join(", "))}</p>
        <div class="rc-row" style="gap:8px;flex-wrap:wrap"><a class="rc-btn primary" href="colleges.html?bands=${encodeURIComponent(bands)}&from=fml">Colleges at my level</a><a class="rc-btn" href="find-my-level.html">See or update my results</a></div>
        <div id="levelHistory"></div></div>`;
      if (LS && LS.history) LS.history(20).then(h => drawHistory(h)).catch(() => {});
    };
    const LS = window.PSRLevelSync;
    if (!LS) { box.innerHTML = ""; return; }
    LS.current().then(s => {
      draw(s);
      // A result saved on this device while signed out: only added to this account if they say it's theirs.
      return LS.pendingImport().then(a => {
        if (!a || !a.level || !$("#levelCard")) return;
        const d = new Date(a.t), when = isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        box.insertAdjacentHTML("beforeend", `<div class="rc-card rc-import" role="region" aria-label="Result saved on this device">
          <p><b>A Find My Level result is saved on this device</b> (${esc(a.level.label)}, ${esc(a.position || "")}${when ? ", " + esc(when) : ""}). Add it to this account? Only add your own result.</p>
          <div class="rc-row" style="gap:8px;flex-wrap:wrap"><button class="rc-btn primary" type="button" id="impYes">Add to my account</button><button class="rc-btn" type="button" id="impNo">It's not mine. Remove it from this device</button></div></div>`);
        $("#impYes").onclick = async () => { try { await LS.importAnon(); U.toast("Added to your account"); renderPlan(); } catch (e) { U.toast(e.message); } };
        $("#impNo").onclick = () => { LS.discardAnon(); U.toast("Removed from this device"); renderPlan(); };
      });
    }).catch(() => draw(null));
  }

  function renderPlan() {
    const p = S.profile, v = plan();
    const cy = p.grad_year ? L.classYear(p.grad_year, today()) : null;
    const kd = p.grad_year ? L.keyDates(p.grad_year) : null;
    const later = v.all.filter(t => !v.next.includes(t));
    queueMicrotask(fillLevelCard);
    $("#tab").innerHTML = `<div id="levelCard"></div>
      <div class="rc-cols rc-cols-side" style="--rc-side:320px">
        <div>
          <h2 style="margin:0 0 12px">Your next 3 steps</h2>
          <div class="rc-tasks">${v.next.map(t => taskCard(t)).join("") || `<div class="rc-empty">Nothing urgent. Nice work. Add your own task below or check back after you log new messages.</div>`}</div>
          <details class="rc-panel" style="margin-top:16px"><summary><b>Everything else (${later.length})</b></summary>
            <div class="rc-tasks" style="margin-top:12px">${later.map(t => taskCard(t)).join("") || `<p class="rc-muted">No other tasks.</p>`}</div>
          </details>
          <form class="rc-panel" id="addTask" style="margin-top:16px">
            <h3>Add your own task</h3>
            <div class="rc-grid2"><label class="rc-field">Task<input class="rc-input" name="title" required maxlength="140" placeholder="e.g. Ask coach for a recommendation"></label>
            <label class="rc-field">Due date <small>(optional)</small><input class="rc-input" type="date" name="due_on"></label></div>
            <label class="rc-field" style="margin-top:10px">Notes <small>(optional)</small><input class="rc-input" name="detail" maxlength="400"></label>
            <button class="rc-btn primary" style="margin-top:12px">Add task</button>
          </form>
        </div>
        <aside>
          <section class="rc-panel">
            <h3>Your timeline</h3>
            ${window.PSRCalendar ? (() => { const c=window.PSRCalendar.status(); return `<p class="rc-note"><b>NCAA D1 baseball: ${esc(c.label)}</b><br>${esc(c.text)} <a class="rc-link" href="${esc(c.source)}" target="_blank" rel="noopener">${esc(c.season)} official calendar</a></p>`; })() : ""}
            ${p.grad_year ? `<dl class="rc-dl"><dt>Class</dt><dd>${esc(p.grad_year)} (${esc(cy.label)})</dd>
              <dt>D1 class-year communication boundary</dt><dd>${esc(L.fmtDate(kd.d1Contact))}<br>${ruleLink("d1_contact_start")}<br><small>General U.S. high-school timeline. Calendar periods and individual exceptions still apply.</small></dd>
              <dt>D2 off-campus contact / official visits</dt><dd>${esc(L.fmtDate(kd.d2Contact))}<br>${ruleLink("d2_contact_start") || ""}</dd></dl>`
              : `<p class="rc-muted" style="margin:0">Add your grad year in <a class="rc-link" href="#profile">Profile</a> to see your key dates.</p>`}
          </section>
          <section class="rc-panel">
            <h3>Getting ready</h3>
            <div class="rc-checks" id="prep">${PREP.map(([k, l]) => `<label class="rc-check"><input type="checkbox" data-prep="${k}"${(p.prep || {})[k] ? " checked" : ""}>${esc(l)}</label>`).join("")}</div>
          </section>
          <details class="rc-panel"><summary><b>How these steps are chosen</b></summary>
            <p class="rc-small">Each step comes from a fixed rule using your grad year, profile, saved schools and the messages you log. Nothing is guessed about you, and no step predicts interest from any school.</p>
            <ul class="rc-small" style="padding-left:18px">${L.PLAN_RULES.map(r => `<li><b>${esc(r.key.replace(/_/g, " "))}</b>: ${esc(RULE_TEXT[r.key] || "")}</li>`).join("")}</ul>
            <p class="rc-small"><b>Recruiting rules we use</b></p>
            <ul class="rc-small" style="padding-left:18px">${S.rules.map(r => `<li>${esc(r.level)}: ${esc(r.summary)} ${U.safeUrl(r.source_url) ? `<a class="rc-link" href="${esc(r.source_url)}" target="_blank" rel="noopener">Source</a>` : ""}</li>`).join("")}</ul>
          </details>
        </aside>
      </div>`;
    $$("#prep input").forEach(cb => cb.onchange = async () => {
      S.profile.prep = Object.assign({}, S.profile.prep || {}, { [cb.dataset.prep]: cb.checked });
      S.profile = await api.saveProfile({ prep: S.profile.prep }).catch(e => (U.toast(e.message), S.profile)) || S.profile;
      shell();
    });
    $("#addTask").onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      try {
        const r = await api.table("plan_tasks").insert({ title: f.elements.namedItem("title").value.trim(), detail: f.elements.namedItem("detail").value.trim() || null, due_on: f.elements.namedItem("due_on").value || null, status: "open" });
        S.tasks.push(r); U.toast("Task added"); shell();
      } catch (err) { U.toast(err.message); }
    };
    $$("[data-task] [data-act]").forEach(b => b.onclick = () => taskAction(b.closest("[data-task]").dataset.task, b.dataset.act, v.all));
  }
  async function saveTaskState(t, patch) {
    const tbl = api.table("plan_tasks");
    let row = t.custom ? S.tasks.find(x => x.id === t.id) : S.tasks.find(x => x.rule_key === t.rule_key);
    if (row) { const r = await tbl.update(row.id, patch); Object.assign(row, r); }
    else { const r = await tbl.insert(Object.assign({ rule_key: t.rule_key, title: t.title, detail: t.detail || null }, patch)); S.tasks.push(r); }
  }
  async function taskAction(key, act, all) {
    const t = all.find(x => (x.rule_key || x.id) === key); if (!t) return;
    try {
      if (act === "done") await saveTaskState(t, { status: "done", completed_at: new Date().toISOString(), rule_subkey: t.subkey || null });
      else if (act === "dismiss") await saveTaskState(t, { status: "dismissed", rule_subkey: t.subkey || null });
      else if (act === "reopen") await saveTaskState(t, { status: "open", completed_at: null, postponed_until: null });
      else if (act === "delete") { if (await U.confirmDialog("Delete this task?")) { await api.table("plan_tasks").remove(t.id); S.tasks = S.tasks.filter(x => x.id !== t.id); } }
      else if (act === "postpone") {
        const def = L.toISO(L.addDays(today(), 7));
        U.openDialog(`<form method="dialog" id="pp"><h2>Postpone</h2><label class="rc-field">Show this again on<input class="rc-input" type="date" name="d" value="${def}" min="${L.toISO(L.addDays(today(), 1))}" required></label><div class="rc-dlg-actions"><button class="rc-btn" value="cancel" formnovalidate>Cancel</button><button class="rc-btn primary" value="ok">Postpone</button></div></form>`, d => {
          $("#pp", d).onsubmit = async e => { if (e.submitter && e.submitter.value === "cancel") return; e.preventDefault(); await saveTaskState(t, { status: "postponed", postponed_until: e.target.elements.namedItem("d").value }); d.close(); U.toast("Postponed"); shell(); };
        });
        return;
      } else if (act === "edit") {
        U.openDialog(`<form method="dialog" id="ed"><h2>Edit task</h2><label class="rc-field">Task<input class="rc-input" name="title" value="${esc(t.title)}" required maxlength="140"></label><label class="rc-field" style="margin-top:10px">Notes<textarea class="rc-textarea" style="min-height:100px" name="detail">${esc(t.detail || "")}</textarea></label>${t.custom ? `<label class="rc-field" style="margin-top:10px">Due date<input class="rc-input" type="date" name="due_on" value="${esc(t.due_on || "")}"></label>` : ""}<div class="rc-dlg-actions"><button class="rc-btn" value="cancel" formnovalidate>Cancel</button><button class="rc-btn primary" value="ok">Save</button></div></form>`, d => {
          $("#ed", d).onsubmit = async e => { if (e.submitter && e.submitter.value === "cancel") return; e.preventDefault(); const f = e.target; const patch = { title: f.elements.namedItem("title").value.trim(), detail: f.elements.namedItem("detail").value.trim() || null, edited: true }; if (f.elements.namedItem("due_on")) patch.due_on = f.elements.namedItem("due_on").value || null; await saveTaskState(t, patch); d.close(); U.toast("Saved"); shell(); };
        });
        return;
      }
      shell();
    } catch (e) { U.toast(e.message); }
  }

  // ------------------------------------------------------------ SAVED SCHOOLS
  // Outreach status for a saved school, from what's actually saved: drafts and logged messages (never guessed).
  const OUT = { researching: "Researching", drafted: "Drafted", sent: "Sent", replied: "Replied", followup: "Follow up due", closed: "Closed" };
  function outreachStatus(s, st) {
    if (["not_a_fit", "committed"].includes(s.stage)) return "closed";
    if (st.nextFollowUpOn && st.nextFollowUpOn <= L.toISO(today())) return "followup";
    if (st.received) return "replied";
    if (st.sent) return "sent";
    if ((S.drafts || []).some(d => d.program_id === s.program_id && d.status !== "sent")) return "drafted";
    return "researching";
  }
  // One line per saved school that has a roster check (see recruiting/evidence.js).
  function evLine(p) {
    const EV = window.PSREvidence, rec = S.evidence && p.slug && S.evidence[p.slug];
    if (!EV || !rec) return "";
    const pr = S.profile || {}, o = EV.outlook(rec, pr.grad_year, pr.primary_position);
    const txt = o.status === "ok" ? `${o.onRoster} ${o.groupLabel.toLowerCase()} on the ${o.season} roster. ${o.leaving} projected to finish before your first spring.`
      : o.status === "need_input" ? `Add your class and position to your profile to count your spot on the ${rec.season} roster.`
      : o.status === "too_early" ? `${rec.season} roster posted. Too early to read for your class.` : `${o.onRoster} ${o.groupLabel.toLowerCase()} on the ${o.season} roster.`;
    return `<p class="rc-small" style="margin:8px 0 0"><span class="rc-ev-tag">Roster checked</span> ${esc(txt)} <a class="rc-link" href="colleges.html#school=${encodeURIComponent(p.slug)}">Why this school</a></p>`;
  }
  function renderSaved() {
    if (!S.evidence && !S.evLoading && window.PSREvidence) { S.evLoading = true; fetch("data/school-evidence-v1.json?v=10").then(r => r.ok ? r.json() : null).then(d => { S.evidence = (d && d.schools) || {}; if (document.querySelector("[data-saved]")) renderSaved(); }).catch(() => { S.evidence = {}; }); }
    const rows = S.saved.map(s => ({ s, p: S.byId.get(s.program_id) || { name: "(school removed)", level: "" }, st: L.schoolStatus(s.program_id, S.comms) }))
      .sort((a, b) => ["high", "medium", "low"].indexOf(a.s.interest) - ["high", "medium", "low"].indexOf(b.s.interest) || a.p.name.localeCompare(b.p.name));
    const lv = {}; rows.forEach(r => lv[r.p.level] = (lv[r.p.level] || 0) + 1);
    rows.forEach(r => r.out = outreachStatus(r.s, r.st));
    const urgent = { followup: 0, replied: 1 };   // things waiting on the player come first
    rows.sort((a, b) => (urgent[a.out] ?? 9) - (urgent[b.out] ?? 9));
    const oc = {}; rows.forEach(r => oc[r.out] = (oc[r.out] || 0) + 1);
    const outBar = rows.length ? `<div class="rc-outbar" role="list" aria-label="Outreach status">${Object.keys(OUT).filter(k => oc[k]).map(k => `<span role="listitem" class="rc-out rc-out-${k}"><b>${oc[k]}</b> ${esc(OUT[k])}</span>`).join("")}</div>` : "";
    $("#tab").innerHTML = `
      <div class="rc-spread" style="margin-bottom:12px"><p style="margin:0"><b>${rows.length}</b> saved school${rows.length === 1 ? "" : "s"}${Object.keys(lv).length ? ` · ${Object.entries(lv).map(([k, n]) => `${esc(k)} ${n}`).join(" · ")}` : ""}</p><a class="rc-btn primary" href="colleges.html">Find schools</a></div>
      ${outBar}
      <div class="rc-list">${rows.map(({ s, p, st, out }) => `
        <article class="rc-panel" data-saved="${esc(s.id)}">
          <div class="rc-spread"><div><h3 style="margin:0 0 4px;font-family:var(--body);font-weight:800;font-size:18px;text-transform:none;letter-spacing:0;line-height:1.3"><a href="colleges.html#school=${encodeURIComponent(p.slug || "")}">${esc(p.name)}</a></h3>
            <div class="rc-meta" style="margin:0"><span class="rc-out rc-out-${out}">${esc(OUT[out])}</span>${p.level ? U.levelBadge(p.level) : ""}<span>${esc([p.city, p.state].filter(Boolean).join(", "))}</span>
            <span>${st.sent} sent · ${st.received} received${st.lastOn ? ` · last ${esc(L.fmtDate(st.lastOn))}` : ""}</span>${st.nextFollowUpOn ? `<span${st.nextFollowUpOn <= L.toISO(today()) ? ' class="rc-badge peach"' : ""}>Next follow-up ${esc(L.fmtDate(st.nextFollowUpOn))}${st.nextFollowUpOn <= L.toISO(today()) ? " · due" : ""}</span>` : (st.sent ? "<span>No follow-up date</span>" : "")}${st.awaitingReply ? '<span class="rc-badge peach">Coach replied</span>' : ""}</div>${evLine(p)}</div>
            <div class="rc-row"><a class="rc-btn sm primary" href="#emails?program=${esc(s.program_id)}&kind=${st.sent ? "update" : "introduction"}">Draft email</a><a class="rc-btn sm" href="#tracker?program=${esc(s.program_id)}">Log message</a></div></div>
          <div class="rc-grid3" style="margin-top:12px">
            <label class="rc-field">Interest<select class="rc-select" data-f="interest">${["high", "medium", "low"].map(x => `<option value="${x}"${x === s.interest ? " selected" : ""}>${x[0].toUpperCase() + x.slice(1).replace(/_/g, " ")}</option>`).join("")}</select></label>
            <label class="rc-field">Stage<select class="rc-select" data-f="stage">${STAGES.map(([k, l]) => `<option value="${k}"${k === s.stage ? " selected" : ""}>${l}</option>`).join("")}</select></label>
            <label class="rc-field">Coach name <small>(from the school's staff page)</small><input class="rc-input" data-f="coach_name" value="${esc(s.coach_name || "")}" maxlength="80"></label>
          </div>
          <div class="rc-grid2" style="margin-top:10px">
            <label class="rc-field">Coach email<input class="rc-input" type="email" data-f="coach_email" value="${esc(s.coach_email || "")}" maxlength="120"></label>
            <label class="rc-field">Notes<input class="rc-input" data-f="notes" value="${esc(s.notes || "")}" maxlength="500"></label>
          </div>
          <div class="rc-row" style="margin-top:10px;justify-content:flex-end"><button class="rc-btn sm danger" data-remove>Remove</button></div>
        </article>`).join("") || `<div class="rc-empty">No saved schools yet. Use the <a class="rc-link" href="colleges.html">College Finder</a> to save programs.</div>`}</div>`;
    $$("[data-saved]").forEach(card => {
      const id = card.dataset.saved;
      $$("[data-f]", card).forEach(inp => inp.onchange = async () => {
        if (inp.type === "email" && inp.value && !inp.checkValidity()) { U.toast("Check the email address"); return; }
        try { const r = await api.table("saved_schools").update(id, { [inp.dataset.f]: inp.value.trim() || null }); Object.assign(S.saved.find(x => x.id === id), r); U.toast("Saved"); } catch (e) { U.toast(e.message); }
      });
      $("[data-remove]", card).onclick = async () => {
        if (!(await U.confirmDialog("Remove this school from your list? Your logged messages stay in the tracker."))) return;
        await api.table("saved_schools").remove(id); S.saved = S.saved.filter(x => x.id !== id); shell();
      };
    });
  }

  // ------------------------------------------------------------ EMAILS
  function renderEmails() {
    const {params}=parseHash();
    window.PSREmailUI.mount($("#tab"),{
      profile:S.profile,programs:S.programs,saved:S.saved,drafts:S.drafts,comms:S.comms,camps:S.camps,savedCamps:S.savedCamps,api,params,
      onSaved:async()=>{S.drafts=await api.table("email_drafts").list();},
      onSent:async programId=>{await loadAll();location.hash="#tracker?program="+programId;}
    });
  }

  // ------------------------------------------------------------ TRACKER
  function renderTracker() {
    const { params } = parseHash();
    const filt = params.get("program") || "";
    const due = L.dueFollowUps(S.comms, today());
    const openFu = L.openFollowUps(S.comms, today());
    const list = S.comms.filter(c => !filt || c.program_id === filt).sort((a, b) => String(b.occurred_on).localeCompare(String(a.occurred_on)) || String(b.created_at).localeCompare(String(a.created_at)));
    const progOpts = [...new Set(S.saved.map(s => s.program_id).concat(S.comms.map(c => c.program_id)).filter(Boolean))].map(id => [id, pname(id)]).sort((a, b) => a[1].localeCompare(b[1]));
    $("#tab").innerHTML = `
      <section class="rc-panel" style="border-color:var(--peach)" id="fuDueList"><div class="rc-spread"><h3 style="margin:0">Follow-ups due</h3>${openFu.length ? `<button class="rc-btn sm" type="button" id="icsFollowups">Add to calendar (.ics)</button>` : ""}</div>
        ${due.length ? `<div class="rc-log">${due.map(c => `
        <div class="rc-log-item"><span class="rc-small">${esc(L.fmtDate(c.follow_up_on))}</span><div><b>${esc(pname(c.program_id))}</b><br><span class="rc-small">${esc(c.subject || L.KINDS[c.kind] || c.kind)}</span></div>
        <div class="rc-row"><a class="rc-btn sm primary" href="#emails?kind=follow_up&program=${esc(c.program_id)}">Draft follow-up</a><button class="rc-btn sm" data-fudone="${esc(c.id)}">Done</button></div></div>`).join("")}</div>` : `<p class="rc-muted">Nothing is due right now. Logged first emails get a follow-up date 10 days later. We never send the email for you.</p>`}
        ${openFu.some(c => !due.some(d => d.id === c.id)) ? `<p class="rc-small" style="margin:8px 0 0">Upcoming: ${openFu.filter(c => !due.some(d => d.id === c.id)).map(c => esc(pname(c.program_id)) + " on " + esc(L.fmtDate(c.follow_up_on))).join(" · ")}</p>` : ""}
        <p class="rc-small">When a date arrives, tap Draft follow-up. Nothing is sent automatically.</p>
      </section>
      <div class="rc-cols rc-cols-side" style="--rc-side:340px">
        <section>
          <div class="rc-spread" style="margin-bottom:10px"><h2 style="margin:0">Message history</h2>
            <label class="rc-field" style="min-width:220px"><span class="rc-hide">Filter</span><select class="rc-select" id="filt"><option value="">All schools</option>${progOpts.map(([id, n]) => `<option value="${esc(id)}"${id === filt ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label></div>
          <div class="rc-log">${list.map(c => `
            <div class="rc-log-item" data-comm="${esc(c.id)}">
              <div><span class="rc-dir ${c.direction}">${c.direction === "sent" ? "You sent" : "Received"}</span><br><span class="rc-small">${esc(L.fmtDate(c.occurred_on))}</span></div>
              <div><b>${esc(pname(c.program_id) || "No school")}</b>${c.coach_name ? ` · ${esc(c.coach_name)}` : ""}<br>
                <span>${esc(c.subject || c.summary || L.KINDS[c.kind] || c.kind)}</span><span class="rc-small"> · ${esc(c.channel.replace("_", " "))}</span>
                ${c.notes ? `<p class="rc-small" style="margin:4px 0 0">${esc(c.notes)}</p>` : ""}
                ${c.follow_up_on ? `<p class="rc-small" style="margin:4px 0 0">Follow up ${esc(L.fmtDate(c.follow_up_on))}${c.follow_up_done ? " (done)" : ""}</p>` : ""}</div>
              <div class="rc-row"><button class="rc-btn sm" data-edit>Edit</button><button class="rc-btn sm danger" data-del>Delete</button></div>
            </div>`).join("") || `<div class="rc-empty">Nothing logged yet. Log messages you send and replies you get, and the plan will tell you when to follow up.</div>`}</div>
        </section>
        <aside><form class="rc-panel" id="logForm"><h3>Log a message</h3>${commFields({ program_id: filt, direction: "received", channel: "email", kind: "reply", occurred_on: today() }, progOpts)}<button class="rc-btn primary" style="margin-top:12px;width:100%">Save to tracker</button></form></aside>
      </div>`;
    $("#filt").onchange = e => { location.hash = "#tracker" + (e.target.value ? "?program=" + e.target.value : ""); };
    $("#logForm").onsubmit = async e => { e.preventDefault(); const row = readComm(e.target); if (!row) return; try { S.comms.push(await api.table("communications").insert(row)); U.toast("Logged"); shell(); } catch (err) { U.toast(err.message); } };
    const icsFu = $("#icsFollowups");
    if (icsFu) icsFu.onclick = () => U.download("follow-ups.ics", L.buildFollowUpICS(openFu.map(c => ({ id: c.id, program_id: c.program_id, follow_up_on: c.follow_up_on, subject: c.subject, school: pname(c.program_id) }))), "text/calendar");
    $$("[data-fudone]").forEach(b => b.onclick = async () => { const c = S.comms.find(x => x.id === b.dataset.fudone); Object.assign(c, await api.table("communications").update(c.id, { follow_up_done: true })); shell(); });
    $$("[data-comm]").forEach(item => {
      const c = S.comms.find(x => x.id === item.dataset.comm);
      $("[data-del]", item).onclick = async () => { if (!(await U.confirmDialog("Delete this entry?"))) return; await api.table("communications").remove(c.id); S.comms = S.comms.filter(x => x.id !== c.id); shell(); };
      $("[data-edit]", item).onclick = () => U.openDialog(`<form method="dialog" id="ec"><h2>Edit entry</h2>${commFields(c, progOpts)}<label class="rc-check" style="margin-top:8px"><input type="checkbox" name="fudone"${c.follow_up_done ? " checked" : ""}>Follow-up done</label><div class="rc-dlg-actions"><button class="rc-btn" value="cancel" formnovalidate>Cancel</button><button class="rc-btn primary" value="ok">Save</button></div></form>`, d => {
        $("#ec", d).onsubmit = async e => { if (e.submitter && e.submitter.value === "cancel") return; e.preventDefault(); const row = readComm(e.target); if (!row) return; row.follow_up_done = e.target.elements.namedItem("fudone").checked; Object.assign(c, await api.table("communications").update(c.id, row)); d.close(); shell(); };
      });
    });
  }
  function commFields(c, progOpts) {
    const opt = (v, l, cur) => `<option value="${v}"${v === cur ? " selected" : ""}>${l}</option>`;
    return `<label class="rc-field">School<select class="rc-select" name="program" required><option value="">Choose</option>${progOpts.map(([id, n]) => opt(esc(id), esc(n), c.program_id)).join("")}</select></label>
      <div class="rc-grid2" style="margin-top:8px"><label class="rc-field">Direction<select class="rc-select" name="direction">${opt("received", "Coach to me", c.direction)}${opt("sent", "Me to coach", c.direction)}</select></label>
      <label class="rc-field">How<select class="rc-select" name="channel">${[["email", "Email"], ["phone", "Phone call"], ["text", "Text"], ["dm", "Social DM"], ["in_person", "In person"], ["other", "Other"]].map(([v, l]) => opt(v, l, c.channel)).join("")}</select></label></div>
      <div class="rc-grid2" style="margin-top:8px"><label class="rc-field">Type<select class="rc-select" name="kind">${[["reply", "Reply"], ["introduction", "Introduction"], ["update", "Update"], ["event_invite", "Event invitation"], ["follow_up", "Follow-up"], ["call", "Call"], ["visit", "Visit"], ["other", "Other"]].map(([v, l]) => opt(v, l, c.kind)).join("")}</select></label>
      <label class="rc-field">Date<input class="rc-input" type="date" name="on" value="${esc(c.occurred_on || today())}" max="${today()}" required></label></div>
      <label class="rc-field" style="margin-top:8px">Coach name<input class="rc-input" name="coach" value="${esc(c.coach_name || "")}" maxlength="80"></label>
      <label class="rc-field" style="margin-top:8px">Subject or summary<input class="rc-input" name="subject" value="${esc(c.subject || c.summary || "")}" maxlength="200"></label>
      <label class="rc-field" style="margin-top:8px">Notes<textarea class="rc-textarea" style="min-height:70px" name="notes">${esc(c.notes || "")}</textarea></label>
      <label class="rc-field" style="margin-top:8px">Next follow-up <small>(defaults to 10 days after a first email; nothing is sent automatically)</small><input class="rc-input" type="date" name="fu" value="${esc(c.follow_up_on || (c.id ? "" : L.defaultFollowUpOn(c.occurred_on || L.toISO(today()))))}"></label>`;
  }
  function readComm(f) {
    if (!f.elements.namedItem("program").value) { U.toast("Choose a school"); return null; }
    if (!f.reportValidity()) return null;
    if (!f.elements.namedItem("on").value) { U.toast("Add the date"); return null; }
    if (f.elements.namedItem("fu").value && f.elements.namedItem("fu").value < f.elements.namedItem("on").value) { U.toast("Follow-up date cannot be before the message date"); return null; }
    return { program_id: f.elements.namedItem("program").value, direction: f.elements.namedItem("direction").value, channel: f.elements.namedItem("channel").value, kind: f.elements.namedItem("kind").value, occurred_on: f.elements.namedItem("on").value, coach_name: f.elements.namedItem("coach").value.trim() || null, subject: f.elements.namedItem("subject").value.trim() || null, notes: f.elements.namedItem("notes").value.trim() || null, follow_up_on: f.elements.namedItem("fu").value || null };
  }

  // ------------------------------------------------------------ CAMPS (saved)
  function renderCamps() {
    const t = today();
    const rows = S.savedCamps.map(sc => ({ sc, c: S.camps.find(c => c.id === sc.camp_id) })).filter(r => r.c);
    const upcoming = rows.filter(r => L.isUpcomingCamp(r.c, t)).sort((a, b) => a.c.start_date.localeCompare(b.c.start_date));
    const past = rows.filter(r => L.campIsPast(r.c, t)).sort((a, b) => b.c.start_date.localeCompare(a.c.start_date));
    const gone = S.savedCamps.length - rows.length;
    const bits = [`<b>${upcoming.length}</b> upcoming camp${upcoming.length === 1 ? "" : "s"}`];
    if (past.length) bits.push(`${past.length} past`);
    if (gone) bits.push(`${gone} removed`);
    $("#tab").innerHTML = `
      <div class="rc-spread" style="margin-bottom:12px"><p style="margin:0">${bits.join(" · ")}</p>
        <div class="rc-row">${upcoming.length ? `<button class="rc-btn" id="icsAll">Add upcoming to calendar (.ics)</button>` : ""}<a class="rc-btn primary" href="camps.html">Find camps</a></div></div>
      <div class="rc-list">${upcoming.map(({ sc, c }) => campCard(sc, c)).join("") || `<div class="rc-empty">No upcoming camps saved. Use the <a class="rc-link" href="camps.html">Camp Finder</a>.</div>`}</div>
      ${past.length ? `<details class="mr-past-camps"><summary>Past camps (${past.length})</summary><div class="rc-list">${past.map(({ sc, c }) => campCard(sc, c)).join("")}</div></details>` : ""}`;
    if ($("#icsAll")) $("#icsAll").onclick = () => U.download("peach-state-camps.ics", L.buildICS(upcoming.map(r => r.c)), "text/calendar");
    $$("[data-sc]").forEach(card => {
      const sc = S.savedCamps.find(x => x.id === card.dataset.sc), c = S.camps.find(x => x.id === sc.camp_id);
      const recalc = () => { const t = readTravel(card); $("[data-total]", card).textContent = (() => { const e = L.travelEstimate(t, c); return L.money(e.total) + (e.complete ? " estimated total" : " partial estimate") + (e.errors.length ? " — " + e.errors.join(" ") : ""); })(); return t; };
      $$("[data-t]", card).forEach(i => i.oninput = recalc);
      $("[data-savetravel]", card).onclick = async () => { try { Object.assign(sc, await api.table("saved_camps").update(sc.id, { travel: recalc() })); U.toast("Estimate saved"); } catch (e) { U.toast(e.message); } };
      $("[data-status]", card).onchange = async e => { Object.assign(sc, await api.table("saved_camps").update(sc.id, { status: e.target.value })); U.toast("Saved"); };
      $("[data-ics]", card).onclick = () => U.download(L.slugify(c.title) + ".ics", L.buildICS([c]), "text/calendar");
      $("[data-unsave]", card).onclick = async () => { if (!(await U.confirmDialog("Remove this camp from your list?"))) return; await api.table("saved_camps").remove(sc.id); S.savedCamps = S.savedCamps.filter(x => x.id !== sc.id); shell(); };
    });
  }
  function campCard(sc, c) {
    const t = Object.assign({}, L.TRAVEL_DEFAULTS, sc.travel || {});
    const est = L.travelEstimate(t, c);
    const fld = (k, l, step) => `<label class="rc-field">${l}<input class="rc-input" type="number" min="0" step="${step || 1}" data-t="${k}" value="${esc(t[k])}"></label>`;
    return `<article class="rc-panel" data-sc="${esc(sc.id)}">
      <div class="rc-camp"><div class="rc-date"><b>${esc(String(L.parseISO(c.start_date).getDate()))}</b><span>${esc(L.fmtDate(c.start_date, { month: "short" }))}</span></div>
        <div><h3 style="margin:0;font-family:var(--body);font-weight:800;font-size:18px;text-transform:none;letter-spacing:0;line-height:1.3">${esc(c.title)}</h3>
          <div class="rc-meta">${c.level ? U.levelBadge(c.level) : ""}<span>${esc(c.program_name || c.host_name || "")}</span><span>${esc([c.city, c.state].filter(Boolean).join(", "))}</span><span>${c.price_cents != null ? esc(L.money(c.price_cents / 100)) : "Price not listed"}</span></div></div>
        <div class="rc-actions"><select class="rc-select" data-status aria-label="Status" style="min-height:34px;width:auto">${["interested", "registered", "attended", "skipped"].map(s => `<option value="${s}"${s === sc.status ? " selected" : ""}>${s[0].toUpperCase() + s.slice(1).replace(/_/g, " ")}</option>`).join("")}</select></div></div>
      <details style="margin-top:12px"><summary><b>Travel estimate:</b> <span data-total>${esc(L.money(est.total))}${est.complete ? " estimated total" : " partial estimate (camp fee unknown or input missing)"}</span></summary>
        <p class="rc-small">Your own assumptions. Nothing here is looked up. Includes the listed camp price when there is one.</p>
        <div class="rc-est">${fld("miles_one_way", "Miles one way")}${fld("mpg", "Car MPG")}${fld("gas_price", "Gas $/gal", 0.01)}${fld("nights", "Hotel nights")}${fld("hotel_rate", "Hotel $/night")}${fld("rooms", "Rooms")}${fld("days", "Days")}${fld("people", "People eating")}${fld("meal_cost", "$ per meal")}${fld("meals_per_day", "Meals per day")}${fld("other", "Other $")}</div>
        <button class="rc-btn sm" data-savetravel style="margin-top:10px">Save estimate</button></details>
      <div class="rc-row" style="margin-top:12px">
        ${U.safeUrl(c.registration_url) ? `<a class="rc-btn sm primary" href="${esc(c.registration_url)}" target="_blank" rel="noopener">Register (event page)</a>` : ""}
        <button class="rc-btn sm" data-ics>Add to calendar</button>
        ${c.program_id ? `<a class="rc-btn sm" href="#emails?kind=event_invite&program=${esc(c.program_id)}&camp=${esc(c.id)}">Invite a coach</a>` : ""}
        <button class="rc-btn sm danger" data-unsave>Remove</button>
      </div>
    </article>`;
  }
  function readTravel(card) { const t = {}; $$("[data-t]", card).forEach(i => t[i.dataset.t] = Number(i.value) || 0); t.include_registration = true; return t; }

  // ------------------------------------------------------------ PROFILE
  function renderProfile() {
    const p = S.profile, m = p.metrics || {};
    const inp = (n, l, v, type, extra) => `<label class="rc-field">${l}<input class="rc-input" name="${n}" type="${type || "text"}" value="${esc(v == null ? "" : v)}" ${extra || ""}></label>`;
    $("#tab").innerHTML = `
      <form class="rc-panel" id="prof" novalidate>
        <h2>Recruiting profile</h2>
        <p class="rc-muted">Private to you. Used to fill your email drafts and your plan. Nothing here is posted publicly.</p>
        <fieldset class="rc-fs"><legend>Player</legend><div class="rc-grid3">
          ${inp("first_name", "First name", p.first_name, "text", 'autocomplete="given-name" maxlength="60"')}${inp("last_name", "Last name", p.last_name, "text", 'autocomplete="family-name" maxlength="60"')}
          ${inp("grad_year", "Grad year", p.grad_year, "number", 'min="2024" max="2040"')}
          ${inp("primary_position", "Primary position", p.primary_position, "text", 'maxlength="20" placeholder="e.g. SS"')}${inp("secondary_position", "Second position", p.secondary_position, "text", 'maxlength="20"')}
          <div class="rc-grid2">${inp("bats", "Bats", p.bats, "text", 'maxlength="1" pattern="[RrLlSs]" placeholder="R/L/S"')}${inp("throws", "Throws", p.throws, "text", 'maxlength="1" pattern="[RrLl]" placeholder="R/L"')}</div>
          ${inp("height_in", "Height (inches)", p.height_in, "number", 'min="48" max="90"')}${inp("weight_lb", "Weight (lb)", p.weight_lb, "number", 'min="80" max="350"')}
        </div></fieldset>
        <fieldset class="rc-fs"><legend>School and team</legend><div class="rc-grid3">
          ${inp("high_school", "High school", p.high_school, "text", 'maxlength="100"')}${inp("hs_city", "City", p.hs_city, "text", 'maxlength="60"')}
          <label class="rc-field">State<select class="rc-select" name="hs_state">${U.stateOptions(p.hs_state)}</select></label>
          ${inp("club_team", "Club / travel team", p.club_team, "text", 'maxlength="100"')}${inp("club_coach", "Club coach", p.club_coach, "text", 'maxlength="80"')}
        </div></fieldset>
        <fieldset class="rc-fs"><legend>Academics</legend><div class="rc-grid3">
          ${inp("gpa", "GPA", p.gpa, "number", 'step="0.01" min="0" max="5"')}${inp("sat", "SAT", p.sat, "number", 'min="400" max="1600"')}${inp("act", "ACT", p.act, "number", 'min="1" max="36"')}
          ${inp("intended_major", "Planned major", p.intended_major, "text", 'maxlength="80"')}
        </div></fieldset>
        <fieldset class="rc-fs"><legend>Metrics <small class="rc-small">(only what you've actually measured)</small></legend><div class="rc-grid3">
          ${[["fb_velo", "Max fastball (mph)"], ["exit_velo", "Max exit velo (mph)"], ["sixty", "60-yard (sec)"], ["if_velo", "Infield velo (mph)"], ["of_velo", "Outfield velo (mph)"], ["c_velo", "Catcher velo (mph)"], ["pop", "Pop time (sec)"]].map(([k, l]) => `<label class="rc-field">${l}<input class="rc-input" type="number" step="0.01" min="0" data-m="${k}" value="${esc(m[k] == null ? "" : m[k])}"></label>`).join("")}
        </div><button class="rc-btn sm" type="button" id="fmlImport" style="margin-top:10px">Use my latest Find My Level metrics</button></fieldset>
        <fieldset class="rc-fs"><legend>Contact and links</legend><div class="rc-grid2">
          ${inp("contact_email", "Email for coaches", p.contact_email, "email", 'maxlength="120" autocomplete="email"')}${inp("phone", "Phone", p.phone, "tel", 'maxlength="30" autocomplete="tel"')}
          ${inp("video_url", "Highlight video link", p.video_url, "url", 'maxlength="300" placeholder="https://"')}${inp("profile_url", "Online profile link", p.profile_url, "url", 'maxlength="300" placeholder="https://"')}
        </div></fieldset>
        <fieldset class="rc-fs"><legend>Levels you're interested in</legend><div class="rc-row">${L.LEVELS.map(l => `<label class="rc-check"><input type="checkbox" name="lvl" value="${esc(l)}"${(p.levels_of_interest || []).includes(l) ? " checked" : ""}>${esc(l)}</label>`).join("")}</div></fieldset>
        <div class="rc-row"><button class="rc-btn primary">Save profile</button><span class="rc-small" id="profMsg" role="status"></span></div>
      </form>
      <section class="rc-panel rc-danger-zone" aria-labelledby="delHead">
        <h2 id="delHead">Delete my recruiting data</h2>
        <p class="rc-muted">Deletes your recruiting data from this account (profile, saved schools, email drafts, message history, plan, saved camps and Find My Level results) and removes its saved copy from this device. It can't be undone. To also close your sign-in account or remove a featured profile, email <a class="rc-link" href="mailto:peachstaterecruitshq@gmail.com">peachstaterecruitshq@gmail.com</a>. See our <a class="rc-link" href="privacy.html">Privacy Policy</a>.</p>
        <button class="rc-btn danger" type="button" id="delMine">Delete my recruiting data</button>
      </section>`;
    const f = $("#prof");
    // Uses this account's own latest result only (never another person's result left on the device).
    $("#fmlImport").onclick = async () => {
      let s = null; try { s = window.PSRLevelSync ? await window.PSRLevelSync.current() : null; } catch (e) {}
      const src = s && s.handoff && s.handoff.profile;
      if (!src) { U.toast("No Find My Level result on this account yet"); return; }
      Object.entries(src.metrics || {}).forEach(([k, v]) => { const el = $(`[data-m="${k}"]`, f); if (el && v != null) el.value = v; });
      if (src.grad_year && !f.elements.namedItem("grad_year").value) f.elements.namedItem("grad_year").value = src.grad_year;
      if (src.primary_position && !f.elements.namedItem("primary_position").value) f.elements.namedItem("primary_position").value = src.primary_position;
      U.toast("Metrics filled in. Review, then Save profile.");
    };
    // Opened from Find My Level's "Save to My Recruiting": fill the metrics once, then drop the flag from the URL.
    try {
      const qs = new URLSearchParams(location.search);
      if (qs.get("from") === "fml") { qs.delete("from"); history.replaceState(null, "", location.pathname + (qs.toString() ? "?" + qs : "") + location.hash); $("#fmlImport").click(); }
    } catch (e) {}
    $("#delMine").onclick = async () => {
      const ok = await U.confirmDialog("Delete your recruiting data from this account and remove its saved copy from this device? This includes your profile, saved schools, emails, plan, saved camps and Find My Level results. It can't be undone.", { confirmLabel: "Delete everything" });
      if (!ok) return;
      try { await api.deleteMyData(); if (window.PSRLevelSync) window.PSRLevelSync.clearDevice(false); U.toast("Your recruiting data was deleted from your account and this device"); await api.signOut(); start(); }
      catch (err) { U.toast("Couldn't delete: " + err.message); }
    };
    f.onsubmit = async e => {
      e.preventDefault();
      const bad = $$("input", f).find(i => !i.checkValidity());
      if (bad) { bad.focus(); $("#profMsg").textContent = `Check "${bad.closest("label").childNodes[0].textContent.trim()}".`; return; }
      const num = v => v === "" ? null : Number(v);
      const row = {};
      ["first_name", "last_name", "primary_position", "secondary_position", "high_school", "hs_city", "club_team", "club_coach", "intended_major", "contact_email", "phone", "video_url", "profile_url"].forEach(k => row[k] = f.elements.namedItem(k).value.trim() || null);
      row.bats = (f.elements.namedItem("bats").value.trim().toUpperCase() || null); row.throws = (f.elements.namedItem("throws").value.trim().toUpperCase() || null);
      row.hs_state = f.elements.namedItem("hs_state").value || null;
      ["grad_year", "height_in", "weight_lb", "gpa", "sat", "act"].forEach(k => row[k] = num(f.elements.namedItem(k).value));
      row.metrics = {}; $$("[data-m]", f).forEach(i => { if (i.value !== "") row.metrics[i.dataset.m] = Number(i.value); });
      row.levels_of_interest = $$("input[name=lvl]:checked", f).map(x => x.value);
      if (row.video_url && !U.safeUrl(row.video_url)) { $("#profMsg").textContent = "Video link must start with https://"; return; }
      if (row.profile_url && !U.safeUrl(row.profile_url)) { $("#profMsg").textContent = "Profile link must be a valid http(s) URL"; return; }
      try { S.profile = await api.saveProfile(row); $("#profMsg").textContent = "Saved."; U.toast("Profile saved"); } catch (err) { $("#profMsg").textContent = err.message; }
    };
  }

  // ------------------------------------------------------------ start
  let loadGeneration = 0;
  // Signed-out preview: a clearly labeled example of the signed-in home. Sample data only, no real players.
  function previewDash() {
    return `<section class="mr-preview" aria-labelledby="mrPrevT">
      <div class="mr-preview-head"><span class="mr-ex-tag">Example</span><h2 id="mrPrevT">What your free account looks like</h2><p class="rc-muted">Sample schools and a sample player, so you can see it before you sign up.</p><a class="rc-btn sm primary mr-jump" href="#gate" onclick="var g=document.getElementById('gate');if(g){g.scrollIntoView({behavior:'smooth'});return false}">Create my free account</a></div>
      <div class="rp-panel rp-panel-ex" aria-hidden="true">
        <p class="rp-k">Pick up where you left off</p>
        <h2>Welcome back, Sam</h2>
        <div class="rp-grid">
          <article class="rp-card"><h3>Your level</h3><p class="rp-main"><b>High D2</b><span class="rp-score">72/100</span></p><span class="rc-btn sm">See my results</span></article>
          <article class="rp-card"><h3>Saved schools</h3><ul class="rp-list"><li><b>Coastal State University</b><small>NCAA D2 · Contacted</small></li><li class="mr-x"><b>Lakeview College</b><small>NAIA · Researching</small></li></ul><span class="rc-btn sm primary">Email a coach about Coastal State University</span></article>
          <article class="rp-card"><h3>A camp for you</h3><p class="rp-main"><b>Winter Prospect Camp</b></p><p class="rp-meta">Sat, Dec 12 · Savannah, GA · NCAA D2</p><span class="rc-btn sm">View this camp</span></article>
          <article class="rp-card"><h3>Next on your roadmap</h3><p class="rp-k rp-grade">11th grade</p><p class="rp-main"><b>Email coaches</b></p><p class="rp-meta">Write to each coach personally: who you are, your metrics, a link to your film, and why that school.</p><span class="rc-btn sm primary">Write my email</span></article>
        </div>
      </div>
      <div class="mr-home mr-home-ex" aria-hidden="true">
        <div class="mr-next"><p class="mr-k">This week</p><h2>Contact 3 programs, follow up with 1 coach and update your video.</h2><p>Built from your saved schools, your emails and your Find My Level result. You can check items off, and it refreshes every Monday.</p><span class="rc-btn primary">Follow up with Coastal State University</span></div>
        <div class="mr-grid">
          <div class="mr-box"><h3>Your progress</h3><ul class="mr-stats"><li><b>High D2</b><span>Find My Level</span></li><li><b>3</b><span>saved schools</span></li><li><b>1</b><span>email sent</span></li><li><b>1</b><span>upcoming camps</span></li></ul></div>
          <div class="mr-box"><h3>Saved colleges</h3><ul class="mr-list"><li><b>Coastal State University</b><small>NCAA D2 · Contacted</small></li><li><b>Lakeview College</b><small>NAIA · Researching</small></li><li class="mr-x"><b>Northern Tech</b><small>NCAA D3 · Researching</small></li></ul></div>
          <div class="mr-box"><h3>Upcoming camps</h3><ul class="mr-list"><li><b>Winter Prospect Camp</b><small>Sat, Dec 12</small></li></ul></div>
        </div>
        <div class="mr-box mr-attn"><h3>Needs attention</h3><ul class="mr-list"><li><b>Follow-up due: Coastal State</b><small>set for Nov 26</small></li><li><b>Camp coming up: Winter Prospect Camp</b><small>Sat, Dec 12</small></li></ul></div>
      </div></section>`;
  }
  async function start() {
    const generation = ++loadGeneration;
    U.navInit();
    S.profile = null;
    $("#app").innerHTML = '<div class="rc-empty" role="status">Loading your workspace…</div>';
    let user;
    try { user = await api.getUser(); } catch (e) { $("#app").innerHTML = `<div class="rc-empty">Sign-in could not be checked: ${esc(e.message)}</div>`; return; }
    if (generation !== loadGeneration) return;
    S.user = user;
    if (window.PSR && window.PSR.renderAccountNav) window.PSR.renderAccountNav();
    if (!S.user) {
      const signinMode = /^#signin/.test(location.hash);
      const fromAccount = /[?&]from=account\b/.test(location.search);
      const source = fromAccount ? "account" : (/[?&]next=fml\b/.test(location.search) ? "my-recruiting.fml" : "my-recruiting");
      $("#app").innerHTML = U.demoBanner(api) + `<div id="gate"></div>${previewDash()}`;
      U.renderGate($("#gate"), api, { mode: signinMode ? "signin" : "create", title: signinMode ? "Sign in" : "Create a free account", text: "Free. Save schools, write coach emails, track replies and get your next steps. Your information is private to your account.", source, skipStart: fromAccount, onSignedIn: start });
      return;
    }
    if (/[?&]next=fml\b/.test(location.search)) { location.replace("find-my-level.html?unlocked=1"); return; }
    try { await loadAll(generation); } catch (e) { $("#app").innerHTML = `<div class="rc-empty">Couldn't load your workspace: ${esc(e.message)}</div>`; return; }
    if (generation === loadGeneration) shell();
  }
  window.addEventListener("hashchange", () => { if (S.user && S.profile) shell(); });
  api.onAuth(start);
  start();
})();
