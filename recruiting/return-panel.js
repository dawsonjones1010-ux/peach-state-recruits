/* "Pick up where you left off" for signed-in free My Recruiting accounts.
   Full panel: my-recruiting.html. Slim banner: homepage and account.html.
   Built only from existing data (saved level, saved schools, camps, grad year).
   Player logins (must_change_password / @login.peachstaterecruits.com) are skipped
   on the homepage and account.html, where their dashboard is the profile editor. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(typeof require === "function" ? require("./logic.js") : null);
  else root.PSRReturnPanel = factory(root.PSRLogic);
})(typeof self !== "undefined" ? self : this, function (L) {
  "use strict";

  const GRADES = [
    { key: "middle", label: "Before high school", short: "Before HS" },
    { key: "freshman", label: "9th grade", short: "9th" },
    { key: "sophomore", label: "10th grade", short: "10th" },
    { key: "junior", label: "11th grade", short: "11th" },
    { key: "senior", label: "12th grade", short: "12th" }
  ];
  // Same next steps as recruiting-roadmap.html (grade-plan.js). The panel shows the
  // first step for their grade that they have not already covered with saved data.
  const STEPS = {
    middle: [
      { title: "Find your level", body: "See which college baseball levels your measurements line up with. It's free and takes about 3 minutes.", href: "find-my-level.html", label: "Find my level", kind: "level" },
      { title: "Start a school list", body: "Browse programs across NCAA Division I, II and III, NAIA and junior college. Aim for schools you'd actually be happy attending.", href: "colleges.html", label: "Find colleges", kind: "schools" },
      { title: "Get your film ready", body: "Coaches usually see you on video first. Keep it short, put your best and most recent clips first, and label your position, grad year and the date.", href: "recruiting-roadmap.html#video", label: "Open film checklist", kind: "film" },
      { title: "Save your work", body: "A free account keeps your schools, emails, camps and follow-ups in one private place.", href: "my-recruiting.html", label: "Open My Recruiting", kind: "account" }
    ],
    freshman: [
      { title: "Find your level", body: "See which college baseball levels your measurements line up with. It's a starting point for your list, not a prediction of offers.", href: "find-my-level.html", label: "Find my level", kind: "level" },
      { title: "Start your school list", body: "Pick programs at the levels that fit, then mix in schools a little above and below. Check rosters, academics, cost and distance.", href: "colleges.html", label: "Find colleges", kind: "schools" },
      { title: "Get your film ready", body: "Keep it short, put your best and most recent clips first, and label your position, grad year and the date.", href: "recruiting-roadmap.html#video", label: "Open film checklist", kind: "film" },
      { title: "Review your courses", body: "Check graduation progress and NCAA-approved core courses with your counselor. Overall GPA alone does not establish eligibility.", href: "https://www.ncaa.org/eligibility-center/initial-eligibility-requirements/", label: "Open eligibility guidance", kind: "academics", ext: true },
      { title: "Save your work", body: "A free account keeps your schools, emails, camps and follow-ups in one private place.", href: "my-recruiting.html", label: "Open My Recruiting", kind: "account" }
    ],
    sophomore: [
      { title: "Find your level", body: "Update your measurements and see which college baseball levels they line up with today.", href: "find-my-level.html", label: "Find my level", kind: "level" },
      { title: "Build your school list", body: "Pick programs at your level, then mix in schools a little above and below. Aim for a list you'd actually be happy attending.", href: "colleges.html", label: "Find colleges", kind: "schools" },
      { title: "Get your film ready", body: "Keep it short, put your best and most recent clips first, and label your position, grad year and the date.", href: "recruiting-roadmap.html#video", label: "Open film checklist", kind: "film" },
      { title: "Email coaches", body: "Write a short, personal email yourself, one school at a time. Division I baseball coaches generally cannot call, text or email you until August 1 before junior year.", href: "email-coach.html", label: "Write my email", kind: "email" },
      { title: "Pick camps on purpose", body: "A camp is most useful when it's run by a school on your list and its coaches will be there. Check who's coaching, which grades it's for, and the full travel cost.", href: "camps.html", label: "Find camps", kind: "camp" }
    ],
    junior: [
      { title: "Find your level", body: "See which college baseball levels your measurements line up with today, and which gaps matter most.", href: "find-my-level.html", label: "Find my level", kind: "level" },
      { title: "Build your school list", body: "Tighten your list to programs you'd actually attend. Check rosters at your position and class, plus academics, cost and distance.", href: "colleges.html", label: "Find colleges", kind: "schools" },
      { title: "Email coaches", body: "Write to each coach personally: who you are, your metrics, a link to your film, and why that school. Send it yourself and follow up when you have something new.", href: "email-coach.html", label: "Write my email", kind: "email" },
      { title: "Pick camps on purpose", body: "A camp is most useful when it's run by a school on your list and its coaches will be there.", href: "camps.html", label: "Find camps", kind: "camp" },
      { title: "Track replies and follow-ups", body: "Keep a private log of emails, replies and next steps. A free account saves that work on every device.", href: "my-recruiting.html#tracker", label: "Open My Recruiting", kind: "account" }
    ],
    senior: [
      { title: "Email coaches still on your list", body: "Keep writing to the schools you're serious about, and send new film when you have it. Send it yourself, one coach at a time.", href: "email-coach.html", label: "Write my email", kind: "email" },
      { title: "Get new film out", body: "Put your best and most recent clips first. Label your position, grad year and the date, and test the link while signed out.", href: "recruiting-roadmap.html#video", label: "Open film checklist", kind: "film" },
      { title: "Compare costs and written terms", body: "Compare full annual costs minus grants and scholarships. Confirm verbal statements in writing. This is a planning worksheet, not an aid offer.", href: "recruiting-roadmap.html#cost", label: "Compare costs", kind: "cost" },
      { title: "Keep applications and eligibility moving", body: "Confirm each school's admissions, financial-aid and deposit deadlines. NCAA: your final transcript with proof of graduation goes to the Eligibility Center.", href: "https://www.ncaa.org/eligibility-center/initial-eligibility-requirements/", label: "Review eligibility tasks", kind: "academics", ext: true },
      { title: "Track deadlines and follow-ups", body: "Keep emails, replies and next steps in one private place so nothing slips at the end of the year.", href: "my-recruiting.html#tracker", label: "Open My Recruiting", kind: "account" }
    ]
  };

  const LOGIN_RE = /@login\.peachstaterecruits\.com$/i;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function emailsOf(user) {
    if (!user) return [];
    const out = [user.email, user.user_email];
    const meta = user.user_metadata || {};
    out.push(meta.email, meta.preferred_username);
    (user.identities || []).forEach(i => {
      if (i && i.identity_data) out.push(i.identity_data.email);
    });
    return out.filter(Boolean).map(String);
  }
  function isPlayerLogin(user) {
    if (!user) return false;
    if (user.mustChangePassword === true || user.must_change_password === true) return true;
    const meta = user.user_metadata || {};
    if (meta.must_change_password) return true;
    return emailsOf(user).some(e => LOGIN_RE.test(e));
  }

  function firstName(profile) {
    return String((profile && profile.first_name) || "").trim().split(/\s+/)[0] || "";
  }
  function savedLevel(level, profile) {
    const src = (level && level.level) ? level : (profile && profile.find_my_level ? { level: profile.find_my_level, bands: profile.find_my_level.bands || [] } : null);
    if (!src || !src.level || !src.level.label) return null;
    const bands = Array.isArray(src.bands) && src.bands.length ? src.bands : (src.level.bands || src.level.key ? [src.level.key].filter(Boolean) : []);
    return {
      label: src.level.label,
      score: src.level.score != null ? src.level.score : src.level.display,
      key: src.level.key || "",
      bands: bands.filter(Boolean),
      href: "find-my-level.html"
    };
  }
  function programOf(id, programs) {
    if (!id || !programs) return null;
    if (typeof programs.get === "function") return programs.get(id) || null;
    if (Array.isArray(programs)) return programs.find(p => p && p.id === id) || null;
    return programs[id] || null;
  }
  function schoolRows(saved, programs) {
    return (saved || []).map(s => {
      const p = programOf(s.program_id, programs) || {};
      if (!p.name) return null;
      return {
        id: s.program_id,
        name: p.name,
        slug: p.slug || "",
        level: p.level || "",
        stage: (s.stage || "").replace(/_/g, " "),
        href: "#saved"
      };
    }).filter(Boolean);
  }
  function emailedIds(comms, drafts) {
    const ids = new Set();
    (comms || []).forEach(c => { if (c && c.direction === "sent" && c.program_id) ids.add(c.program_id); });
    (drafts || []).forEach(d => { if (d && d.status === "sent" && d.program_id) ids.add(d.program_id); });
    return ids;
  }
  function pickEmailSchool(schools, comms, drafts) {
    if (!schools.length) return null;
    const sent = emailedIds(comms, drafts);
    const pick = schools.find(s => !sent.has(s.id)) || schools[0];
    const q = pick.slug ? ("school=" + encodeURIComponent(pick.slug)) : ("program=" + encodeURIComponent(pick.id));
    return { id: pick.id, name: pick.name, href: "email-coach.html?" + q };
  }
  function classYearKey(gradYear, today) {
    if (L && L.classYear) return L.classYear(+gradYear, today);
    const t = today instanceof Date ? today : (today ? new Date(String(today) + (String(today).length === 10 ? "T12:00:00" : "")) : new Date());
    if (isNaN(t)) return null;
    const schoolYearEnd = t.getMonth() >= 7 ? t.getFullYear() + 1 : t.getFullYear();
    const yearsLeft = +gradYear - schoolYearEnd;
    const names = { 0: "senior", 1: "junior", 2: "sophomore", 3: "freshman" };
    if (yearsLeft < 0) return { key: "graduated" };
    if (yearsLeft > 3) return { key: "middle" };
    return names[yearsLeft] ? { key: names[yearsLeft] } : null;
  }
  function stageFromGrad(gradYear, today) {
    if (!gradYear) return null;
    const c = classYearKey(gradYear, today || (L && L.todayET && L.todayET()) || new Date());
    if (!c) return null;
    if (c.key === "graduated") return "senior";
    return GRADES.some(g => g.key === c.key) ? c.key : null;
  }
  function doneKinds(input, lvl, schools) {
    const done = new Set();
    if (lvl) done.add("level");
    if (schools.length) done.add("schools");
    if (emailedIds(input.comms, input.drafts).size) done.add("email");
    if ((input.savedCamps || []).length) done.add("camp");
    done.add("account");
    return done;
  }
  function roadmapStep(input, lvl, schools) {
    const gy = input.profile && input.profile.grad_year;
    const stage = stageFromGrad(gy, input.today);
    if (!stage) return null;
    const grade = GRADES.find(g => g.key === stage);
    const list = STEPS[stage] || [];
    const done = doneKinds(input, lvl, schools);
    const step = list.find(s => !done.has(s.kind)) || list[list.length - 1] || null;
    if (!step || !grade) return null;
    let href = step.href;
    if (step.kind === "email") {
      const email = pickEmailSchool(schools, input.comms, input.drafts);
      if (email) href = email.href;
    } else if (step.kind === "camp" && lvl && lvl.bands.length) {
      const q = ["bands=" + encodeURIComponent(lvl.bands.join(","))];
      if (gy) q.push("grad=" + encodeURIComponent(gy));
      href = "camps.html?" + q.join("&");
    }
    return { stage, gradeLabel: grade.label, short: grade.short, title: step.title, body: step.body, href, label: step.label, ext: !!step.ext, kind: step.kind };
  }
  function suggestCamp(input, lvl) {
    const state = input.profile && (input.profile.hs_state || input.profile.state);
    if (!L || !L.filterCamps || !lvl || !lvl.bands.length || !state) return null;
    const today = input.today || (L.todayET && L.todayET()) || new Date();
    const f = { states: [state], bands: lvl.bands };
    if (input.profile && input.profile.grad_year) f.gradYear = +input.profile.grad_year;
    const matches = L.filterCamps(input.camps || [], f, today);
    const c = matches && matches[0];
    if (!c) return null;
    const when = L.fmtDate ? L.fmtDate(c.start_date, { weekday: "short", month: "short", day: "numeric" }) : c.start_date;
    const where = [c.city, c.state].filter(Boolean).join(", ");
    const q = ["q=" + encodeURIComponent(c.title || c.host_name || c.city || "")];
    if (lvl.bands.length) q.push("bands=" + encodeURIComponent(lvl.bands.join(",")));
    if (input.profile && input.profile.grad_year) q.push("grad=" + encodeURIComponent(input.profile.grad_year));
    return {
      id: c.id,
      title: c.title || "Upcoming camp",
      when,
      where,
      host: c.program_name || c.host_name || "",
      level: c.level || "",
      href: "camps.html?" + q.join("&")
    };
  }

  function build(input, opts) {
    input = input || {};
    opts = opts || {};
    const user = input.user;
    if (!user) return { show: false, empty: true, name: "", level: null, schools: [], emailSchool: null, camp: null, roadmap: null };
    if (user.mustChangePassword || user.must_change_password) return { show: false, empty: true, name: "", level: null, schools: [], emailSchool: null, camp: null, roadmap: null };
    if (!opts.allowPlayerLogin && isPlayerLogin(user)) return { show: false, empty: true, name: "", level: null, schools: [], emailSchool: null, camp: null, roadmap: null };
    const lvl = savedLevel(input.level, input.profile);
    const schools = schoolRows(input.saved, input.programs);
    const emailSchool = pickEmailSchool(schools, input.comms, input.drafts);
    const camp = suggestCamp(input, lvl);
    const roadmap = roadmapStep(input, lvl, schools);
    const empty = !lvl && !schools.length && !camp && !roadmap;
    return { show: true, empty, name: firstName(input.profile), level: lvl, schools, emailSchool, camp, roadmap };
  }

  function trackAttrs(action, detail) {
    return ` data-track="${esc(action)}" data-track-detail="${esc(detail)}"`;
  }

  function html(model) {
    if (!model || !model.show) return "";
    const name = model.name;
    const title = name ? `Welcome back, ${esc(name)}` : "Pick up where you left off";
    if (model.empty) {
      return `<section class="rp-panel" aria-labelledby="rpTitle">
        <p class="rp-k">Pick up where you left off</p>
        <h2 id="rpTitle">${title}</h2>
        <p class="rp-lead">You haven't saved a level or any schools yet. Start with Find My Level, then save a few colleges that fit.</p>
        <div class="rp-actions">
          <a class="rc-btn primary" href="find-my-level.html"${trackAttrs("return_panel_click", "empty_level")}>Find my level</a>
          <a class="rc-btn" href="colleges.html"${trackAttrs("return_panel_click", "empty_schools")}>Find colleges</a>
          <a class="rc-btn" href="recruiting-roadmap.html"${trackAttrs("return_panel_click", "empty_roadmap")}>Open the Recruiting Roadmap</a>
        </div>
      </section>`;
    }
    const parts = [];
    if (model.level) {
      const score = model.level.score != null && model.level.score !== "" ? `<span class="rp-score">${esc(model.level.score)}/100</span>` : "";
      parts.push(`<article class="rp-card">
        <h3>Your level</h3>
        <p class="rp-main"><b>${esc(model.level.label)}</b>${score}</p>
        <a class="rc-btn sm" href="${esc(model.level.href)}"${trackAttrs("return_panel_click", "level")}>See my results</a>
      </article>`);
    }
    if (model.schools.length) {
      const list = model.schools.slice(0, 4).map(s => `<li><a href="${esc(s.href)}"${trackAttrs("return_panel_click", "school")}>${esc(s.name)}</a>${s.level || s.stage ? `<small>${esc([s.level, s.stage].filter(Boolean).join(" · "))}</small>` : ""}</li>`).join("");
      const more = model.schools.length > 4 ? `<p class="rc-small"><a class="rc-link" href="#saved"${trackAttrs("return_panel_click", "school_more")}>See all ${model.schools.length}</a></p>` : "";
      const email = model.emailSchool ? `<a class="rc-btn sm primary" href="${esc(model.emailSchool.href)}"${trackAttrs("return_panel_click", "email_coach")}>Email a coach about ${esc(model.emailSchool.name)}</a>` : "";
      parts.push(`<article class="rp-card">
        <h3>Saved schools</h3>
        <ul class="rp-list">${list}</ul>${more}${email}
      </article>`);
    }
    if (model.camp) {
      const bits = [model.camp.when, model.camp.where, model.camp.level].filter(Boolean).join(" · ");
      parts.push(`<article class="rp-card">
        <h3>A camp for you</h3>
        <p class="rp-main"><b>${esc(model.camp.title)}</b></p>
        <p class="rp-meta">${esc(bits)}${model.camp.host ? `<span> · ${esc(model.camp.host)}</span>` : ""}</p>
        <a class="rc-btn sm" href="${esc(model.camp.href)}"${trackAttrs("return_panel_click", "camp")}>View this camp</a>
      </article>`);
    }
    if (model.roadmap) {
      const ext = model.roadmap.ext ? " target=\"_blank\" rel=\"noopener\"" : "";
      parts.push(`<article class="rp-card">
        <h3>Next on your roadmap</h3>
        <p class="rp-k rp-grade">${esc(model.roadmap.gradeLabel)}</p>
        <p class="rp-main"><b>${esc(model.roadmap.title)}</b></p>
        <p class="rp-meta">${esc(model.roadmap.body)}</p>
        <a class="rc-btn sm primary" href="${esc(model.roadmap.href)}"${ext}${trackAttrs("return_panel_click", "roadmap")}>${esc(model.roadmap.label)}</a>
      </article>`);
    }
    return `<section class="rp-panel" aria-labelledby="rpTitle">
      <p class="rp-k">Pick up where you left off</p>
      <h2 id="rpTitle">${title}</h2>
      <div class="rp-grid">${parts.join("")}</div>
    </section>`;
  }

  function bannerHtml(model) {
    if (!model || !model.show) return "";
    const bits = [];
    if (model.level) bits.push(model.level.label);
    if (model.schools.length) bits.push(model.schools.length + " saved school" + (model.schools.length === 1 ? "" : "s"));
    if (model.camp) bits.push(model.camp.title);
    else if (model.roadmap) bits.push(model.roadmap.gradeLabel + ": " + model.roadmap.title);
    const name = model.name ? `Welcome back, ${esc(model.name)}` : "Pick up where you left off";
    const sub = bits.length ? bits.join(" · ") : (model.empty ? "Find your level, save schools and come back anytime." : "Open My Recruiting to continue.");
    return `<div class="wrap"><div class="rp-banner-inner">
      <div class="rp-banner-copy">
        <p class="rp-k">Pick up where you left off</p>
        <p class="rp-banner-t">${name}</p>
        <p class="rp-banner-s">${esc(sub)}</p>
      </div>
      <a class="btn btn-peach btn-sm" href="my-recruiting.html"${trackAttrs("return_banner_click", "open")}>Open My Recruiting</a>
    </div></div>`;
  }

  function sessionUser() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!/^sb-[a-z0-9]+-auth-token$/.test(k)) continue;
        const t = JSON.parse(localStorage.getItem(k) || "null");
        if (!t) continue;
        const tok = t.access_token, exp = t.expires_at;
        if (!tok || (exp && exp * 1000 <= Date.now() + 15000)) continue;
        return { token: tok, user: t.user || (t.currentSession && t.currentSession.user) || null };
      }
    } catch (_) {}
    return null;
  }

  async function mountBanner(el) {
    if (!el) return;
    const sess = sessionUser();
    if (!sess || !sess.user || isPlayerLogin(sess.user) || (sess.user.user_metadata && sess.user.user_metadata.must_change_password)) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    const C = (typeof window !== "undefined" && (window.PSR_CONFIG || {})) || {};
    if (!C.supabaseUrl || !C.supabaseAnonKey) return;
    const h = { apikey: C.supabaseAnonKey, Authorization: "Bearer " + sess.token };
    const get = (path) => fetch(C.supabaseUrl + "/rest/v1/" + path, { headers: h }).then(r => r.ok ? r.json() : []).catch(() => []);
    try {
      const profiles = await get("recruit_profiles?select=first_name,grad_year,hs_state,find_my_level");
      const schools = await get("saved_schools?select=id,program_id,stage");
      const results = await get("level_results?select=summary,created_at&order=created_at.desc&limit=1");
      const placeholders = {};
      (schools || []).forEach((s, i) => { placeholders[s.program_id] = { id: s.program_id, name: "Saved school " + (i + 1) }; });
      const model = build({
        user: sess.user,
        profile: profiles[0] || {},
        level: results[0] && results[0].summary || null,
        saved: schools,
        programs: placeholders,
        today: new Date()
      });
      if (model.show) {
        el.innerHTML = bannerHtml(model);
        el.hidden = false;
      } else {
        el.hidden = true;
        el.innerHTML = "";
      }
    } catch (_) {
      el.hidden = true;
    }
  }

  return { GRADES, STEPS, isPlayerLogin, build, html, bannerHtml, mountBanner, stageFromGrad };
});
