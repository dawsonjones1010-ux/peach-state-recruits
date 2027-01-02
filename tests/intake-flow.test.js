// Upload submit order: details are saved before files, a stopped upload keeps the row,
// and a retry reuses that row instead of opening another folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const flow = require("../upload/intake-flow.js");

const PATH_RE = /^(cover-[a-z0-9][a-z0-9.-]{0,80}|[1-9][0-9]{0,1}-[a-z0-9][a-z0-9.-]{0,120})$/;

function memStorage(initial) {
  const data = Object.assign({}, initial);
  return {
    getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: k => { delete data[k]; }
  };
}

function fakeSb() {
  const calls = [];
  return {
    calls,
    from() {
      return {
        insert: async (row, options) => {
          calls.push({ op: "insert", row, options });
          return { error: null };
        }
      };
    },
    rpc: async (name, args) => {
      calls.push({ op: "rpc", name, args });
      return { error: null };
    }
  };
}

function file(name, size) {
  return { name, size, type: name.endsWith(".png") ? "image/png" : "video/quicktime" };
}

const row = {
  source: "dm_upload",
  package: "basic",
  buyer_name: "Avery Cole",
  player_name: "Avery Cole",
  grad_year: 2028,
  position: "SS",
  school: "Lassiter",
  player_instagram: "averycole",
  additional_info: "Throws right. Extra info the parent typed.",
  clip_links: null
};

test("sha256 matches node and is not the token", async () => {
  const token = "ab".repeat(32);
  const want = crypto.createHash("sha256").update(token).digest("hex");
  assert.equal(await flow.sha256Hex(token), want);
  assert.notEqual(want, token);
});

test("paths stay inside intake/<id> and match the database rule", () => {
  const id = flow.createIdentity();
  assert.equal(id.prefix, "intake/" + id.id);
  assert.equal(id.token.length, 64);
  const cover = flow.coverPath(id.prefix, file("IMG_3786.PNG", 10));
  const clip = flow.clipPath(id.prefix, 1, file("My Clip (2).MOV", 10));
  const nasty = flow.clipPath(id.prefix, 2, file("....", 10));
  for (const p of [cover, clip, nasty]) {
    assert.equal(p.indexOf(id.prefix + "/"), 0);
    assert.match(p.slice(id.prefix.length + 1), PATH_RE);
    assert.equal(p.includes(".."), false);
  }
  assert.equal(clip.endsWith("/1-my-clip-2-.mov") || clip.endsWith("/1-my-clip-2.mov"), true);
  assert.match(nasty, /\/2-clip$/);
});

test("a finished upload inserts details before any file, then marks complete once", async () => {
  const sb = fakeSb();
  const storage = memStorage();
  const puts = [];
  const result = await flow.submitIntake({
    sb, storage, sessionKey: "send",
    row,
    coverFile: file("cover.png", 100),
    clips: [file("one.mov", 200), file("two.mov", 300), file("three.mov", 400)].map((f, i) => ({ file: f, n: i + 1 })),
    putFile: async (p, f) => { puts.push({ path: p, name: f.name, at: sb.calls.length }); }
  });
  const insert = sb.calls[0];
  assert.equal(insert.op, "insert");
  assert.equal(insert.options.returning, "minimal");
  assert.equal(insert.row.player_name, "Avery Cole");
  assert.equal(insert.row.additional_info, row.additional_info);
  assert.equal(insert.row.buyer_email, undefined);
  assert.deepEqual(insert.row.files, []);
  assert.equal(insert.row.cover_file, null);
  assert.equal(insert.row.upload_state, "uploading");
  assert.equal(insert.row.storage_prefix, "intake/" + insert.row.id);
  assert.equal(insert.row.upload_token_hash.length, 64);
  const saved = JSON.parse(storage.getItem("send"));
  assert.equal(saved.id, result.id);
  assert.equal(await flow.sha256Hex(saved.token), insert.row.upload_token_hash);
  assert.notEqual(saved.token, insert.row.upload_token_hash);
  assert.equal(puts[0].at, 1, "first file starts only after the insert");
  assert.equal(puts.length, 4);
  const states = sb.calls.filter(c => c.op === "rpc").map(c => c.args.p_upload_state);
  assert.equal(states.filter(s => s === "complete").length, 1);
  assert.equal(states.at(-1), "complete");
  const last = sb.calls.at(-1).args;
  assert.equal(last.p_files.length, 3);
  assert.equal(last.p_cover_file.path.startsWith(insert.row.storage_prefix + "/cover-"), true);
  assert.equal(sb.calls.filter(c => c.op === "insert").length, 1);
  assert.equal(JSON.parse(storage.getItem("send")).id, result.id);
});

