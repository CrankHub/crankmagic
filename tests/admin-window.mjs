/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   SETTINGS › ADMIN, AND THE INVITATION (ROB-724, Rob, 2026-12-27: "my admin settings would be within it and only visible to me";
   crankmagic-admin.js, crankmagic-sharing.js, cloud/sharing.mjs, cloud/access-invites.mjs). The Admin window it was is retired.

     1. The Menu has Admin, and Settings its Admin tab, for the owner and for nobody else: not a read administrator, not the
        invitation administrator, unless the account is the owner. Nobody else's page asks an Admin route anything.
     2. Release and health says what this copy is set up to do; the tab carries the 3D camera glance (kept on the device).
     3. Invite to CrankMagic: Invitee name and Invitee email, each a field under its label, Send and Cancel. Send adds the address to
        Cloudflare Access for staging and production, confirms each, and only then emails the invitation, as HTML.
        A refused Access sends nothing and says so. Cancel goes back a level.
     4. ROB-320 (Rob, 2026-10-30): after a send a pane says "Your email has been successfully sent" with one Confirm button; the owner
        chooses Game Theory Insider (AI) or General; anyone else signed in is offered Invite alone, as General (the server refuses AI
        to a non-owner). Invitations are recorded: tests/invitations.mjs, tests/invite-settings.mjs.

   Cloudflare's API and the mail provider are stood in for; the Worker's own code (cloud/sharing.mjs) answers the page.
   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/admin-window.mjs
*/
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";
import {social} from "../cloud/sharing.mjs";
import {createLibrary} from "../cloud/library.mjs";
import {fakeAccess, accessVars, NAMES} from "./helpers/fake-access.mjs";

const db = new DatabaseSync(":memory:"); db.exec("PRAGMA foreign_keys=ON");
for (const f of ["0001_accounts", "0002_ai", "0003_sharing", "0004_mail_retries", "0005_access_invites", "0011_invitations"]) db.exec(readFileSync(path.join(ROOT, "cloud/migrations", f + ".sql"), "utf8"));
const st = (sql, args = []) => ({bind: (...a) => st(sql, a), first: async () => db.prepare(sql).get(...args) || null, all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: Number(db.prepare(sql).run(...args).changes)}}), sync: () => ({meta: {changes: Number(db.prepare(sql).run(...args).changes)}})});
const D = {prepare: (s) => st(s), batch: async (a) => {db.exec("BEGIN"); try {const out = a.map((x) => x.sync()); db.exec("COMMIT"); return out;} catch (e) {db.exec("ROLLBACK"); throw e;}}};
const lib = createLibrary(D), rob = await lib.user("rob@example.com"), friend = await lib.user("friend@example.com");

/* Two Access applications, staging's and production's, and the three rule groups (ROB-440), as Rob set Access on Nov 4: each
   application's reusable Admin, Insiders and Invitees policies include their groups, and an invitation writes only the group. */
const apps = ["aaaaaaaa-0000-4000-8000-000000000001", "aaaaaaaa-0000-4000-8000-000000000002"];
const names = ["CrankMagic staging", "CrankMagic Accounts"], domains = ["staging.crankmagic.com", "crankmagic.com/api/*"];
const APPS = apps.map((id, i) => ({id, name: names[i], domain: domains[i]}));
const access = fakeAccess({apps: APPS, groups: {[NAMES.admin]: ["rob@example.com"], [NAMES.insiders]: ["seed@example.com"], [NAMES.invitees]: ["seed@example.com"]}});
const mail = [];
let refuse = false;
const fetchImpl = async (url, args) => {
  if (url === "https://api.resend.com/emails") {mail.push(JSON.parse(args.body)); return Response.json({id: "mail-" + mail.length});}
  access.refuse = refuse ? (p, init) => init.method === "PUT" : null;
  const answered = await access.fetch(url, args);
  if (!answered) throw Error("unexpected call " + url);
  return answered;
};
const env = {DB: D, INVITE_ADMIN_ID: String(rob.id), RESEND_API_KEY: "test-only", SHARING_ENABLED: "on", ...accessVars(APPS),
  INVITE_LINK_ORIGIN: "https://crankmagic.com", AI_EVERYONE: "on"};

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const {browser, base, stub, close} = await openBrowser({name: "admin-window", flag: "GEOMETRY_REQUIRED"});
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("<head>", '<head><meta name="crankmagic-accounts" content="on">');

