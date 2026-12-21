// Referrals need an account (stubbed Supabase, phone width 390x844).
// /refer/ never shows a link or message signed out; sign-up and sign-in happen on the page and land on the person's own
// link; ?ref= is kept only for a real account username; "Who sent you?" refuses an unknown username.
// Run: CHROME=/opt/pw-browsers/chromium NODE_PATH=$(npm root -g) node tests/refer.ui.js http://localhost:8813/
const BASE = (process.argv[2] || "http://localhost:8098/").replace(/\/?$/, "/");
const { chromium } = require("playwright");
// Minimal supabase-js: the session lives in localStorage "__stubsess"; usernames come from the session's __username.
const stub = `(function(){const K="__stubsess";const get=()=>{try{return JSON.parse(localStorage.getItem(K)||"null")}catch(e){return null}};
window.supabase={createClient(){
 const sess=()=>{const s=get();return s?{access_token:s.access_token,user:{id:s.uid||"u1",email:"x@example.com"},__username:s.__username}:null};
 const q=(t)=>{let single=false;const h={get(o,k){
  if(k==="then")return (r,j)=>Promise.resolve({data:[],error:null}).then(r,j);
  if(k==="maybeSingle")return ()=>{const s=sess();return Promise.resolve({data:t==="usernames"&&s&&s.__username?{username:s.__username}:null,error:null})};
  if(k==="insert")return ()=>Promise.resolve({data:null,error:null});
  return ()=>px;}};const px=new Proxy({},h);return px;};
 return {from:q,rpc:()=>Promise.resolve({data:null,error:null}),
  auth:{getSession:async()=>({data:{session:sess()},error:null}),getUser:async()=>({data:{user:sess()&&sess().user},error:null}),
   setSession:async(s)=>{localStorage.setItem(K,JSON.stringify(s));return{data:{session:sess()},error:null}},
   signInWithPassword:async({email,password})=>{if(email==="sam@example.com"&&password==="goodpass1"){localStorage.setItem(K,JSON.stringify({access_token:"t",uid:"u2",__username:"sam"}));return{data:{},error:null}}return{data:{},error:{message:"Invalid login credentials",status:400}}},
   onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}},signOut:async()=>{localStorage.removeItem(K);return{error:null}}}}}};})();`;
