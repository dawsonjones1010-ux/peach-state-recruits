/* Find My Level: free save card under the $25 feature card. Opens the create-account modal on this page. */
(function () {
  "use strict";
  const app = document.getElementById("lvlApp");
  if (!app) return;
  const TITLE = "Save your result and college matches";
  const BODY = "Free account. Keeps this result, your metrics and your matched schools on any phone, and shows your progress when you retest.";
  const BTN = "Save my result and matches";
  let signedIn = false, savedNow = false, placing = false;

  function displayedSchoolIds() {
    return [...new Set([...app.querySelectorAll("[data-save-school]")].map(b => b.dataset.saveSchool).filter(Boolean))];
  }
  async function saveResultAndMatches() {
    const LS = window.PSRLevelSync;
    if (LS) {
      try {
        const anon = LS.anon && LS.anon();
        if (anon && anon.input) await LS.importAnon();
        else {
          const cur = await LS.current().catch(() => null);
          if (cur && cur.input) await LS.save(cur);
        }
      } catch (_) {}
      const ids = displayedSchoolIds().concat(window.PSRLocalSave ? window.PSRLocalSave.ids("school") : []);
      for (const id of [...new Set(ids)]) {
        try { await LS.saveSchool(id); } catch (_) {}
      }
    }
    if (window.PSRLocalSave && window.PSRData) {
      try { await window.PSRLocalSave.sync(window.PSRData.init()); } catch (_) {}
    }
    savedNow = true;
    signedIn = true;
    try { document.dispatchEvent(new CustomEvent("psr:fml-account-saved")); } catch (_) {}
  }
  function cardHtml() {
    if (signedIn || savedNow) {
      return `<section class="lvl-savecard is-saved no-print" data-state="saved" aria-labelledby="lvlSaveTitle">
        <h3 id="lvlSaveTitle">Saved to your account</h3>
        <p>This result, your metrics and your matched schools are saved. Open them on any phone from <a href="my-recruiting.html">My Recruiting</a>.</p>
      </section>`;
    }
    return `<section class="lvl-savecard no-print" data-state="prompt" aria-labelledby="lvlSaveTitle">
      <h3 id="lvlSaveTitle">${TITLE}</h3>
      <p>${BODY}</p>
      <button class="btn btn-peach" type="button" data-fml-save-account>${BTN}</button>
    </section>`;
  }
  function openModal() {
    const U = window.PSRUI, api = window.PSRData && window.PSRData.init();
    if (!U || !api) { location.href = "my-recruiting.html?next=fml#create"; return; }
    const d = U.openDialog(`<div class="rc-dlg-body" id="fmlGate"></div>`);
    U.renderGate(document.getElementById("fmlGate"), api, {
      mode: "create",
      title: "Create a free account",
      text: "Email, password and the consent box. Your result stays free either way.",
      source: "fml.modal",
      onSignedIn: async () => {
        await saveResultAndMatches();
        d.close();
        place();
        const c = app.querySelector(".lvl-tabpanel:not([hidden]) .lvl-savecard") || app.querySelector(".lvl-savecard");
        if (c) c.scrollIntoView({ block: "center" });
      }
    });
  }
  function placeIn(read) {
    const feat = read.querySelector(":scope > .lvl-getfeat");
    const want = (signedIn || savedNow) ? "saved" : "prompt";
    let card = read.querySelector(":scope > .lvl-savecard");
    if (!feat) { if (card) card.remove(); return; }
    if (!card) {
      feat.insertAdjacentHTML("afterend", cardHtml());
      return;
    }
    if (card.previousElementSibling !== feat) feat.after(card);
    if (card.dataset.state !== want) card.outerHTML = cardHtml();
  }
  function place() {
    if (placing) return;
    placing = true;
    try {
      const res = app.querySelector(".lvl-results");
      if (!res) return;
      res.querySelectorAll(".lvl-read[data-read]").forEach(placeIn);
    } finally { placing = false; }
  }
  async function refreshAuth() {
    try {
      signedIn = !!(window.PSRLevelSync && await window.PSRLevelSync.signedIn());
      if (signedIn) savedNow = true;
    } catch (_) { signedIn = false; }
    place();
  }
  document.addEventListener("psr:fml-result", () => { refreshAuth(); });
  document.addEventListener("psr:fml-account-saved", () => { savedNow = true; signedIn = true; place(); });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-fml-save-account]")) { e.preventDefault(); openModal(); }
  });
  new MutationObserver(() => { if (!placing && app.querySelector(".lvl-results")) place(); }).observe(app, { childList: true, subtree: true });
  refreshAuth();
})();