async function signedIn(person, {width = 1400, height = 900, readAdmin = person.id === rob.id, group = readAdmin ? "owner" : "general"} = {}) {
  const context = await browser.newContext({viewport: {width, height}, serviceWorkers: "block"});
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [], adminReads = [];
  await page.addInitScript(()=>(globalThis.CrankFeatures||=[]).push(C=>{globalThis.__adminFixtureC=C;}));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/index.html*", (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route("**/api/me", (r) => r.fulfill({json: {email: person.email, head: null, admin: readAdmin, group}}));
  await page.route("**/api/admin**",r=>{const req=r.request(),p=new URL(req.url()).pathname;adminReads.push({path:p,method:req.method()});
    if(!readAdmin)return r.fulfill({status:403,json:{error:'Only the verified read administrator can open this page.'}});
    if(req.method()!=='GET')return r.fulfill({status:405,json:{error:'Administration is read-only.'}});
    return r.fulfill({json:{readOnly:true,invitationsEnabled:true,features:[{key:'AI_COACH',value:'on',defaultValue:'off',source:'Worker configuration'}],release:{commit:'0123456789abcdef',profile:'cloud-staging',date:'2026-12-26'}}});
  });
  await page.route("**/api/library", (r) => r.fulfill({status: 503, json: {error: "offline in this suite"}}));
  await page.route("**/version.json*", (r) => r.fulfill({json: {commit: "0123456789abcdef", profile: "cloud-staging"}}));
  await page.route("**/api/social/**", async (route) => {
    const r = route.request();
    try {
      const result = await social(new Request(r.url(), {method: r.method(), ...(r.postData() ? {body: r.postData(), headers: {"content-type": "application/json"}} : {})}), env, person, {fetchImpl});
      await route.fulfill({json: result});
    } catch (e) {await route.fulfill({status: e.status || 500, json: {error: e.message}});}
  });
  await page.goto(base + "/index.html#decks");
  await page.waitForFunction(() => globalThis.__adminFixtureC?.adminReady && globalThis.__adminFixtureC?.sharingReady, null, {timeout: 30000});
  await page.evaluate(async()=>{await Promise.all([__adminFixtureC.adminReady,__adminFixtureC.sharingReady]);});
  page.on("request", (q) => {if (new URL(q.url()).pathname === "/api/social/admin") adminReads.push({path: "/api/social/admin", method: q.method()});});
  return {page, context, errors, adminReads};
}
const openMenu = async (page) => {await page.locator("#cm-user-functions").click(); await page.locator("#cm-user-menu:popover-open").waitFor();};
const shots = process.env.UAT_SHOTS;
const shot = async (page, name) => {if (shots) await page.screenshot({path: path.join(shots, `admin-${name}.png`)});};
const box = (page, sel) => page.locator(sel).first().evaluate((el) => {const b = el.getBoundingClientRect(); return {l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width};});