test("a stopped upload still has the saved details and the files that arrived", async () => {
  const sb = fakeSb();
  const storage = memStorage();
  const puts = [];
  await assert.rejects(() => flow.submitIntake({
    sb, storage, sessionKey: "send",
    row,
    coverFile: file("cover.png", 100),
    clips: [file("one.mov", 200), file("two.mov", 300), file("three.mov", 400)].map((f, i) => ({ file: f, n: i + 1 })),
    putFile: async (p, f) => {
      puts.push(f.name);
      if (f.name === "two.mov") throw new Error("the connection dropped");
    }
  }), /connection dropped/);
  assert.deepEqual(puts, ["cover.png", "one.mov", "two.mov"]);
  assert.equal(sb.calls.filter(c => c.op === "insert").length, 1);
  const rpcs = sb.calls.filter(c => c.op === "rpc");
  assert.equal(rpcs.at(-1).args.p_upload_state, "partial");
  assert.equal(rpcs.at(-1).args.p_files.length, 1);
  assert.equal(rpcs.at(-1).args.p_files[0].name, "one.mov");
  assert.equal(rpcs.at(-1).args.p_cover_file.name, "cover.png");
  const saved = JSON.parse(storage.getItem("send"));
  assert.equal(saved.prefix, "intake/" + saved.id);
  assert.equal(saved.token.length, 64);
  assert.ok(saved.done.length >= 1);
});

