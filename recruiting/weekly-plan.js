/* "This week" plan for My Recruiting (top of my-recruiting.html).
   Built only from rows the signed-in account already owns (profile, saved schools, logged emails and replies,
   Find My Level result) plus the public program directory (College Scorecard facts). Rule-based: nothing here
   views your video, predicts interest from a school, or guesses about you.
   Week key = the Monday of the current week in Eastern time. Checked items are saved per week in
   public.weekly_plan_progress (one row per checked item: week, item key, time; no player details). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(typeof require === "function" ? require("./logic.js") : null);
  else root.PSRWeeklyPlan = factory(root.PSRLogic);
})(typeof self !== "undefined" ? self : this, function (L) {
  "use strict";

  const MAX_CONTACT = 5, MAX_FOLLOW = 3, FOLLOW_AFTER_DAYS = 10;
  const SCORECARD_URL = "https://collegescorecard.ed.gov/";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isoOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const parse = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; };
  const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return isoOf(d); };
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const short = (iso, withYear) => { const d = parse(iso); return d ? d.toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" }) : ""; };

  // Monday of the week that contains `today` (an ET calendar date, YYYY-MM-DD).
  function weekStart(today) {
    const d = parse(today); if (!d) return null;
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return isoOf(d);
  }

  // ------------------------------------------------------------ Find My Level basis
  function etDay(t) {
    try {
      const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
      return /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : "";
    } catch (_) { return ""; }
  }
  // The saved result is either the full summary (level_results) or the small copy kept on the profile.
  function levelInfo(summary, profile) {
    const s = summary || (profile && profile.find_my_level) || null;
    if (!s) return null;
    const lv = s.level || (s.label ? { label: s.label, score: s.score } : null);
    const conf = s.confidence && s.confidence.label ? String(s.confidence.label).toLowerCase() : "";
    return { t: s.t || "", day: s.t ? etDay(s.t) : "", label: lv ? lv.label : "", score: lv && lv.score != null && lv.score !== "" ? lv.score : null, confidence: conf, bands: Array.isArray(s.bands) ? s.bands.filter(b => L.BANDS.includes(b)) : [], enough: !!(lv && lv.label) };
  }
  function basisText(lvl, today) {
    if (!lvl) return "";
    const sameYear = lvl.day && today && lvl.day.slice(0, 4) === String(today).slice(0, 4);
    const when = lvl.day ? " from " + short(lvl.day, !sameYear) : "";
    if (!lvl.enough) return `Based on your Find My Level result${when}, which didn't have enough metrics for a level estimate.`;
    const fit = lvl.score != null ? `Benchmark fit ${lvl.score}/100 for ${lvl.label}` : `closest level ${lvl.label}`;
    const conf = lvl.confidence ? `, confidence ${lvl.confidence}` : ", confidence not saved with that result (run Find My Level again to see it)";
    return `Based on your Find My Level result${when}: ${fit}${conf}.`;
  }

  // ------------------------------------------------------------ schools
  function emailedMap(comms, drafts) {
    const m = new Map();   // program id -> latest sent date
    (comms || []).forEach(c => { if (c && c.direction === "sent" && c.program_id) { const o = String(c.occurred_on || "").slice(0, 10); if (!m.has(c.program_id) || o > m.get(c.program_id)) m.set(c.program_id, o); } });
    (drafts || []).forEach(d => { if (d && d.status === "sent" && d.program_id) { const o = String(d.updated_at || d.created_at || "").slice(0, 10); if (!m.has(d.program_id) || o > m.get(d.program_id)) m.set(d.program_id, o); } });
    return m;
  }
  function fitPhrase(p, lvl) {
    if (!lvl || !lvl.bands.length) return "";
    const b = L.bandOf(p); if (!b) return "";
    if (lvl.bands.includes(b)) return "In your Find My Level range";
    const i = L.BANDS.indexOf(b), idx = lvl.bands.map(x => L.BANDS.indexOf(x));
    return i < Math.min.apply(null, idx) ? "A reach above your range" : i > Math.max.apply(null, idx) ? "Below your range" : "";
  }
  // One plain line from the program's own data. Missing values are skipped, never guessed.
  function whyLine(p, lvl, homeState, saved) {
    const parts = [];
    if (p.level) parts.push(p.level);
    const where = [p.city, p.state].filter(Boolean).join(", ");
    if (where) parts.push(where + (homeState && p.state === homeState ? " (your state)" : ""));
    const fit = fitPhrase(p, lvl);
    if (fit) parts.push(fit); else if (saved) parts.push("On your saved list");
    if (p.grad_rate != null) parts.push(Math.round(p.grad_rate * 100) + "% graduate in 6 years");
    else if (p.admission_rate != null) parts.push(Math.round(p.admission_rate * 100) + "% admit rate");
    if (p.avg_net_price != null) parts.push(L.money(Math.round(p.avg_net_price / 100) * 100) + " avg net price a year");
    return parts.join(" · ");
  }

  // ------------------------------------------------------------ video tip (rules, not analysis)
  function posGroup(pos) {
    const p = String(pos || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!p) return "";
    if (/^(P|RHP|LHP|SP|RP|PITCHER)$/.test(p)) return "P";
    if (/^(C|CATCHER)$/.test(p)) return "C";
    if (["SS", "2B", "3B", "1B", "IF", "MIF", "INF", "INFIELD", "INFIELDER", "SHORTSTOP"].includes(p)) return "IF";
    if (["OF", "LF", "CF", "RF", "OUTFIELD", "OUTFIELDER"].includes(p)) return "OF";
    return "";
  }
  const has = v => v != null && v !== "" && !Number.isNaN(Number(v));
  function videoTip(profile) {
    const p = profile || {}, m = p.metrics || {}, g = posGroup(p.primary_position), hasVideo = !!(String(p.video_url || "").trim() || (p.prep && p.prep.video));
    const T = (key, title, body, why, extra) => Object.assign({ key, title, body, why, href: "recruiting-roadmap.html#video", label: "Open the film checklist" }, extra || {});
    if (!hasVideo) return T("no_video", "Add a highlight video link", "Coaches usually watch film first. Paste your video link in Profile, then open it while signed out to make sure it plays.", "Your profile has no video link yet.", { href: "#profile", label: "Add my video link" });
    if (g === "P" && !has(m.fb_velo)) return T("missing_fb_velo", "Add a pitching clip that shows your fastball", "Show a full delivery from behind the plate or from the side. Add your max fastball only if you have measured it, with when and how.", "Your profile has no max fastball metric yet.");
    if (g === "C" && !has(m.pop)) return T("missing_pop", "Add a catcher clip with a pop time", "Show a throw to second from the side, with the timing method noted (stopwatch or radar) so coaches can judge it.", "Your profile has no pop time metric yet.");
    if (g === "IF" && !has(m.if_velo)) return T("missing_if_velo", "Add an infield throwing clip", "Show a throw across the diamond from your main infield spot. Add the velocity only if you have measured it.", "Your profile has no infield velocity metric yet.");
    if (g === "OF" && !has(m.of_velo)) return T("missing_of_velo", "Add an outfield throwing clip", "Show a throw from your outfield spot to a base on a line. Add the velocity only if you have measured it.", "Your profile has no outfield velocity metric yet.");
    if (g !== "P" && !has(m.exit_velo)) return T("missing_exit_velo", "Add a swing clip that shows your bat speed", "Show a few swings from the side or from behind. If you have measured your max exit velo, add it with the date and the device used.", "Your profile has no max exit velo metric yet.");
    if (g !== "P" && !has(m.sixty)) return T("missing_sixty", "Add a 60-yard run clip", "Film it from the side with a clear start and finish line, and note the timing method.", "Your profile has no 60-yard metric yet.");
    if (!String(p.primary_position || "").trim() || !p.grad_year) return T("label_clip", "Label your video with your position and grad year", "Put your name, position, grad year and the date in the first line of the title or description, so coaches know who they are watching.", "Your profile is missing your position or grad year.", { href: "#profile", label: "Finish my profile" });
    return T("refresh_clips", "Refresh the first 30 seconds of your video", "Put your best and most recent clips first, and label your position, grad year and the date. Re-check that the link opens while signed out.", "Your profile has a video link and the key metrics, so this is a general checklist item.");
  }

  // ------------------------------------------------------------ build
  function build(input) {
    input = input || {};
    const today = input.today, ws = weekStart(today), profile = input.profile || {}, programs = input.programs || [];
    const byId = new Map(programs.map(p => [p.id, p]));
    const homeState = profile.hs_state || input.homeState || "";
    const lvl = levelInfo(input.level, profile);
    const savedRows = input.saved || [], savedIds = new Set(savedRows.map(s => s.program_id));
    const comms = input.comms || [], drafts = input.drafts || [];
    const emailed = emailedMap(comms, drafts);
    const doneKeys = new Set((input.progress || []).filter(r => r.week_start === ws).map(r => r.item_key));
    const mk = (section, p, extra) => Object.assign({ section, programId: p.id, name: p.name }, extra);

    // 1. Contact: saved schools not yet emailed; if there are none, programs from the Find My Level range.
    let source = "none";
    const savedFresh = savedRows.map(s => byId.get(s.program_id)).filter(p => p && p.name && !emailed.has(p.id));
    let fresh = [];
    let matches = [];
    if (input.pick && lvl && lvl.bands.length) { try { matches = (input.pick(programs, lvl.bands, homeState, 25) || {}).list || []; } catch (_) { matches = []; } }
    // Saved schools first; while the list is short, fill the rest from the Find My Level range so there's always something to save.
    if (savedFresh.length) { fresh = savedFresh.concat(savedRows.length < MAX_CONTACT ? matches.filter(p => !savedIds.has(p.id) && !emailed.has(p.id)) : []); source = "saved"; }
    else if (matches.length) { fresh = matches.filter(p => !emailed.has(p.id)); source = fresh.length ? "matches" : "none"; }
    // Keep this week's progress on screen: schools already emailed this week (that we suggested) and anything checked off.
    const carry = [], seen = new Set();
    const addCarry = p => { if (p && p.name && !seen.has(p.id)) { seen.add(p.id); carry.push(p); } };
    doneKeys.forEach(k => { if (k.indexOf("contact:") === 0) addCarry(byId.get(k.slice(8))); });
    emailed.forEach((d, id) => { if (d >= ws && (savedIds.has(id) || matches.some(m => m.id === id))) addCarry(byId.get(id)); });
    const contactProgs = carry.slice(0, MAX_CONTACT).concat(fresh.filter(p => !seen.has(p.id))).slice(0, MAX_CONTACT);
    const contact = contactProgs.map(p => {
      const sentThisWeek = emailed.has(p.id) && emailed.get(p.id) >= ws;
      const key = "contact:" + p.id;
      return mk("contact", p, { key, why: whyLine(p, lvl, homeState, savedIds.has(p.id)), href: "#emails?kind=introduction&program=" + encodeURIComponent(p.id), label: "Email coach", done: sentThisWeek || doneKeys.has(key), auto: sentThisWeek ? "Emailed " + short(emailed.get(p.id)) : "", canLog: !sentThisWeek, saved: savedIds.has(p.id) });
    });

    // 2. Follow up: latest logged message to a school is one you sent 10+ days ago, and no reply is logged after it.
    const latest = new Map();
    comms.filter(c => c.program_id).forEach(c => {
      const cur = latest.get(c.program_id);
      if (!cur || String(c.occurred_on) > String(cur.occurred_on) || (c.occurred_on === cur.occurred_on && String(c.created_at || "") > String(cur.created_at || ""))) latest.set(c.program_id, c);
    });
    const due = [...latest.values()].filter(c => c.direction === "sent" && String(c.occurred_on).slice(0, 10) <= addDays(today, -FOLLOW_AFTER_DAYS)).sort((a, b) => String(a.occurred_on).localeCompare(String(b.occurred_on)));
    const dueIds = new Set(due.map(c => c.program_id));
    // Sent drafts that were never logged in the tracker count as a sent email too.
    drafts.filter(d => d.status === "sent" && d.program_id && !dueIds.has(d.program_id) && !latest.has(d.program_id) && String(d.updated_at || d.created_at || "").slice(0, 10) <= addDays(today, -FOLLOW_AFTER_DAYS))
      .forEach(d => { due.push({ program_id: d.program_id, direction: "sent", occurred_on: String(d.updated_at || d.created_at).slice(0, 10), coach_name: "" }); dueIds.add(d.program_id); });
    const fcarry = [];
    doneKeys.forEach(k => { if (k.indexOf("followup:") === 0 && !dueIds.has(k.slice(9)) && byId.get(k.slice(9))) fcarry.push({ program_id: k.slice(9), done: true }); });
    comms.forEach(c => { if (c.direction === "sent" && c.kind === "follow_up" && c.program_id && String(c.occurred_on) >= ws && !dueIds.has(c.program_id) && !fcarry.some(x => x.program_id === c.program_id) && byId.get(c.program_id)) fcarry.push({ program_id: c.program_id, auto: "Follow-up logged " + short(String(c.occurred_on).slice(0, 10)) }); });
    const fRows = fcarry.map(x => ({ c: null, x })).concat(due.map(c => ({ c, x: null }))).slice(0, MAX_FOLLOW);
    const follow = fRows.map(({ c, x }) => {
      const pid = c ? c.program_id : x.program_id, p = byId.get(pid) || { id: pid, name: "this school" };
      const key = "followup:" + pid, auto = x && x.auto ? x.auto : "";
      const ago = c ? daysBetween(String(c.occurred_on).slice(0, 10), today) : 0;
      const why = c ? `Last emailed ${short(String(c.occurred_on).slice(0, 10))} (${ago} days ago) with no reply logged.${c.coach_name ? " Coach " + c.coach_name + "." : ""}` : (auto || "Marked done this week.");
      return { section: "follow", programId: pid, name: p.name, key, why, href: "#emails?kind=follow_up&program=" + encodeURIComponent(pid), label: "Draft follow-up", done: !!(x && (x.done || x.auto)) || doneKeys.has(key), auto, canReply: !!c };
    });

    // 3. Video: one rule-based tip.
    const tip = videoTip(profile);
    const video = { section: "video", key: "video:update", tip, done: doneKeys.has("video:update") };

    const items = contact.concat(follow, [video]);
    const yrs = [...new Set(contactProgs.map(p => p.academic_year).filter(Boolean))];
    const dataYear = yrs.length ? yrs.sort().pop() : (programs.map(p => p.academic_year).filter(Boolean).sort().pop() || "");
    const emptyKind = !lvl && !savedRows.length ? "none" : !contact.length ? (savedRows.length ? "emailed_all" : lvl && !lvl.enough ? "no_level" : "no_matches") : "";
    return { weekStart: ws, weekEnd: addDays(ws, 6), basis: basisText(lvl, today), level: lvl, source, contact, follow, video, items, doneCount: items.filter(i => i.done).length, totalCount: items.length, dataYear, emptyKind, savedCount: savedRows.length, roadmap: input.roadmap || null, name: String(profile.first_name || "").trim().split(/\s+/)[0] };
  }

  // ------------------------------------------------------------ html
  function trk(action, detail) { return ` data-track="${esc(action)}" data-track-detail="${esc(detail)}"`; }
  function itemHtml(it, n) {
    const id = "wp" + n;
    return `<li class="wp-item${it.done ? " done" : ""}"><div class="wp-row">
      <input type="checkbox" id="${id}" data-wp-key="${esc(it.key)}" data-wp-sec="${esc(it.section)}"${it.done ? " checked" : ""}${it.auto ? " disabled" : ""}>
      <label for="${id}"><b>${esc(it.name)}</b>${it.why ? `<span class="wp-why">${esc(it.why)}</span>` : ""}${it.auto ? `<span class="wp-auto">${esc(it.auto)}</span>` : ""}</label></div>
      ${it.auto ? "" : `<div class="wp-acts"><a class="rc-btn sm primary" href="${esc(it.href)}"${trk("weekly_plan_item_click", it.section)}>${esc(it.label)}<span class="wp-sr"> for ${esc(it.name)}</span></a>${it.section === "contact" && !it.saved && it.programId ? `<button class="rc-btn sm" type="button" data-wp-save="${esc(it.programId)}">Save<span class="wp-sr"> ${esc(it.name)} to my list</span></button>` : ""}${it.canLog ? `<button class="rc-btn sm" type="button" data-wp-log="${esc(it.programId)}">I emailed this school<span class="wp-sr">: ${esc(it.name)}</span></button>` : ""}${it.canReply ? `<button class="rc-btn sm" type="button" data-wp-reply="${esc(it.programId)}">They replied<span class="wp-sr">: ${esc(it.name)}</span></button>` : ""}</div>`}
    </li>`;
  }
  function html(m) {
    if (!m) return "";
    let n = 0;
    const yr = m.dataYear;
    const nC = m.contact.length, nF = m.follow.length;
    const headline = nC || nF ? `${nC ? `Contact ${nC} program${nC === 1 ? "" : "s"}` : "Find programs to contact"}${nF ? `, follow up with ${nF} coach${nF === 1 ? "" : "es"}` : ""} and update your video.` : "Your plan for this week starts here.";
    // 1 contact
    let c;
    if (nC) {
      c = `<ul class="wp-list">${m.contact.map(it => itemHtml(it, ++n)).join("")}</ul>
        <p class="wp-src">${m.source === "saved" ? "From your saved schools that you haven't emailed yet." : m.source === "matches" ? "From the programs in your Find My Level range, closest to home first. Save the ones you like." : "Schools you emailed this week."}${yr ? ` School facts: College Scorecard ${esc(yr)}.` : ""}</p>`;
    } else if (m.emptyKind === "none") {
      c = `<p class="wp-empty">Your plan needs one thing to work from. Run Find My Level to see which programs fit your metrics, or save a school you already like.</p>
        <div class="wp-acts"><a class="rc-btn sm primary" href="find-my-level.html"${trk("weekly_plan_item_click", "empty_level")}>Find my level</a><a class="rc-btn sm" href="colleges.html"${trk("weekly_plan_item_click", "empty_save")}>Save a school</a></div>`;
    } else if (m.emptyKind === "emailed_all") {
      c = `<p class="wp-empty">You've emailed every school on your saved list. Save a few more to keep going${m.level ? "" : ", or run Find My Level to get matches"}.</p>
        <div class="wp-acts"><a class="rc-btn sm primary" href="colleges.html"${trk("weekly_plan_item_click", "empty_save")}>Save a school</a>${m.level ? "" : `<a class="rc-btn sm" href="find-my-level.html"${trk("weekly_plan_item_click", "empty_level")}>Find my level</a>`}</div>`;
    } else {
      c = `<p class="wp-empty">${m.emptyKind === "no_level" ? "Your Find My Level result didn't have enough metrics for matches yet." : "No programs matched your range yet."} Save a school you like, or run Find My Level again with more metrics.</p>
        <div class="wp-acts"><a class="rc-btn sm primary" href="colleges.html"${trk("weekly_plan_item_click", "empty_save")}>Save a school</a><a class="rc-btn sm" href="find-my-level.html"${trk("weekly_plan_item_click", "empty_level")}>Find my level</a></div>`;
    }
    // 2 follow-ups
    const f = nF ? `<ul class="wp-list">${m.follow.map(it => itemHtml(it, ++n)).join("")}</ul><p class="wp-src">Only emails you logged count. We can't see your inbox, so tap "They replied" when a coach answers.</p>`
      : `<p class="wp-empty">No follow-ups are due. When an email you logged is 10 days old with no reply logged, that school shows up here.${nC ? ` For emails you send yourself, tap "I emailed this school" so it counts.` : ""}</p>`;
    // 3 video
    const t = m.video.tip;
    const v = `<div class="wp-item${m.video.done ? " done" : ""}"><div class="wp-row">
        <input type="checkbox" id="wp-video" data-wp-key="${esc(m.video.key)}" data-wp-sec="video"${m.video.done ? " checked" : ""}>
        <label for="wp-video"><b>${esc(t.title)}</b><span class="wp-why">${esc(t.body)}</span><span class="wp-auto">Why this tip: ${esc(t.why)}</span></label></div>
        <div class="wp-acts"><a class="rc-btn sm primary" href="${esc(t.href)}"${trk("weekly_plan_item_click", "video")}>${esc(t.label)}</a></div></div>
      <p class="wp-src">A checklist tip from your profile. We don't watch or analyze your video.</p>`;
    const pct = m.totalCount ? Math.round(100 * m.doneCount / m.totalCount) : 0;
    const road = m.roadmap ? `<p class="wp-road"><span>Also on your roadmap: <b>${esc(m.roadmap.t)}</b></span> <a class="rc-link" href="${esc(m.roadmap.href)}"${trk("mr_next_click", m.roadmap.k || "plan_task")}>${esc(m.roadmap.label)}</a></p>` : "";
    const how = `<details class="wp-how" id="wpHow"><summary${trk("weekly_plan_item_click", "how")}>How this works</summary><div class="wp-how-b">
        <ul>
          <li><b>Programs to contact.</b> First your saved schools you haven't emailed. If there are none, programs in your Find My Level range, closest to your home state first. Each line comes from the public program list${yr ? ` and College Scorecard data for ${esc(yr)} (U.S. Department of Education)` : " and College Scorecard (U.S. Department of Education)"}. A missing value means it wasn't loaded, so we skip it. We never list coach contacts, roster openings, scholarships or admission chances.</li>
          <li><b>Your level.</b> Find My Level compares the metrics you entered with benchmark ranges. Benchmark fit is how closely your metrics line up with a level, and confidence is how complete, recent and well documented they are. It is an estimate, not a talent rating, and not an offer or a sign that any coach is interested.</li>
          <li><b>Follow-ups.</b> A school shows up when the last message you logged to it was sent 10 or more days ago and no reply is logged after it. We can't see your inbox, only what you log.</li>
          <li><b>Video tip.</b> One rule based on your position, the metrics missing from your profile and whether you have a video link. We never watch or score your video.</li>
          <li><b>Each week.</b> The plan refreshes every Monday (Eastern time). Items you check off are saved to your account for that week. No new personal details are collected.</li>
        </ul>
        <p class="wp-src"><a class="rc-link" href="${SCORECARD_URL}" target="_blank" rel="noopener">College Scorecard</a> · <a class="rc-link" href="find-my-level.html">Find My Level</a></p></div></details>`;
    return `<section class="wp-card" id="wpCard" aria-labelledby="wpTitle">
      <div class="wp-head"><p class="wp-k">${m.name ? esc(m.name) + ", this" : "This"} week · ${esc(short(m.weekStart))} to ${esc(short(m.weekEnd))}</p>
        <h2 id="wpTitle">${esc(headline)}</h2>
        <div class="wp-prog" role="status" aria-live="polite"><span class="wp-prog-t"><b>${m.doneCount}</b> of ${m.totalCount} done</span><span class="wp-bar" aria-hidden="true"><i style="width:${pct}%"></i></span></div></div>
      ${m.basis ? `<p class="wp-basis">${esc(m.basis)}</p>` : `<p class="wp-basis">No Find My Level result yet, so nothing here is based on a level estimate.</p>`}
      <p class="wp-honest">These are estimates and suggestions, not offers or a prediction of interest from any school.</p>
      ${m.savedCount < 3 && nC ? `<div class="wp-start" role="note"><b>Start your college list: save 3 schools.</b><span>${m.savedCount} of 3 saved. Tap Save on the ones you'd want to attend; your list tracks every email and follow-up.</span></div>` : ""}
      <div class="wp-sec" data-sec="contact"><h3>${nC ? (nC === 1 ? "Contact this program" : `Contact these ${nC} programs`) : "Contact programs"}</h3>${c}</div>
      <div class="wp-sec" data-sec="follow"><h3>${nF ? `Follow up with ${nF === 1 ? "this coach" : `these ${nF} coaches`}` : "Follow up with coaches"}</h3>${f}</div>
      <div class="wp-sec" data-sec="video"><h3>Update your video</h3>${v}</div>
      ${road}${how}
    </section>`;
  }

  return { build, html, weekStart, videoTip, posGroup, levelInfo, basisText, whyLine, emailedMap, MAX_CONTACT, MAX_FOLLOW, FOLLOW_AFTER_DAYS };
});
