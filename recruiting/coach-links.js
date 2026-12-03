/* Tracked profile links for Email Coach (featured players only).
   One link per school, like https://peachstaterecruits.com/player/<slug>/?c=<token>. The player pastes it in the
   email he sends himself; nothing is ever sent for him. We record only that a link was opened, never who opened it,
   so it's labeled "link opened", not "coach viewed". Data comes from player-only database functions. */
(function () {
  "use strict";
  const CFG = window.PSR_CONFIG || {};
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const site = () => String(CFG.siteUrl || location.origin).replace(/\/$/, "");
  function client() {
    if (!window.supabase || !CFG.supabaseUrl) return null;
    const key = CFG.supabasePublishableKey || CFG.supabaseAnonKey;
    return window.PSR_SB || (window.PSR_SB = window.supabase.createClient(CFG.supabaseUrl, key));
  }
  const linkUrl = (l) => `${site()}/player/${encodeURIComponent(l.slug)}/?c=${encodeURIComponent(l.token)}`;
  const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) : "";
  const fmtWhen = (iso) => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "";
  function openedText(l) {
    const n = Number(l.opens) || 0;
    if (!n) return "Not opened yet";
    return `Link opened ${n === 1 ? "once" : n + " times"} · last ${fmtWhen(l.last_opened)}`;
  }
  async function copy(text) {
    try { if (window.PSR && window.PSR.copyText) return window.PSR.copyText(text, "Link copied"); await navigator.clipboard.writeText(text); } catch (e) {}
  }

  let state = null; // { signedIn, hasProfile, links }
  async function load(force) {
    if (state && !force) return state;
    const sb = client();
    state = { signedIn: false, hasProfile: false, links: [] };
    if (!sb) return state;
    try {
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return state;
      state.signedIn = true;
      const { data: pl } = await sb.from("players").select("id,slug").eq("owner_id", data.session.user.id).limit(1);
      state.hasProfile = !!(pl && pl.length);
      if (state.hasProfile) {
        const { data: links, error } = await sb.rpc("my_coach_links");
        if (!error && Array.isArray(links)) state.links = links;
      }
    } catch (e) {}
    return state;
  }
  async function make(school, programId) {
    const sb = client();
    const { data, error } = await sb.rpc("create_coach_link", { p_school: school, p_program: programId || null });
    if (error) throw error;
    await load(true);
    return state.links.find((l) => l.id === data.id) || Object.assign({ opens: 0 }, data);
  }

  // ---- Email Coach editor: a box under the school field ----
  const schoolName = (v) => String(v || "").split(" · ")[0].trim();
  function editorBox(root) {
    const off = root.querySelector("#ecOfficial");
    const form = root.querySelector("#emailContext");
    if (!off || !form || root.querySelector(".ec-track")) return;
    const box = document.createElement("div");
    box.className = "ec-track";
    box.innerHTML = `<p class="ec-help">Checking for your tracked profile link…</p>`;
    off.after(box);
    const schoolIn = form.querySelector('input[name="school"]');
    let drawn = null; // school name last drawn; a blur "change" with the same name must not rebuild the box mid-click
    const draw = async (force) => {
      const now = schoolName(schoolIn && schoolIn.value);
      if (force !== true && drawn === now) return;
      drawn = now;
      const st = await load();
      if (!st.signedIn || !st.hasProfile) {
        box.innerHTML = `<p class="ec-help ec-track-out"><b>Featured player?</b> <a href="account.html">Sign in to your player login</a> to add a tracked profile link for each school. You'll see when the link is opened.</p>`;
        return;
      }
      const name = schoolName(schoolIn && schoolIn.value);
      const have = name ? st.links.find((l) => l.school_name.toLowerCase() === name.toLowerCase()) : null;
      box.innerHTML = `<div class="ec-track-h"><b>Tracked profile link</b><span class="ec-track-tag">Players only</span></div>
        <p class="ec-help">A link to your profile made just for ${name ? esc(name) : "this school"}. We add it to your email as "Profile:". In your player login you'll see if it was opened, but not who opened it.</p>
        ${have ? `<p class="ec-track-url"><code>${esc(linkUrl(have))}</code></p><p class="ec-track-stat${Number(have.opens) ? " is-open" : ""}">${esc(openedText(have))}</p>
          <div class="ec-track-btns"><button type="button" class="ec-button" data-track-use>Use in this email</button><button type="button" class="ec-button" data-track-copy>Copy link</button></div>`
        : `<div class="ec-track-btns"><button type="button" class="ec-button" data-track-make ${name ? "" : "disabled"}>Make a link for ${name ? esc(name) : "this school"}</button></div>${name ? "" : `<p class="ec-help">Pick the school first.</p>`}`}
        <p class="ec-track-msg ec-help" role="status"></p>`;
      const msg = box.querySelector(".ec-track-msg");
      const use = (l) => {
        const f = form.querySelector('input[name="profile_url"]');
        if (!f) return;
        f.value = linkUrl(l);
        f.dispatchEvent(new Event("input", { bubbles: true }));
        f.dispatchEvent(new Event("change", { bubbles: true }));
        const m = box.querySelector(".ec-track-msg"); if (m) m.textContent = "Added. It's in the Profile line of your email. If you already edited the email by hand, paste the link yourself.";
      };
      const b1 = box.querySelector("[data-track-make]");
      if (b1) b1.onclick = async () => {
        b1.disabled = true; msg.textContent = "Making your link…";
        try { const l = await make(name); await draw(true); use(l); }
        catch (e) { b1.disabled = false; msg.textContent = "Couldn't make the link: " + (e.message || e); }
      };
      const b2 = box.querySelector("[data-track-use]"); if (b2) b2.onclick = () => use(have);
      const b3 = box.querySelector("[data-track-copy]"); if (b3) b3.onclick = () => copy(linkUrl(have));
    };
    if (schoolIn) { let t; schoolIn.addEventListener("change", draw); schoolIn.addEventListener("input", () => { clearTimeout(t); t = setTimeout(draw, 400); }); }
    draw(true);
  }
  // Works for the public Email Coach and the My Recruiting email tab: any editor workspace on the page gets the box.
  function watchEditor(root) {
    root = root || document.body;
    if (!root) return;
    const scan = () => root.querySelectorAll(".ec-workspace").forEach((ws) => { if (!ws.querySelector(".ec-track")) editorBox(ws); });
    new MutationObserver(scan).observe(root, { childList: true, subtree: true });
    scan();
  }

  // ---- Player login: list of links with "link opened" status ----
  async function mountList(el) {
    if (!el) return;
    const st = await load(true);
    if (!st.signedIn || !st.hasProfile) { el.hidden = true; return; }
    el.hidden = false;
    const list = st.links;
    el.innerHTML = `<h2>Coach email links</h2>
      <p class="muted">Make a tracked link for each school in <a href="email-coach.html">Email Coach</a> and put it in the email you send. Here you'll see if each link was opened. We can't tell who opened it, so it isn't proof a coach looked.</p>
      ${list.length ? `<ul class="cl-list">${list.map((l) => `<li data-id="${esc(l.id)}"><div class="cl-main"><b>${esc(l.school_name)}</b><span class="cl-stat${Number(l.opens) ? " is-open" : ""}">${esc(openedText(l))}</span><small>Made ${esc(fmtDate(l.created_at))}</small></div>
        <div class="cl-btns"><button type="button" class="btn btn-line btn-sm" data-cl-copy>Copy link</button><button type="button" class="btn btn-line btn-sm" data-cl-del>Delete</button></div></li>`).join("")}</ul>`
      : `<p class="small muted">No links yet.</p><a class="btn btn-ink" href="email-coach.html">Open Email Coach</a>`}`;
    el.querySelectorAll("[data-cl-copy]").forEach((b) => b.addEventListener("click", () => { const l = list.find((x) => x.id === b.closest("li").dataset.id); copy(linkUrl(l)); }));
    el.querySelectorAll("[data-cl-del]").forEach((b) => b.addEventListener("click", async () => {
      const li = b.closest("li"), l = list.find((x) => x.id === li.dataset.id);
      if (!confirm(`Delete the link for ${l.school_name}? It will stop opening your profile with tracking, and its count is removed.`)) return;
      const { error } = await client().rpc("delete_my_coach_link", { p_id: l.id });
      if (error) return alert("Couldn't delete it: " + error.message);
      mountList(el);
    }));
  }

  window.PSRCoachLinks = { watchEditor, mountList, load, linkUrl };
  watchEditor(document.body);
})();
