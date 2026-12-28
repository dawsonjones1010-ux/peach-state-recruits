// Chunked uploads: in-app browsers use 1 MB pieces, extra retries, and a
// single POST fallback when TUS never leaves offset 0.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = fs.readFileSync(path.join(__dirname, "..", "upload/send.js"), "utf8");
const IG_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0";
const TIKTOK_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 musical_ly_32.0.0 TikTok";
const SAFARI_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

function videoFile(size, name) {
  return new File([Buffer.alloc(size, 7)], name || "clip.mov", { type: "video/quicktime" });
}

function loadUploader(userAgent, handler) {
  const log = [];
  class FakeXHR {
    constructor() {
      this.headers = {};
      this.upload = {};
      this.status = 0;
      this.response = "";
      this._headers = {};
    }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(k, v) { this.headers[k] = v; }
    getResponseHeader(name) {
      const key = Object.keys(this._headers).find(k => k.toLowerCase() === String(name).toLowerCase());
      return key ? this._headers[key] : null;
    }
    send(body) {
      const rec = { method: this.method, url: this.url, headers: Object.assign({}, this.headers), body, size: body && body.size || 0 };
      log.push(rec);
      Promise.resolve().then(async () => {
        const result = await handler(rec, log);
        if (!result || result.drop) {
          this.onerror();
          return;
        }
        this.status = result.status || 200;
        this.response = result.body || "";
        this._headers = result.headers || {};
        if (this.upload.onprogress && rec.size) {
          this.upload.onprogress({ lengthComputable: true, loaded: rec.size });
        }
        this.onload();
      });
    }
  }
  const sandbox = {
    navigator: { userAgent },
    XMLHttpRequest: FakeXHR,
    btoa: s => Buffer.from(s, "binary").toString("base64"),
    unescape,
    encodeURIComponent,
    setTimeout(fn, ms) {
      if (!ms || ms < 12000) { queueMicrotask(fn); return 0; }
      return setTimeout(fn, ms);
    },
    Promise, Error, Math, String, Number, Object, Array, parseInt, isNaN, Buffer
  };
  sandbox.window = sandbox;
  vm.runInNewContext(src, sandbox);
  return { api: sandbox.window.PSR_UPLOAD, log };
}

function tusOk(rec, state) {
  if (rec.method === "POST" && /\/upload\/resumable$/.test(rec.url)) {
    state.offset = 0;
    return { status: 201, headers: { Location: "https://example.test/storage/v1/upload/resumable/abc" } };
  }
  if (rec.method === "PATCH") {
    state.offset = Number(rec.headers["Upload-Offset"] || 0) + rec.size;
    return { status: 204, headers: { "Upload-Offset": String(state.offset) } };
  }
  if (rec.method === "HEAD") {
    return { status: 200, headers: { "Upload-Offset": String(state.offset || 0) } };
  }
  if (rec.method === "POST" && /\/storage\/v1\/object\//.test(rec.url)) {
    return { status: 200, body: "{}" };
  }
  return { status: 500, body: "{\"message\":\"unexpected\"}" };
}