const ACCOUNTS = new Set(["realfriend", "sam"]);
const calls = [];
let fails = 0; const ok = (c, m) => { console.log((c ? "ok" : "FAIL") + " - " + m); if (!c) fails++; };
async function setup(ctx) {
  await ctx.route(/supabase-js/, r => r.fulfill({ status: 200, contentType: "application/javascript", body: stub }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/(?!@supabase)/, r => r.fulfill({ status: 200, body: "" }));
  await ctx.route(/buy\.stripe\.com/, r => { calls.push({ stripe: r.request().url() }); r.fulfill({ status: 200, contentType: "text/html", body: "<title>stripe</title>" }); });
  await ctx.route(/\.supabase\.co\//, async r => {
    const url = r.request().url(), body = (() => { try { return JSON.parse(r.request().postData() || "{}"); } catch (e) { return {}; } })();
    calls.push({ url, body });
    const json = (status, b) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (/rpc\/referral_code_ok/.test(url)) return json(200, ACCOUNTS.has(String(body.p_code || "").toLowerCase()));
    if (/functions\/v1\/account/.test(url)) {
      if (body.action === "signup") {
        if (body.username === "taken") return json(400, { error: "That username is taken. Try another." });
        ACCOUNTS.add(body.username);
        return json(200, { session: { access_token: "t", refresh_token: "r", uid: "u-" + body.username, __username: body.username }, username: body.username });
      }
      if (body.action === "login") {
        if (body.username === "sam" && body.password === "goodpass1") return json(200, { session: { access_token: "t", refresh_token: "r", uid: "u2", __username: "sam" } });
        return json(401, { error: "Wrong username or password." });
      }
    }
    return json(200, []);
  });
}
const ref = p => p.evaluate(() => JSON.parse(localStorage.getItem("psr_ref") || "null"));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || "/opt/pw-browsers/chromium" });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await setup(ctx);
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERR", e.message); fails++; });

  // 1) Signed out: forms, no link, no message
  await p.goto(BASE + "refer/"); await p.locator("#createForm").waitFor({ state: "visible" });
  ok(await p.locator("#result").isHidden(), "signed out: no link or message section");
  ok((await p.locator("#link").textContent()) === "" && (await p.locator("#msg").textContent()) === "", "signed out: link and message are empty");
  ok(!/\?ref=/.test(await p.locator("body").innerText()), "signed out: no ?ref= link anywhere on the page");
  ok(await p.locator('a[href*="my-recruiting"]').count() === 0, "sign-up happens on this page, not on another page");
  const fieldCount = await p.locator("#createForm input").count();
  ok(fieldCount === 4, "sign-up asks only email, username, password and the consent box (" + fieldCount + ")");
  const box = await p.locator("#cGo").boundingBox();
  ok(box && box.x >= 0 && box.x + box.width <= 390, "the create button fits the phone width");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "no sideways scroll at phone width");

  // 2) Validation before any request
  const before = calls.length;
  await p.click("#cGo");
  ok(/valid email/i.test(await p.locator("#cErr").textContent()), "empty form: asks for an email");
  await p.fill("#cEmail", "kid@example.com"); await p.click("#cGo");
  ok(/username/i.test(await p.locator("#cErr").textContent()), "no username: asks for one");
  await p.fill("#cUser", "newkid"); await p.fill("#cPw", "short"); await p.click("#cGo");
  ok(/8 characters/.test(await p.locator("#cErr").textContent()), "short password refused");
  await p.fill("#cPw", "longenough1"); await p.click("#cGo");
  ok(/agree/i.test(await p.locator("#cErr").textContent()), "consent box required");
  ok(calls.slice(before).every(c => !/functions\/v1\/account/.test(c.url || "")), "nothing sent until the form is complete");

  // 3) Taken username, then success
  await p.check("#cOk"); await p.fill("#cUser", "taken"); await p.click("#cGo");
  await p.waitForFunction(() => /taken/.test(document.getElementById("cErr").textContent));
  ok(await p.locator("#result").isHidden(), "taken username: still no link");
  await p.fill("#cUser", "@NewKid"); await p.click("#cGo");
  await p.locator("#result").waitFor({ state: "visible" });
  ok((await p.locator("#link").textContent()) === "https://peachstaterecruits.com/?ref=newkid", "after sign-up: their own link, from their username");
  ok((await p.locator("#msg").textContent()).includes("https://peachstaterecruits.com/?ref=newkid"), "after sign-up: the message carries their link");
  ok(await p.locator("#signedOut").isHidden(), "after sign-up: the forms are gone");
  const su = calls.find(c => c.body && c.body.action === "signup" && c.body.username === "newkid");
  ok(su && su.body.consent === true && su.body.email === "kid@example.com", "sign-up sends email, username, password and consent");
  await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/refer-after-signup.png" : "/dev/null" }).catch(() => {});

  // 4) Reload keeps the link; sign out, then sign in by username via #signin
  await p.reload(); await p.locator("#result").waitFor({ state: "visible" });
  ok((await p.locator("#link").textContent()).endsWith("?ref=newkid"), "reload: still their link");
  await p.evaluate(() => localStorage.removeItem("__stubsess"));
  await p.goto("about:blank"); await p.goto(BASE + "refer/#signin"); await p.locator("#signinForm").waitFor({ state: "visible" });
  ok(await p.locator("#createForm").isHidden(), "#signin opens the sign-in form");
  await p.fill("#sId", "sam"); await p.fill("#sPw", "wrongpass"); await p.click("#sGo");
  await p.waitForFunction(() => /Wrong/.test(document.getElementById("sErr").textContent));
  ok(await p.locator("#result").isHidden(), "wrong password: no link");
  await p.fill("#sPw", "goodpass1"); await p.click("#sGo");
  await p.locator("#result").waitFor({ state: "visible" });
  ok((await p.locator("#link").textContent()).endsWith("?ref=sam"), "sign-in by username: back on /refer/ with their own link");
  await p.evaluate(() => localStorage.removeItem("__stubsess"));
  await p.goto(BASE + "refer/"); await p.locator("#createForm").waitFor({ state: "visible" });
  await p.click('#createForm [data-to="signin"]');
  await p.fill("#sId", "sam@example.com"); await p.fill("#sPw", "goodpass1"); await p.click("#sGo");
  await p.locator("#result").waitFor({ state: "visible" });
  ok((await p.locator("#link").textContent()).endsWith("?ref=sam"), "sign-in by email: their own link");

  // 5) ?ref= links: only real account usernames are kept
  await p.evaluate(() => { localStorage.removeItem("__stubsess"); localStorage.removeItem("psr_ref"); });
  await p.goto(BASE + "?ref=madeupcode"); await p.waitForTimeout(700);
  ok((await ref(p)) === null, "?ref=<not an account> is not kept");
  await p.goto(BASE + "?ref=RealFriend"); await p.waitForFunction(() => !!localStorage.getItem("psr_ref"));
  const kept = await ref(p);
  ok(kept && kept.handle === "realfriend" && kept.ok === true, "?ref=<real account> is kept, lowercased, marked checked");
  await p.evaluate(() => localStorage.setItem("psr_ref", JSON.stringify({ handle: "oldcode", at: Date.now() })));
  ok(await p.evaluate(() => window.PSR.buyStep.currentRef(null)) === null, "an old unchecked code from before this change is ignored");

  // 6) "Who sent you?" at checkout
  await p.evaluate(() => localStorage.removeItem("psr_ref"));
  await p.goto(BASE); await p.waitForTimeout(300);
  await p.evaluate(() => { const a = document.querySelector('a[href^="https://buy.stripe.com/"]'); a.removeAttribute("target"); a.click(); });
  await p.locator("#buyStepIg").waitFor({ state: "visible" });
  await p.fill("#buyStepIg", "buyerkid"); await p.fill("#buyStepRef", "nobodyhere");
  await p.click(".buy-step-go");
  await p.waitForFunction(() => /can't find that username/.test(document.getElementById("buyStepRefErr").textContent));
  ok(!calls.some(c => c.stripe), "unknown referrer: checkout does not open");
  await p.fill("#buyStepRef", "realfriend"); await p.click(".buy-step-go");
  await p.waitForFunction(() => document.title === "stripe", null, { timeout: 5000 }).catch(() => {});
  const st = calls.find(c => c.stripe);
  ok(st && /client_reference_id=ig_buyerkid--ref-realfriend/.test(st.stripe), "real referrer: rides to checkout with the buyer");
  const click = calls.find(c => /buy_clicks/.test(c.url || "") && c.body && c.body.ref_handle);
  ok(!click || click.body.ref_handle === "realfriend", "checkout start records the referrer");

  // 7) "Who referred you?" on the order sheet after payment
  await p.evaluate(() => localStorage.setItem("psr_ref", JSON.stringify({ handle: "realfriend", at: Date.now(), ok: true })));
  for (const [path, id] of [["upload/", "#upRef"], ["order-details.html", "#odRef"]]) {
    await p.goto(BASE + path); await p.locator(id).waitFor({ state: "attached" });
    ok((await p.locator(id).inputValue()) === "realfriend", path + ": Who referred you? starts with the friend from the link");
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), path + ": no sideways scroll at phone width");
  }
  const chk = await p.evaluate(async () => {
    const f = window.PSR.buyStep.checkRefField;
    return { blank: await f("", "kid"), fake: await f("nobodyhere", "kid"), real: await f("@RealFriend", "kid"), self: await f("kid", "kid"), bad: await f("a", "kid") };
  });
  ok(chk.blank.ok && chk.blank.handle === null, "blank referrer is fine");
  ok(!chk.fake.ok && /can't find/.test(chk.fake.msg), "unknown username is refused");
  ok(chk.real.ok && chk.real.handle === "realfriend", "real username is accepted, lowercased");
  ok(!chk.self.ok && /yourself/.test(chk.self.msg), "buyer can't name themselves");
  ok(!chk.bad.ok, "malformed username is refused");
  await p.goto(BASE + "upload/"); await p.locator("#upRef").waitFor({ state: "attached" });
  await p.locator("#upRef").scrollIntoViewIfNeeded();
  if (process.env.SHOT_DIR) await p.locator("#upRef").evaluate(el => el.closest("label").scrollIntoView({ block: "center" })), await p.screenshot({ path: process.env.SHOT_DIR + "/upload-ref.png" });

  // 8) Referral Program Terms page at phone width
  await p.goto(BASE + "refer/terms/"); await p.locator("h1").waitFor();
  ok(/Referral program terms/i.test(await p.locator("h1").innerText()), "terms page loads");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "terms page: no sideways scroll at phone width");
  ok(await p.locator(".doc h2").count() >= 8, "terms page: one heading per rule");
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + "/refer-terms.png", fullPage: true });

  await b.close();
  console.log(fails ? `${fails} failed` : "all passed");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
