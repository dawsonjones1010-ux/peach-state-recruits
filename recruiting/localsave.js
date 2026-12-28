/* Logged-out saves stay on this phone (localStorage) and sync into the account on sign-up or sign-in. */
(function () {
  "use strict";
  const KEYS = { school: "psr_local_schools_v1", camp: "psr_local_camps_v1" };
  const read = (kind) => {
    try {
      const v = JSON.parse(localStorage.getItem(KEYS[kind] || KEYS.school) || "[]");
      return Array.isArray(v) ? v.filter(Boolean) : [];
    } catch (_) { return []; }
  };
  const write = (kind, ids) => {
    try { localStorage.setItem(KEYS[kind] || KEYS.school, JSON.stringify(ids)); } catch (_) {}
  };
  function ids(kind) { return read(kind === "camp" ? "camp" : "school"); }
  function has(kind, id) { return ids(kind).includes(id); }
  function add(kind, id) {
    const k = kind === "camp" ? "camp" : "school";
    const list = read(k);
    if (id && !list.includes(id)) { list.push(id); write(k, list); }
  }
  function remove(kind, id) {
    const k = kind === "camp" ? "camp" : "school";
    write(k, read(k).filter(x => x !== id));
  }
  function bannerHtml() {
    return `<aside class="rc-keep-banner no-print" role="status">
      <p><b>Keep your list on any device</b></p>
      <button class="rc-btn primary" type="button" data-keep-account>Create a free account</button>
    </aside>`;
  }
  async function insertIgnore(api, table, row) {
    try { await api.table(table).insert(row); return true; }
    catch (e) {
      const msg = String((e && e.message) || e || "");
      return /duplicate|23505|already/i.test(msg);
    }
  }
  async function sync(api) {
    if (!api || !api.getUser) return { schools: 0, camps: 0 };
    const user = await api.getUser();
    if (!user) return { schools: 0, camps: 0 };
    let schools = 0, camps = 0;
    for (const id of ids("school")) {
      if (await insertIgnore(api, "saved_schools", { program_id: id, interest: "medium", stage: "researching" })) schools++;
    }
    for (const id of ids("camp")) {
      if (await insertIgnore(api, "saved_camps", { camp_id: id, status: "interested" })) camps++;
    }
    write("school", []);
    write("camp", []);
    return { schools, camps };
  }
  window.PSRLocalSave = { ids, has, add, remove, bannerHtml, sync };
})();