test("Instagram and TikTok in-app browsers are detected and use 1 MB chunks", async () => {
  for (const ua of [IG_UA, TIKTOK_UA]) {
    const state = { offset: 0 };
    const { api, log } = loadUploader(ua, rec => tusOk(rec, state));
    assert.equal(api.inAppBrowser(), true, ua);
    assert.equal(api.chunkSize(), 1024 * 1024, ua);
    const file = videoFile(3 * 1024 * 1024);
    await api.putFile({
      sbUrl: "https://example.test", key: "anon", token: "anon",
      path: "intake/x/1-clip.mov", file
    });
    const patches = log.filter(r => r.method === "PATCH");
    assert.ok(patches.length >= 3, ua);
    assert.equal(patches[0].size, 1024 * 1024, ua);
    assert.equal(log.some(r => r.method === "POST" && /\/storage\/v1\/object\//.test(r.url)), false, ua);
  }
});

test("Safari keeps 4 MB chunks for large clips", async () => {
  const state = { offset: 0 };
  const { api, log } = loadUploader(SAFARI_UA, rec => tusOk(rec, state));
  assert.equal(api.inAppBrowser(), false);
  assert.equal(api.chunkSize(), 4 * 1024 * 1024);
  await api.putFile({
    sbUrl: "https://example.test", key: "anon", token: "anon",
    path: "intake/x/1-clip.mov", file: videoFile(5 * 1024 * 1024)
  });
  const patches = log.filter(r => r.method === "PATCH");
  assert.equal(patches[0].size, 4 * 1024 * 1024);
  assert.equal(patches[1].size, 1 * 1024 * 1024);
});

test("TUS retries a dropped chunk and still finishes", async () => {
  const state = { offset: 0, drops: 0 };
  const { api, log } = loadUploader(SAFARI_UA, rec => {
    if (rec.method === "PATCH" && state.drops < 2) {
      state.drops += 1;
      return { drop: true };
    }
    return tusOk(rec, state);
  });
  await api.putFile({
    sbUrl: "https://example.test", key: "anon", token: "anon",
    path: "intake/x/1-clip.mov", file: videoFile(5 * 1024 * 1024)
  });
  assert.equal(state.drops, 2);
  assert.ok(log.filter(r => r.method === "PATCH").length >= 3);
  assert.equal(log.some(r => /\/storage\/v1\/object\//.test(r.url)), false);
});

test("if TUS fails with offset still 0, upload falls back once to a direct POST", async () => {
  const { api, log } = loadUploader(IG_UA, rec => {
    if (rec.method === "POST" && /\/upload\/resumable$/.test(rec.url)) {
      return { status: 201, headers: { Location: "https://example.test/storage/v1/upload/resumable/abc" } };
    }
    if (rec.method === "PATCH" || rec.method === "HEAD") return { drop: true };
    if (rec.method === "POST" && /\/storage\/v1\/object\//.test(rec.url)) return { status: 200, body: "{}" };
    return { status: 500 };
  });
  await api.putFile({
    sbUrl: "https://example.test", key: "anon", token: "anon",
    path: "intake/x/1-clip.mov", file: videoFile(3 * 1024 * 1024)
  });
  const patches = log.filter(r => r.method === "PATCH");
  assert.equal(patches.length, 6, "in-app TUS tries a chunk up to 6 times");
  const posts = log.filter(r => r.method === "POST" && /\/storage\/v1\/object\/order-uploads\//.test(r.url));
  assert.equal(posts.length, 1);
});

test("a video that still fails in Instagram tells the buyer to open Safari or Chrome", async () => {
  const { api } = loadUploader(IG_UA, () => ({ drop: true }));
  await assert.rejects(
    () => api.putFile({
      sbUrl: "https://example.test", key: "anon", token: "anon",
      path: "intake/x/1-clip.mov", file: videoFile(3 * 1024 * 1024)
    }),
    err => {
      assert.match(err.message, /menu \(⋯\)/);
      assert.match(err.message, /Safari or Chrome/);
      assert.match(err.message, /Instagram DMs/);
      return true;
    }
  );
});

test("cover photos still upload with a direct POST", async () => {
  const { api, log } = loadUploader(IG_UA, rec => {
    if (rec.method === "POST" && /\/storage\/v1\/object\//.test(rec.url)) return { status: 200, body: "{}" };
    return { status: 500 };
  });
  const photo = new File([Buffer.alloc(1200, 3)], "cover.jpg", { type: "image/jpeg" });
  await api.putFile({
    sbUrl: "https://example.test", key: "anon", token: "anon",
    path: "intake/x/cover-photo.jpg", file: photo
  });
  assert.equal(log.length, 1);
  assert.equal(log[0].method, "POST");
  assert.match(log[0].url, /\/storage\/v1\/object\/order-uploads\//);
});