try {
  /* ---- 1. Nobody else sees Admin, and the Worker refuses them anyway ---- */
  {
    const {page, context, errors, adminReads} = await signedIn(friend);
    await openMenu(page);
    eq(await page.locator("#cm-user-menu [data-action=open-admin]").count(), 0, "a player who is not the administrator has no Admin in the Menu");
    eq(await page.locator("#cm-user-menu [data-action=open-settings]").count(), 1, "and keeps the shared menu’s one door to Settings");
    /* ROB-320: anyone signed in may invite, so they are offered Invite alone: no Admin, no choice of group (General, no AI). It is in Settings › Account (ROB-724). */
    await page.locator("#cm-user-menu [data-action=open-settings]").click();
    await page.locator("#cm-dialog [role=tab][data-tab=account]").click();
    eq(await page.locator("#cm-dialog [data-action=invite-crankmagic]").count(), 1, "but anyone signed in may invite, and Settings › Account offers it");
    await page.locator("#cm-dialog [data-action=invite-crankmagic]").click();
    const invite = page.locator("#cm-dialog[open]");
    await invite.locator("[data-admin-share]").waitFor();
    eq([(await invite.locator("#cm-set-pane-title").textContent()).trim(), await invite.locator("[role=tab][data-tab=admin]").count(), await invite.locator("[name=group]").count(), (await invite.locator("[data-invite-group]").textContent()).trim()],
      ["Invite someone", 0, 0, "General · the full app, no AI"], "a pane of its own: no Admin tab beside it, no group to choose, and it says General with no AI");
    await invite.getByLabel("Invitee name").fill("Kay Friend"); await invite.getByLabel("Invitee email").fill("kay@example.com");
    await invite.getByRole("button", {name: "Send", exact: true}).click();
    await page.waitForFunction(() => document.querySelector("#cm-set-pane-title")?.textContent.trim() === "Invitation sent", null, {timeout: 10000});
    eq({...db.prepare("SELECT grp, status FROM invitations WHERE invitee_email = 'kay@example.com'").get()}, {grp: "general", status: "admitted"}, "and what they send is a General invitation, recorded");
    eq(db.prepare("SELECT count(*) AS n FROM ai_allowlist WHERE email = 'kay@example.com'").get().n, 0, "with no AI");
    mail.length = 0;
    eq(adminReads, [], "their page asks no Admin route anything");
    eq(await page.evaluate(async () => (await fetch("/api/social/admin")).status), 403, "and the Worker refuses Admin to them");
    eq(errors, [], `no page error (${errors.join(" | ")})`);
    await context.close();
  }

  /* ---- 2. The owner: the Admin tab of Settings ---- */
  {
    const {page, context, errors} = await signedIn(rob);
    await openMenu(page);
    await shot(page, "menu-1400");
    const admin = page.locator("#cm-user-menu [data-action=open-admin]");
    eq(await page.locator("#cm-user-menu").getByRole("link", {name: "Admin", exact: true}).count(), 1, "the owner's Menu has Admin, once, by that name");
    await admin.click();
    const dialog = page.locator("#cm-dialog[open].cm-set-dialog"), panel = dialog.locator("[data-tab-panel=admin]"), back = () => panel.locator(".cm-set-crumb button").first().click();
    await panel.locator("#cm-set-admin-people").waitFor();
    eq([(await dialog.locator("#cm-dialog-title").textContent()).trim(), await dialog.locator("[role=tab][aria-selected=true]").getAttribute("data-tab"), await dialog.locator("[role=tab]").last().getAttribute("data-tab")], ["Settings", "admin", "admin"], "it opens Settings on its Admin tab, the last of the sections");
    eq(await panel.locator(".cm-set-nav .cm-set-name").allInnerTexts(), ["People and invites", "Invite to CrankMagic", "AI model", "AI spend", "AI-only game", "Feature switches", "Release and health"], "every section of the Admin page is a row of it");
    ok(/Only you see this tab/.test(await panel.innerText()), "and it says only the owner sees it");
    const nav = await box(page, "#cm-dialog .cm-tabbed-nav"), panels = await box(page, "#cm-dialog .cm-tabbed-panels"), win = await box(page, "#cm-dialog");
    ok(nav.r <= panels.l && panels.r >= win.r - 40, `the tabs stand at the left and the section uses the rest of the window (${JSON.stringify({nav, panels, win})})`);
    await panel.locator("#cm-set-admin-people").filter({hasText: /\d+ invited · \d+ admitted/}).waitFor();
    ok(true, "People and invites says how many were invited and admitted");
    await panel.locator("#cm-set-admin-health").click();
    await panel.getByText("What is set up").waitFor();
    const general = await panel.innerText();
    for (const [what, re] of [["the build", /0123456789abcdef/], ["the profile", /cloud-staging/], ["the build date", /Dec 26, 2026/], ["the address", /Address\s+\S+/], ["email ready", /Invitation email\s+✓ Ready/],
      ["both sign-ins", /Cloudflare Access\s+✓ Ready · 2 sign-ins/], ["the link's site", /https:\/\/crankmagic\.com/], ["AI for everyone signed in", /Everyone signed in/]])
      ok(re.test(general), `Release and health shows ${what}`);
    ok(!/test-only/.test(general), "and never a secret");
    await shot(page, "health-1400");
    await back();
    const look = panel.locator("#cm-set-look");
    eq([await look.getAttribute("min"), await look.getAttribute("max"), await look.inputValue()], ["0", "100", "50"], "the tab carries the 3D camera glance, a slider from 0% to 100%, at the 50% default");
    await look.fill("30");
    eq(await page.evaluate(() => localStorage.getItem("cm-look-strength")), null, "nothing is kept before Save");
    await dialog.getByRole("button", {name: "Save", exact: true}).click();
    await page.waitForFunction(() => localStorage.getItem("cm-look-strength") === "0.3");
    ok(true, "and Save keeps it on this device");

    /* ---- 3. The invitation ---- */
    const invite = async () => {
      await page.evaluate(() => {__adminFixtureC.openSettings({tab: "admin"});});
      await panel.locator("#cm-set-admin-invite").click();
      await dialog.locator("[data-admin-share]").waitFor();
    };
    await invite();
    const name = dialog.getByLabel("Invitee name"), email = dialog.getByLabel("Invitee email");
    ok(await name.isVisible() && await email.isVisible(), "Invite to CrankMagic has Invitee name and Invitee email");
    const [nl, ni] = [await box(page, "#cm-dialog .cm-admin-form label:nth-of-type(1)"), await box(page, "#cm-dialog [name=name]")];
    ok(ni.t > nl.t, "each field sits under its label");
    eq(await dialog.locator(".cm-admin-form .cm-form-footer button").evaluateAll((els) => els.map((el) => el.textContent.trim())), ["Cancel", "Send"], "with Cancel and Send");
    /* refused by Access: nothing is emailed, and the window says so */
    refuse = true;
    await name.fill("Sam Player"); await email.fill("sam@example.com");
    await dialog.getByRole("button", {name: "Send", exact: true}).click();
    await dialog.locator("[data-admin-steps] [data-state=fail]").first().waitFor();
    const refused = await dialog.locator("[data-admin-steps]").innerText();
    ok(/Access did not admit this address/.test(refused) && /No email was sent/.test(refused), `a refusal says so, and sends nothing (${refused.replace(/\n/g, " | ")})`);
    eq(mail.length, 0, "no email went");
    await shot(page, "share-refused-1400");
    refuse = false;
    await dialog.getByRole("button", {name: "Send", exact: true}).click();
    await page.waitForFunction(() => document.querySelector("#cm-set-pane-title")?.textContent.trim() === "Invitation sent", null, {timeout: 10000});
    /* ROB-320 (Rob, 2026-10-30): after a send the window closes and a dialog confirms it, with one Confirm button; nobody presses Cancel. */
    const confirmation = page.locator("#cm-dialog[open]");
    eq(await confirmation.locator("[data-admin-share]").count(), 0, "after a send the form is gone");
    eq((await confirmation.locator("[data-invite-confirmation]").textContent()).trim(), "Your email has been successfully sent", "and the dialog says the email was sent");
    eq(await confirmation.locator(".cm-form-footer button").evaluateAll((els) => els.map((el) => el.textContent.trim())), ["Confirm"], "with one Confirm button");
    eq([access.members(NAMES.insiders).includes("sam@example.com"), access.writes.every((w) => w.kind === "group")], [true, true],
      "the owner's invitation (Game Theory Insider by default) puts the address in that rule group, which staging and production both admit; no policy is written");
    eq(mail.length, 1, "one email");
    await shot(page, "share-sent-1400");
    ok(mail[0].html.includes("Hi Sam Player,") && mail[0].html.includes("https://crankmagic.com/api/auth/login?to=%23welcome") && mail[0].text.includes("Hi Sam Player,"), "an HTML invitation with its text twin and the sign-in link");
    eq({...db.prepare("SELECT grp, status, inviter_email AS by FROM invitations WHERE invitee_email = 'sam@example.com'").get()}, {grp: "insider", status: "admitted", by: "rob@example.com"}, "the invitation is recorded: the owner's, as a Game Theory Insider");
    await confirmation.getByRole("button", {name: "Confirm", exact: true}).click();
    await page.waitForFunction(() => !document.querySelector("[data-invite-confirmation]"));
    ok(true, "Confirm closes it");
    /* Cancel goes back; the group is the owner's to choose */
    await invite();
    eq(await dialog.getByLabel("Group").locator("option").allInnerTexts(), ["Game Theory Insider · AI", "General · no AI"], "the owner chooses Game Theory Insider (AI) or General");
    await dialog.getByRole("button", {name: "Cancel", exact: true}).click();
    await page.waitForFunction(() => !document.querySelector("[data-admin-share]"));
    eq(mail.length, 1, "Cancel leaves the form and sends nothing");
    eq(errors, [], `no page error (${errors.join(" | ")})`);
    await context.close();
  }

  /* Admin is the OWNER's (ROB-724). The two other verified roles keep what the server gives them, and see no Admin. */
  for(const role of [{name:'a read administrator who is not the owner',person:friend,readAdmin:true},{name:'the invitation administrator who is not the owner',person:rob,readAdmin:false}]){
    const {page,context,errors,adminReads}=await signedIn(role.person,{readAdmin:role.readAdmin,group:'insider'});
    await openMenu(page);
    eq(await page.locator('#cm-user-menu [data-action=open-admin]').count(),0,role.name+': no Admin in the Menu');
    eq(await page.locator('#cm-user-menu [data-action=invite-crankmagic]').count(),0,'invitations are in Settings rather than a duplicate account-menu action');
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{location.hash='#admin?section=features';});
    await page.locator('#cm-notice').filter({hasText:'This account cannot open Admin.'}).waitFor();
    const dialog=page.locator('#cm-dialog[open].cm-set-dialog');
    eq(await page.locator('#cm-dialog [data-tab=admin],#cm-dialog [data-tab-panel=admin],[id^=cm-set-admin]').count(),0,role.name+': #admin opens Settings with no Admin tab or markup');
    await page.evaluate(()=>{__adminFixtureC.openAdminPane('features');});
    eq(await page.locator('.cm-admin-pane').count(),0,role.name+': nor does asking for a pane draw one');
    eq(adminReads,[],role.name+': the page asked no Admin route anything');
    if(role.readAdmin)eq(await page.evaluate(async()=> (await fetch('/api/social/admin')).status),403,'read-admin alone does not gain the invitation owner’s social Admin endpoint');
    else eq(await page.evaluate(async()=> (await fetch('/api/admin/features')).status),403,'an invitation owner without read-admin does not acquire read-only operational access');
    await page.evaluate(()=>{__adminFixtureC.openSettings({tab:'account'});});
    await dialog.locator('[data-action=invite-crankmagic]').click();
    ok(await dialog.getByLabel('Invitee email').isVisible(),role.name+': the independently authorized invitation form remains usable, in Settings › Account');
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
    eq(errors,[],role.name+': no uncaught page errors');await context.close();
  }

  /* ---- On a phone: the sections first, then the tab, then the form; nothing sideways ---- */
  {
    const {page, context, errors} = await signedIn(rob, {width: 390, height: 760});
    await openMenu(page);
    await page.locator("#cm-user-menu [data-action=open-admin]").click();
    await page.locator("#cm-set-admin-invite").click();
    await page.locator("#cm-dialog [data-admin-share]").waitFor();
    const fit = await page.evaluate(() => {const d = document.getElementById("cm-dialog").getBoundingClientRect(), p = document.querySelector("#cm-dialog .cm-tabbed-panels"); return d.right <= innerWidth && d.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth && p.scrollWidth <= p.clientWidth;});
    await shot(page, "share-390");
    ok(fit && !(await page.locator("#cm-dialog .cm-tabbed-nav").isVisible()), "390 wide: the form has the whole window, which fits");
    ok(await page.locator("#cm-dialog [name=email]").isVisible() && await page.getByRole("button", {name: "Send", exact: true}).isVisible(), "and its fields and Send are in view");
    eq(errors, [], `no page error (${errors.join(" | ")})`);
    await context.close();
  }
} finally {
  await close();
}
console.log(`admin-window: ${checks} checks passed -- Admin is a tab of Settings for the owner alone, with no markup and no request for anyone else; Release and health shows the setup; the 3D camera glance is kept on Save; an invitation admits to staging and production, confirms each, then emails HTML, and a refusal sends nothing; it fits a phone.`);