test("a same-tab retry never sends ref_username in p_details", async () => {
  const allowed = [
    "package", "buyer_name", "buyer_email", "buyer_phone", "player_name", "grad_year",
    "position", "school", "team", "location", "height", "weight", "player_instagram",
    "stats", "clip_links", "notes", "parent_ok", "metrics", "additional_info", "source"
  ];
  assert.deepEqual(flow.SAVE_DETAIL_KEYS, allowed);
  const dirty = flow.saveDetailsFromRow({
    player_name: "Avery Cole",
    source: "order_form",
    ref_username: "coachlee",
    status: "done"
  });
  assert.equal(dirty.player_name, "Avery Cole");
  assert.equal(dirty.source, "order_form");
  assert.equal(Object.prototype.hasOwnProperty.call(dirty, "ref_username"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(dirty, "status"), false);

  const sb = fakeSb();
  const storage = memStorage();
  const withRef = Object.assign({}, row, { source: "order_form", ref_username: "coachlee" });
  await flow.submitIntake({
    sb, storage, sessionKey: "send",
    row: withRef,
    coverFile: file("cover.png", 100),
    clips: [{ file: file("one.mov", 200), n: 1 }],
    putFile: async () => { throw new Error("the connection dropped"); }
  }).catch(() => {});
  const insert = sb.calls.find(c => c.op === "insert");
  assert.equal(insert.row.ref_username, "coachlee");

  const retrySb = fakeSb();
  await flow.submitIntake({
    sb: retrySb, storage, sessionKey: "send",
    row: withRef,
    coverFile: file("cover.png", 100),
    clips: [{ file: file("one.mov", 200), n: 1 }],
    putFile: async () => {}
  });
  const resume = retrySb.calls.find(c => c.op === "rpc" && c.args.p_details);
  assert.ok(resume, "retry updates details on the existing row");
  assert.equal(resume.args.p_details.player_name, "Avery Cole");
  assert.equal(resume.args.p_details.source, "order_form");
  assert.equal(Object.prototype.hasOwnProperty.call(resume.args.p_details, "ref_username"), false);
  for (const key of Object.keys(resume.args.p_details)) {
    assert.ok(allowed.includes(key), key);
  }
});

test("a retry reuses the row and folder and treats an already-stored file as success", async () => {
  const sb = fakeSb();
  const firstPrefix = "intake/00000000-0000-4000-8000-000000000001";
  const storage = memStorage({
    send: JSON.stringify({
      id: "00000000-0000-4000-8000-000000000001",
      token: "cd".repeat(32),
      prefix: firstPrefix,
      done: [firstPrefix + "/cover-cover.png"]
    })
  });
  const puts = [];
  await flow.submitIntake({
    sb, storage, sessionKey: "send",
    row: Object.assign({}, row, { additional_info: "Updated extra info" }),
    coverFile: file("cover.png", 100),
    clips: [{ file: file("one.mov", 200), n: 1 }],
    putFile: async (p, f) => {
      puts.push(f.name);
      if (f.name === "one.mov") {
        const err = new Error("The resource already exists");
        err.status = 409;
        throw err;
      }
    }
  });
  assert.deepEqual(puts, ["one.mov"], "the cover already in this folder is not sent again");
  assert.equal(sb.calls.filter(c => c.op === "insert").length, 0);
  assert.equal(sb.calls[0].op, "rpc");
  assert.equal(sb.calls[0].args.p_id, "00000000-0000-4000-8000-000000000001");
  assert.equal(sb.calls[0].args.p_details.additional_info, "Updated extra info");
  assert.equal(sb.calls.at(-1).args.p_upload_state, "complete");
  assert.equal(sb.calls.at(-1).args.p_files[0].path.startsWith(firstPrefix + "/"), true);
});

test("a stale session starts one new row instead of failing closed", async () => {
  const sb = fakeSb();
  let n = 0;
  sb.rpc = async (name, args) => {
    n += 1;
    sb.calls.push({ op: "rpc", name, args });
    if (n === 1) return { error: { message: "not allowed", code: "42501" } };
    return { error: null };
  };
  const storage = memStorage({
    send: JSON.stringify({
      id: "00000000-0000-4000-8000-000000000009",
      token: "ef".repeat(32),
      prefix: "intake/00000000-0000-4000-8000-000000000009",
      done: []
    })
  });
  await flow.submitIntake({
    sb, storage, sessionKey: "send", row,
    coverFile: file("cover.png", 10),
    clips: [],
    putFile: async () => {}
  });
  const inserts = sb.calls.filter(c => c.op === "insert");
  assert.equal(inserts.length, 1);
  assert.notEqual(inserts[0].row.id, "00000000-0000-4000-8000-000000000009");
});

test("a network error while resuming does not open a second folder", async () => {
  const sb = fakeSb();
  sb.rpc = async () => ({ error: { message: "Failed to fetch" } });
  const storage = memStorage({
    send: JSON.stringify({
      id: "00000000-0000-4000-8000-000000000004",
      token: "11".repeat(32),
      prefix: "intake/00000000-0000-4000-8000-000000000004",
      done: []
    })
  });
  await assert.rejects(() => flow.submitIntake({
    sb, storage, sessionKey: "send", row,
    coverFile: file("cover.png", 10), clips: [], putFile: async () => {}
  }), /Failed to fetch/);
  assert.equal(sb.calls.filter(c => c.op === "insert").length, 0);
  assert.equal(JSON.parse(storage.getItem("send")).id, "00000000-0000-4000-8000-000000000004");
});

test("typed fields survive a reload and file inputs are not stored", () => {
  const fields = [
    { name: "player_name", type: "text", value: "Avery Cole" },
    { name: "buyer_email", type: "email", value: "parent@example.com" },
    { name: "location", type: "text", value: "Marietta, GA" },
    { name: "parent_ok", type: "checkbox", checked: true },
    { name: "photo", type: "file", value: "secret.png" }
  ];
  const saved = flow.collectDraft(fields);
  assert.equal(saved.player_name, "Avery Cole");
  assert.equal(saved.buyer_email, "parent@example.com");
  assert.equal(saved.location, "Marietta, GA");
  assert.equal(saved.parent_ok, true);
  assert.equal(saved.photo, undefined);
  const blank = fields.map(f => Object.assign({}, f, { value: "", checked: false }));
  flow.applyDraft(blank, saved);
  assert.equal(blank[0].value, "Avery Cole");
  assert.equal(blank[1].value, "parent@example.com");
  assert.equal(blank[3].checked, true);
  assert.equal(blank[4].value, "");
  const storage = memStorage();
  const form = {
    querySelectorAll: () => blank,
    addEventListener() {}
  };
  const draft = flow.bindDraft(form, storage, "draft");
  draft.save();
  blank[0].value = "";
  draft.restore();
  assert.equal(blank[0].value, "Avery Cole");
});

test("closing the tab marks the open upload partial and does not send the form text", () => {
  const calls = [];
  flow.keepalivePartial({
    sbUrl: "https://example.test",
    apiKey: "public-anon-key",
    id: "00000000-0000-4000-8000-000000000001",
    token: "ab".repeat(32),
    fetchImpl: (url, init) => { calls.push({ url, init }); return Promise.resolve(); }
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.test/rest/v1/rpc/save_order_intake_upload");
  assert.equal(calls[0].init.keepalive, true);
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(Object.keys(body).sort(), ["p_id", "p_token", "p_upload_state"]);
  assert.equal(body.p_upload_state, "partial");
  assert.equal(JSON.stringify(body).includes("parent@"), false);
  assert.equal(JSON.stringify(body).includes("@"), false);
});

test("both upload pages use the shared flow and do not insert after the files", () => {
  const root = path.join(__dirname, "..");
  for (const rel of ["upload/upload.js", "recruiting/order-details.js"]) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.equal(src.includes('from("order_intake")'), false, rel);
    assert.equal(src.includes("submitIntake"), true, rel);
  }
  for (const rel of ["upload/index.html", "upload/pro/index.html", "order-details.html"]) {
    const html = fs.readFileSync(path.join(root, rel), "utf8");
    assert.match(html, /intake-flow\.js/);
    assert.match(html, /send\.js/);
  }
  const orderJs = fs.readFileSync(path.join(root, "recruiting/order-details.js"), "utf8");
  assert.match(orderJs, /PSR_UPLOAD\.putFile/);
  assert.equal(orderJs.includes('storage.from("order-uploads").upload'), false);
  const admin = fs.readFileSync(path.join(root, "admin.html"), "utf8");
  assert.match(admin, /Upload incomplete/);
  assert.match(admin, /Additional information/);
  assert.equal(admin.includes("upload_token_hash"), false);
});

test("playerSize turns the optional height and weight fields into saved strings", () => {
  const { playerSize } = require("../upload/intake-flow.js");
  assert.deepEqual(playerSize("6", "1", "175"), { height: "6'1\"", weight: "175" });
  assert.deepEqual(playerSize("5", "0", " 145 lbs"), { height: "5'0\"", weight: "145" });
  assert.deepEqual(playerSize("", "", ""), { height: null, weight: null });
  assert.deepEqual(playerSize(null, undefined, null), { height: null, weight: null });
  assert.equal(playerSize("6", "", "").field, "inches");
  assert.equal(playerSize("", "4", "").field, "feet");
  assert.equal(playerSize("6", "2", "abc").field, "weight");
  assert.equal(playerSize("", "", "60").field, "weight");
  assert.equal(playerSize("9", "1", "").field, "feet");
  for (const ok of [playerSize("7", "11", "400"), playerSize("4", "0", "70")]) {
    assert.ok(ok.height.length <= 20 && ok.weight.length <= 20);
  }
});

test("both upload pages ask for optional height and weight and send them", () => {
  const root = path.join(__dirname, "..");
  for (const rel of ["upload/index.html", "upload/pro/index.html"]) {
    const html = fs.readFileSync(path.join(root, rel), "utf8");
    assert.match(html, /name="height_ft"/, rel);
    assert.match(html, /name="height_in"/, rel);
    assert.match(html, /name="weight"/, rel);
    assert.match(html, /Height \(optional\)/, rel);
    assert.match(html, /Weight \(optional\)/, rel);
    assert.equal(/name="(height_ft|height_in|weight)"[^>]*required/.test(html), false, rel);
  }
  const src = fs.readFileSync(path.join(root, "upload/upload.js"), "utf8");
  assert.match(src, /playerSize\(v\("height_ft"\), v\("height_in"\), v\("weight"\)\)/);
  assert.match(src, /height: size\.height, weight: size\.weight/);
});

test("the Pro upload page saves an optional extra-clips Drive link in clip_links", () => {
  const root = path.join(__dirname, "..");
  const pro = fs.readFileSync(path.join(root, "upload/pro/index.html"), "utf8");
  const basic = fs.readFileSync(path.join(root, "upload/index.html"), "utf8");
  const src = fs.readFileSync(path.join(root, "upload/upload.js"), "utf8");
  assert.match(pro, /Have more than 8 clips\? Upload your best 8 here, then drop the rest in a Google Drive folder and paste the link below\./);
  assert.match(pro, /Google Drive link for extra clips \(optional\)/);
  assert.match(pro, /id="upExtraDrive"/);
  assert.match(pro, /id="upExtraDrive"[^>]*type="text"/);
  assert.match(pro, /Set the folder to 'Anyone with the link can view' so we can open it\./);
  assert.doesNotMatch(basic, /upExtraDrive|Google Drive link for extra clips|Have more than 8 clips/);
  assert.match(src, /looksLikeUrl/);
  assert.match(src, /joinClipLinks\(extraLink, backupLinks\)/);
  assert.match(src, /clip_links: links \|\| null/);
  assert.match(src, /clips\.length < MIN_CLIPS && !backupLinks/);
  assert.match(pro, /upload\/upload\.js\?v=15/);
  assert.match(basic, /upload\/upload\.js\?v=15/);
});

test("the Pro upload page shows all 8 clip slots up front and keeps Basic at 3", () => {
  const root = path.join(__dirname, "..");
  const pro = fs.readFileSync(path.join(root, "upload/pro/index.html"), "utf8");
  const basic = fs.readFileSync(path.join(root, "upload/index.html"), "utf8");
  for (let n = 1; n <= 8; n++) {
    assert.match(pro, new RegExp(`id="upSlot${n}"`), `Pro slot ${n}`);
    assert.doesNotMatch(pro, new RegExp(`id="upSlot${n}" hidden`), `Pro slot ${n} starts visible`);
  }
  assert.doesNotMatch(pro, /Add another clip|id="upAddClip"/);
  assert.match(pro, /data-min-clips="1"/);
  assert.match(pro, /data-max-clips="8"/);
  const slot8 = pro.indexOf('id="upSlot8"');
  const drive = pro.indexOf('id="upExtraDrive"');
  const count = pro.indexOf('id="upClipCount"');
  const backup = pro.indexOf('id="upLinks"');
  assert.ok(slot8 !== -1 && drive > slot8 && count > drive && backup > count);
  assert.equal((basic.match(/class="up-slot"/g) || []).length, 3);
  assert.doesNotMatch(basic, /Add another clip|id="upAddClip"|id="upSlot4"/);
  assert.match(basic, /data-min-clips="3"/);
});

test("a draft is kept on the device, expires after its age, and stops saving after a send", () => {
  const els = [
    { name: "player_name", type: "text", tagName: "INPUT", value: "" },
    { name: "package", type: "select-one", tagName: "SELECT", value: "basic" },
    { name: "parent_ok", type: "checkbox", tagName: "INPUT", checked: true },
    { name: "cover", type: "file", tagName: "INPUT", value: "" }
  ];
  const form = { querySelectorAll: () => els, addEventListener() {} };
  const storage = memStorage();
  const draft = flow.bindDraft(form, storage, "d", null, { maxAgeMs: 1000 });
  // A package picked from the menu or a ticked box alone is not saved as typed details.
  draft.save();
  assert.equal(storage.getItem("d"), null);
  els[0].value = "Avery Cole";
  draft.save();
  const saved = JSON.parse(storage.getItem("d"));
  assert.equal(saved.player_name, "Avery Cole");
  assert.equal(typeof saved._at, "number");
  els[0].value = "";
  assert.equal(draft.restore(), true);
  assert.equal(els[0].value, "Avery Cole");
  // An old draft is dropped instead of restored.
  storage.setItem("d", JSON.stringify(Object.assign({}, saved, { _at: Date.now() - 5000 })));
  els[0].value = "";
  assert.equal(draft.restore(), false);
  assert.equal(els[0].value, "");
  assert.equal(storage.getItem("d"), null);
  // After a successful send, closing the page can't write the draft back.
  els[0].value = "Avery Cole";
  draft.stop(); draft.clear(); draft.save();
  assert.equal(storage.getItem("d"), null);
});

test("autoSaveDraft saves as the buyer types and when the page is hidden", async () => {
  const handlers = {}, winHandlers = {}, docHandlers = {};
  const form = { addEventListener: (t, f) => { handlers[t] = f; } };
  const doc = { visibilityState: "visible", addEventListener: (t, f) => { docHandlers[t] = f; } };
  const win = { document: doc, addEventListener: (t, f) => { winHandlers[t] = f; } };
  let saves = 0;
  flow.autoSaveDraft(form, { save: () => { saves++; } }, win);
  handlers.input(); handlers.input(); handlers.change();
  await new Promise(r => setTimeout(r, 320));
  assert.equal(saves, 1);
  winHandlers.pagehide();
  assert.equal(saves, 2);
  doc.visibilityState = "hidden"; docHandlers.visibilitychange();
  assert.equal(saves, 3);
});

test("deviceStorage prefers localStorage and falls back when it can't be written", () => {
  const local = memStorage(), session = memStorage();
  assert.equal(flow.deviceStorage({ localStorage: local, sessionStorage: session }), local);
  const broken = { setItem() { throw new Error("quota"); }, getItem: () => null, removeItem() {} };
  assert.equal(flow.deviceStorage({ localStorage: broken, sessionStorage: session }), session);
  assert.ok(flow.DRAFT_MAX_AGE_MS >= 7 * 24 * 3600 * 1000);
});

test("a paid buyer has a way back to the order form that never goes through checkout", () => {
  const root = path.join(__dirname, "..");
  const order = fs.readFileSync(path.join(root, "order/index.html"), "utf8");
  assert.match(order, /location\.replace\("\/order-details\.html"/);
  assert.match(order, /noindex/);
  assert.doesNotMatch(order, /stripe\.com/);
  const details = fs.readFileSync(path.join(root, "order-details.html"), "utf8");
  assert.match(details, /href="\/order\/"/);
  const js = fs.readFileSync(path.join(root, "recruiting/order-details.js"), "utf8");
  assert.match(js, /markPaid\(/);
  assert.match(js, /deviceStorage\(window\)/);
  assert.match(js, /autoSaveDraft\(/);
  assert.match(js, /markPaidDone\(\)/);
  const shared = fs.readFileSync(path.join(root, "shared.js"), "utf8");
  assert.match(shared, /id="buyStepPaidGo"/);
  assert.match(fs.readFileSync(path.join(root, "index.html"), "utf8"), /href="\/order\/"/);
  const dirs = (fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8").match(/SITE_DIRS="([^"]+)"/) || [])[1] || "";
  assert.ok(dirs.split(/\s+/).includes("order"), "the deploy publishes /order/");
});

test("the order form takes clips one per slot, like the upload pages, with no link box", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "order-details.html"), "utf8");
  const clipInputs = html.match(/<input type="file"[^>]*id="odClip\d+"[^>]*>/g) || [];
  assert.equal(clipInputs.length, 15);
  clipInputs.forEach(i => assert.doesNotMatch(i, /\bmultiple\b/));
  assert.doesNotMatch(html, /name="clip_links"/);
  assert.doesNotMatch(html, /Or paste links/);
  assert.match(html, /id="odAddClip"/);
  assert.match(html, /upload\/upload\.css/);
  const js = fs.readFileSync(path.join(root, "recruiting/order-details.js"), "utf8");
  assert.match(js, /CLIP_CAP = \{ basic: 3, pro: 8, elite: 15/);
  assert.doesNotMatch(js, /odFiles|paste a link/);
  assert.match(html, /upload\/send\.js\?v=/);
  assert.match(js, /PSR_UPLOAD\.putFile/);
  assert.match(js, /50 \* 1024 \* 1024/);
});
