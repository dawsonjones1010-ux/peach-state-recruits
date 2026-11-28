/* Account workspace: small pieces of free-tool work (Start Here college picks, Recruiting Roadmap
   worksheets) saved to the signed-in recruit's own row (recruit_profiles.workspace, private by RLS).
   Signed out, callers keep using this device's storage. */
(function () {
  "use strict";
  const CFG = window.PSR_CONFIG || {};
  function client() {
    try {
      if (window.PSR_SB) return window.PSR_SB;
      const key = CFG.supabasePublishableKey || CFG.supabaseAnonKey;
      if (!window.supabase || !CFG.supabaseUrl || !key) return null;
      return (window.PSR_SB = window.supabase.createClient(CFG.supabaseUrl, key));
    } catch (_) { return null; }
  }
  async function user() {
    const sb = client(); if (!sb) return null;
    try { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; } catch (_) { return null; }
  }
  // { signedIn:false } or { signedIn:true, value } (value null when nothing saved yet).
  async function load(key) {
    const u = await user(); if (!u) return { signedIn: false };
    const { data, error } = await client().from("recruit_profiles").select("workspace").eq("user_id", u.id).maybeSingle();
    if (error) throw error;
    const ws = (data && data.workspace) || {};
    return { signedIn: true, value: Object.prototype.hasOwnProperty.call(ws, key) ? ws[key] : null };
  }
  const timers = {}, pending = {};
  async function send(key) {
    if (!(key in pending)) return true;
    const value = pending[key]; delete pending[key];
    try { const { error } = await client().rpc("set_workspace", { k: key, v: value }); return !error; } catch (_) { return false; }
  }
  // Debounced save; resolves true when the account copy is updated. null clears the key.
  function save(key, value, cb) {
    pending[key] = value === undefined ? null : JSON.parse(JSON.stringify(value));
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => send(key).then(ok => cb && cb(ok)), 700);
  }
  function flush() { Object.keys(pending).forEach(k => { clearTimeout(timers[k]); send(k); }); }
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  window.PSRWork = { load, save, flush };
})();
