// Clicks through the main journeys in a real browser, as real people would.
// Needs a server with fresh sample data: SC_LOCAL=1 SC_DEMO=1 SC_DATA_DIR=<empty folder> npx next start -p 3200, then BASE=http://localhost:3200 node scripts/journeys.mts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { browserChannel } from "./browser-channel.mts";

const base = process.env.BASE ?? "http://localhost:3200";
const browser = await chromium.launch({ channel: browserChannel() });
const problems: string[] = [];
async function as(name: string | null) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: "reduce" })).newPage();
  page.on("pageerror", e => problems.push(`${name}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error" && m.text().includes("Content Security Policy")) problems.push(`${name}: ${m.text().slice(0, 200)}`); });
  if (name) {
    await page.goto(base + "/signin");
    await page.getByRole("button", { name: `Use ${name}` }).click();
    await page.waitForURL(base + "/");
  }
  return page;
}
/** A date that many days ahead, so these journeys keep working next year. */
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const sees = (p: Page, text: string | RegExp) => p.getByText(text).first().waitFor({ timeout: 8000 });
/** Says yes in the app's own "are you sure?" sheet. */
const sure = (p: Page) => p.getByRole("alertdialog").getByRole("button").first().click();
const PASS_CODE = /^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{2}$/;
/** What an authenticator app shows for a setup key. */
const appCode = (key: string) => {
  const bits = [...key.replace(/\s/g, "")].map(c => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join(""), count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac("sha1", Buffer.from(bits.match(/.{8}/g)!.map(b => parseInt(b, 2)))).update(count).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
};
/** ONLY=audition runs only the journeys with that word in their name. */
const step = async (name: string, fn: () => Promise<void>) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n     " + String(e).split("\n").slice(0, 4).join("\n     ")); process.exitCode = 1; } };

await Promise.all([
  step("a new student finishes the first-day guide, and Home stops showing it", async () => {
    const p = await as("Farhan Khan");
    await p.getByRole("button", { name: "Thank you" }).click(); // Today is their made-up birthday
    await p.getByRole("link", { name: /Start here|Finish setting up/ }).click();
    await p.waitForURL(/start/);
    for (let i = 0; i < 6; i++) {
      const title = await p.locator("h1").innerText();
      if (title === "You are all set") break;
      if (/like/.test(title)) { await p.getByText("Music", { exact: true }).click(); await p.getByRole("button", { name: "Save and go on" }).click(); }
      else if (/home/.test(title)) { await p.getByLabel("City or town").fill("Kanpur"); await p.getByRole("button", { name: "Save and go on" }).click(); }
      else if (/clubs/.test(title)) { await p.getByRole("checkbox").first().check(); await p.getByRole("button", { name: "Save and go on" }).click(); }
      else if (/hostel/.test(title)) await p.getByRole("button", { name: "I don't live in a hostel" }).click();
      else { await p.getByRole("button", { name: "Open the chat" }).click(); await p.waitForURL(/chat\/class-/); await p.goto(base + "/start"); }
      await p.waitForFunction(t => document.querySelector("h1")?.textContent !== t, title);
    }
    await sees(p, "You are all set");
    await p.goto(base + "/");
    assert.equal(await p.getByRole("link", { name: /Start here|Finish setting up/ }).count(), 0);
  }),
  step("a student asks for a missing paper and a senior of the course is told", async () => {
    const p = await as("Arjun Verma"), senior = await as("Kavya Nair");
    await p.goto(base + "/study/wanted?branch=ECE&semester=1");
    const first = p.getByRole("link").filter({ has: p.locator("span.hint") }).and(p.locator("a[href*='&q=']")).first(), name = (await first.locator("span").first().innerText()).trim();
    await first.click();
    await p.getByRole("button", { name: "Ask for it" }).click();
    await sees(p, "You asked for");
    await senior.goto(base + "/notifications");
    await senior.getByRole("link", { name: /Juniors of your course/ }).click();
    await sees(senior, "You may have these");
    assert.equal(await senior.getByText("Arjun").count(), 0);
    await senior.getByRole("link", { name: `I have it : ${name}` }).click();
    await senior.waitForURL(/study\/upload/);
    await sees(senior, name);
    await p.getByRole("button", { name: `Take it back : ${name}` }).click();
    await p.getByRole("button", { name: `Take it back : ${name}` }).waitFor({ state: "detached" });
  }),
  step("a senior shares a placement, a junior finds it, and an outsider can't", async () => {
    const senior = await as("Karan Singh"), junior = await as("Arjun Verma"), out = await as(null);
    await senior.goto(base + "/placements?show=seniors");
    await senior.getByRole("link", { name: "Share yours" }).click();
    await senior.getByLabel("Company").fill("Journey Motors");
    await senior.getByLabel("Your role").fill("Design engineer");
    await senior.getByLabel(/Package in lakh/).fill("lots");
    await senior.getByRole("button", { name: "Share it" }).click();
    await sees(senior, /such as 6.5/);
    await senior.getByLabel(/Package in lakh/).fill("8.25");
    await senior.getByRole("button", { name: "Share it" }).click();
    await sees(senior, "8.25 LPA");
    const url = senior.url();
    await junior.goto(base + "/search?q=Journey+Motors");
    await junior.getByRole("link", { name: "Design engineer, Journey Motors" }).click();
    await sees(junior, "8.25 LPA");
    assert.equal(await junior.getByRole("link", { name: "Change this" }).count(), 0);
    await junior.getByRole("link", { name: "Ask Karan about it" }).click();
    await sees(junior, "Karan Singh");
    await out.goto(base + "/placements");
    await sees(out, "students placed");
    await out.getByRole("link", { name: "Seniors" }).click();
    await sees(out, /Sign in to start/);
    assert.equal(await out.getByText("Journey Motors").count(), 0);
    await out.goto(url);
    await out.waitForURL(/signin/);
    await senior.getByRole("link", { name: "Change this" }).click();
    await senior.getByLabel("Your role").fill("Senior design engineer");
    await senior.getByRole("button", { name: "Save changes" }).click();
    await sees(senior, "Senior design engineer");
    await senior.getByRole("button", { name: "Remove this" }).click(); await sure(senior);
    await senior.waitForURL(/show=seniors/);
    assert.equal(await senior.getByText("Journey Motors").count(), 0);
  }),
  step("a new student registers, the council confirms, and chat opens", async () => {
    const p = await as(null);
    await p.goto(base + "/register");
    await p.getByText("First year", { exact: true }).click();
    await p.getByLabel("Branch", { exact: true }).selectOption("CSE");
    await p.getByLabel("Full name").fill("Test Student");
    await p.getByRole("button", { name: "Continue" }).click();
    await p.getByLabel("College mail").fill("new.student@gmail.com");
    await p.getByLabel("Mobile number").fill("98765 43210");
    await p.getByRole("button", { name: "Continue" }).click();
    await sees(p, /Use your college mail/);
    await p.getByLabel("College mail").fill("new.student@college.example");
    await p.getByRole("button", { name: "Continue" }).click();
    await p.getByLabel("Password").fill("a-long-password");
    await p.getByLabel(/rules of use/).check();
    await p.getByRole("button", { name: "Create account" }).click();
    const letter = await p.getByLabel("Test letter").innerText();
    await p.getByLabel("6-digit code").fill(/\d{6}/.exec(letter)![0]);
    await p.getByRole("button", { name: "Confirm" }).click();
    await sees(p, /council is checking your account/);
    await p.goto(base + "/chat/general");
    await sees(p, /Chat opens after/);
    const js = await as("Mohit Saxena");
    await js.goto(base + "/council?tab=people");
    await js.getByRole("button", { name: "Confirm Test Student" }).click();
    await sees(js, "Test Student is confirmed.");
    await p.goto(base + "/chat/general");
    await p.getByLabel(/Message to/).fill("Hello from a first year");
    await p.getByRole("button", { name: "Send" }).click();
    await p.getByRole("log").getByText("Hello from a first year").waitFor({ timeout: 8000 });
    const again = await as(null);
    await again.goto(base + "/signin");
    await again.getByLabel("Email").fill("new.student@college.example");
    await again.getByLabel("Password").fill("wrong");
    await again.getByRole("button", { name: "Sign in", exact: true }).click();
    await sees(again, /do not match/);
    await again.getByLabel("Password").fill("a-long-password");
    await again.getByRole("button", { name: "Sign in", exact: true }).click();
    await sees(again, "Test");
  }),
  step("an audition runs from apply to selected, and the member's chat opens", async () => {
    const s = await as("Arjun Verma"), n = await as("Neha Gupta"), desk = base + "/clubs/sargam/manage/auditions/1";
    await s.goto(base + "/clubs/sargam");
    await s.getByRole("link", { name: "Apply now" }).first().click();
    await s.getByRole("button", { name: "Start", exact: true }).click();
    await s.getByText("Guitar", { exact: true }).first().click();
    for (let i = 0; i < 8 && !(await s.getByRole("button", { name: "Send application" }).isVisible()); i++) {
      const box = s.locator("[data-on] textarea, [data-on] input[type=text]").first(), pick = s.locator("[data-on] label.chip, [data-on] label:has(input[type=radio]), [data-on] label:has(input[type=checkbox])").first();
      if (await box.isVisible()) await box.fill("Guitar for three years"); else if (await pick.isVisible()) await pick.click();
      await s.waitForTimeout(400);
      const next = s.getByRole("button", { name: /^(Next|Skip)$/ });
      if (await next.isVisible()) await next.click();
    }
    await s.getByRole("button", { name: "Send application" }).click();
    await sees(s, /Application sent/);
    await n.goto(desk);
    await n.locator("li", { hasText: "Arjun Verma" }).getByRole("checkbox").check();
    await n.getByRole("button", { name: "Invite", exact: true }).click();
    await n.getByRole("button", { name: "Your song" }).click(); await sure(n);
    await sees(n, /Invited to Your song/);
    await n.goto(desk + "?view=times");
    await n.getByLabel("Place").fill("[Sample] Seminar hall");
    await n.getByLabel("Day", { exact: true }).fill(inDays(19));
    await n.getByRole("button", { name: "Add these times" }).click();
    await sees(n, new Date(inDays(19)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", ""));
    await s.goto(base + "/clubs/sargam/apply?a=1");
    await s.locator("label.chip", { hasText: "5:00 pm" }).click();
    await s.getByRole("button", { name: "Book this time" }).click();
    await s.getByRole("link", { name: "Add to calendar" }).waitFor({ timeout: 8000 });
    await n.goto(desk);
    await n.getByRole("link", { name: "Arjun Verma" }).click();
    await sees(n, "Your marks");
    for (const g of await n.locator("fieldset:has(input[type=radio][value='4'])").all()) await g.locator("label", { hasText: "4" }).click();
    await n.getByRole("button", { name: "Save", exact: true }).click();
    await sees(n, /saved/i);
    await n.goto(desk);
    await n.locator("li", { hasText: "Arjun Verma" }).getByRole("checkbox").check();
    await n.getByRole("button", { name: "Decide", exact: true }).click();
    await n.getByRole("button", { name: "Selected", exact: true }).click();
    await n.waitForTimeout(800);
    await s.goto(base + "/clubs/sargam/apply?a=1");
    assert.equal(await s.getByRole("link", { name: "Open the members' chat" }).count(), 0, "a decision leaked before the results were sent");
    await n.goto(desk + "?view=results");
    await n.getByRole("button", { name: "Send 1 result" }).click(); await sure(n);
    await sees(n, "Already told");
    await s.goto(base + "/clubs/sargam/apply?a=1");
    await s.getByRole("link", { name: "Open the members' chat" }).click();
    await sees(s, "Is practice still on Thursday?");
  }),
  step("a coordinator makes an audition from a ready form, and the draft stays hidden", async () => {
    const d = await as("Dev Mishra"), k = await as("Karan Singh"), mine = base + "/clubs/robotics/manage/auditions/new";
    await k.goto(mine); await sees(k, "You can't open this");
    await d.goto(mine);
    await d.getByRole("link", { name: /Robotics and building/ }).click();
    await d.getByLabel("Title").fill("[Sample] Drone team");
    for (let i = 0; i < 3; i++) await d.getByRole("button", { name: "Next", exact: true }).click();
    await d.getByRole("button", { name: "Save draft" }).click();
    await sees(d, "Finish your draft");
    await k.goto(base + "/clubs/robotics");
    assert.equal(await k.getByText("[Sample] Drone team").count(), 0, "a draft leaked");
  }),
  step("a club event is approved by the council, and a student joins it", async () => {
    const c = await as("Dev Mishra");
    await c.goto(base + "/events/new?club=robotics");
    await c.getByLabel("Title").fill("Drone demo");
    await c.getByLabel("What will happen").fill("We fly three drones and explain how they work.");
    await c.getByLabel("Venue").fill("Main ground");
    await c.getByLabel("Date").fill(inDays(12));
    await c.getByLabel("Starts").fill("17:00");
    await c.getByLabel("Ends").fill("18:00");
    await c.getByRole("button", { name: "Send for approval" }).click();
    await sees(c, "Waiting for the council to approve");
    const url = c.url(), stranger = await as("Karan Singh");
    assert.equal((await stranger.request.get(url)).status() === 200 && (await (await stranger.request.get(url)).text()).includes("three drones"), false, "a waiting event leaked");
    const gs = await as("Tara Srivastava");
    await gs.goto(base + "/council?tab=events");
    await gs.locator("li", { hasText: "Drone demo" }).getByRole("button", { name: /Approve/ }).click();
    await sees(gs, /approved/i);
    await stranger.goto(url);
    await stranger.getByRole("button", { name: "I'm going" }).click();
    await sees(stranger, "You're going!");
    await stranger.goto(url);
    await sees(stranger, "You are going");
    // A change waits for the council, and until then nobody sees it.
    await c.goto(url);
    await c.getByRole("link", { name: "Change event" }).click();
    assert.equal(await c.getByLabel("Title").inputValue(), "Drone demo");
    await c.getByLabel("Venue").fill("Hostel lawn");
    await c.getByRole("button", { name: "Save changes" }).click();
    await sees(c, "Sent to the council");
    await stranger.goto(url);
    assert.equal(await stranger.getByText("Hostel lawn").count(), 0, "a change showed before the council approved it");
    await gs.goto(base + "/council?tab=events");
    await gs.locator("li", { hasText: "Hostel lawn" }).getByRole("button", { name: /Approve change/ }).click();
    await sees(gs, /change to Drone demo is approved/);
    await stranger.goto(base + "/notifications");
    await sees(stranger, /Changed: Drone demo .* at Hostel lawn/);
  }),
  step("a pass lets one person in once, only the team can check it, and the camera reads it", async () => {
    const [day, time] = new Date(Date.now() + 6 * 3600_000).toISOString().split("T"); // half an hour from now, in India
    const d = await as("Dev Mishra");
    await d.goto(base + "/events/new?club=robotics");
    await d.getByLabel("Title").fill("Robot race");
    await d.getByLabel("What will happen").fill("Bring a robot, or come and cheer.");
    await d.getByLabel("Venue").fill("Main ground");
    await d.getByLabel("Date").fill(day);
    await d.getByLabel("Starts").fill(time.slice(0, 5));
    await d.getByLabel("Ends").fill(new Date(Date.now() + 8 * 3600_000).toISOString().slice(11, 16));
    await d.getByRole("button", { name: "Send for approval" }).click();
    await sees(d, "Waiting for the council to approve");
    const url = d.url();
    const gs = await as("Tara Srivastava");
    await gs.goto(base + "/council?tab=events");
    await gs.locator("li", { hasText: "Robot race" }).getByRole("button", { name: /Approve/ }).click();
    await sees(gs, /approved/i);
    const codes: string[] = [];
    let picture: Buffer | undefined;
    for (const name of ["Karan Singh", "Arjun Verma"]) {
      const p = await as(name);
      await p.goto(url);
      await p.getByRole("button", { name: "I'm going" }).click();
      await sees(p, "You're going!");
      await p.goto(url + "/pass");
      codes.push(await p.getByText(PASS_CODE).innerText());
      picture ??= await p.getByRole("img", { name: "Your pass as a QR code" }).screenshot({ type: "jpeg", quality: 95 });
      if (codes.length === 2) {
        await p.goto(`${base}/pass/${codes[0].replace(/ /g, "")}`);
        await sees(p, "This is not a pass you can check");
        await p.goto(url + "/scan");
        assert.equal(await p.getByRole("button", { name: "Open the camera" }).count(), 0, "a guest opened the door page");
      }
    }
    // A member of the club can check only after the organiser adds them.
    const k = await as("Kavya Nair");
    await k.goto(url + "/scan");
    assert.equal(await k.getByRole("button", { name: "Open the camera" }).count(), 0, "a member checked passes without being asked to");
    await d.goto(url + "/people");
    await d.getByLabel("Add a helper").selectOption({ label: "Kavya Nair, Second year, ECE" });
    await d.getByRole("button", { name: "Add helper" }).click();
    await d.getByRole("button", { name: "Take off Kavya Nair" }).waitFor();
    // Kavya's camera sees Karan's phone.
    const file = join(mkdtempSync(join(tmpdir(), "pass-")), "camera.mjpeg");
    writeFileSync(file, picture!);
    const cam = await chromium.launch({ channel: browserChannel(), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${file}`] });
    try {
      const door = await (await cam.newContext({ viewport: { width: 390, height: 800 }, storageState: await k.context().storageState(), reducedMotion: "reduce" })).newPage();
      door.on("console", m => { if (m.type() === "error") problems.push(`door: ${m.text().slice(0, 200)}`); });
      await door.goto(url + "/scan");
      await door.getByRole("button", { name: "Open the camera" }).click();
      await sees(door, "This pass is good");
      await sees(door, "Karan Singh");
      await door.getByRole("button", { name: "Let in" }).click();
      await sees(door, "Karan Singh is in.");
      await door.getByRole("button", { name: "Next pass" }).click();
      await sees(door, /Already used today at .* checked by Kavya Nair/);
      assert.equal(await door.getByRole("button", { name: "Let in" }).count(), 0, "a used pass could be used again");
      assert.equal(await door.getByRole("button", { name: "Checked by mistake" }).count(), 0, "a helper could make a used pass work again");
    } finally { await cam.close(); }
    await d.goto(url + "/scan");
    await d.getByLabel(/type the code/).fill(codes[1]);
    await d.getByRole("button", { name: "Check", exact: true }).click();
    await d.getByRole("button", { name: "Let in" }).click();
    await sees(d, "Arjun Verma is in.");
    // An organiser can undo a mistake, after saying yes.
    await d.goto(`${base}/pass/${codes[1].replace(/ /g, "")}`);
    await d.getByRole("button", { name: "Checked by mistake" }).click(); await sure(d);
    await d.getByRole("button", { name: "Checked by mistake" }).waitFor({ state: "detached" });
    await d.reload(); await sees(d, "This pass is good");
  }),
  step("a fest pass opens when the team says so, and works once", async () => {
    const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10), a = await as("Aditi Rao"), r = await as("Riya Sharma");
    await r.goto(base + "/fests/utsav");
    assert.equal(await r.getByRole("button", { name: "Get my pass" }).count(), 0, "passes were open before the team opened them");
    await a.goto(base + "/fests/utsav/team");
    await a.getByLabel("First day").fill(day);
    await a.getByLabel("Last day").fill(day);
    await a.getByRole("button", { name: "Save fest page" }).click();
    await a.getByRole("button", { name: "Open passes" }).click();
    await sees(a, "Passes are open.");
    await r.goto(base + "/fests/utsav");
    await r.getByRole("button", { name: "Get my pass" }).click();
    await r.getByRole("link", { name: "Show my pass" }).waitFor();
    await r.goto(base + "/fests/utsav/pass");
    const code = (await r.getByText(PASS_CODE).innerText()).replace(/ /g, "");
    await r.goto(`${base}/pass/${code}`);
    assert.equal(await r.getByRole("button", { name: "Let in" }).count(), 0, "a guest could check their own pass");
    await a.goto(`${base}/pass/${code}`);
    await a.getByRole("button", { name: "Let in" }).click();
    await sees(a, "Riya Sharma is in.");
    await a.goto(`${base}/pass/${code}`);
    await sees(a, /Already used today/);
    await r.goto(base + "/fests/utsav/pass");
    await sees(r, "You are in");
  }),
  step("on a fest day the page shows what is on and what the team says, and Home shows it too", async () => {
    const at = (min: number) => new Date(Date.now() + (330 + min) * 60_000).toISOString().slice(0, 16), a = await as("Vikram Chauhan"), r = await as("Karan Singh"), fest = base + "/fests/khel-week";
    await r.goto(fest + "/team"); await sees(r, "You can't open this");
    await a.goto(fest + "/team");
    assert.equal(await a.getByRole("button", { name: "Send message" }).count(), 0, "a message could be sent before the fest had dates");
    await a.getByLabel("First day").fill(at(0).slice(0, 10));
    await a.getByLabel("Last day").fill(at(0).slice(0, 10));
    await a.getByRole("button", { name: "Save fest page" }).click();
    await a.getByLabel("What should everyone know now?").fill("The sprint starts at the main gate.");
    await a.getByRole("button", { name: "Send message" }).click();
    await a.getByRole("button", { name: "Take the message down" }).waitFor();
    await a.goto(base + "/events/new?fest=khel-week");
    await a.getByLabel("Title").fill("Sprint heats");
    await a.getByLabel("What will happen").fill("Six runners in each heat.");
    await a.getByLabel("Venue").fill("Running track");
    await a.getByLabel("Date").fill(at(20).slice(0, 10));
    await a.getByLabel("Starts").fill(at(20).slice(11));
    await a.getByLabel("Ends").fill(at(80).slice(11));
    await a.getByRole("button", { name: "Post event" }).click();
    await sees(a, "Running track");
    await r.goto(fest);
    await sees(r, "The sprint starts at the main gate.");
    await r.getByRole("heading", { name: "On now" }).waitFor();
    await sees(r, /^In (19|20) min/);
    await r.goto(base + "/");
    await sees(r, "Khel Week is on");
    await sees(r, "The sprint starts at the main gate.");
    await a.goto(fest + "/team");
    await a.getByRole("button", { name: "Take the message down" }).click();
    await a.getByRole("button", { name: "Take the message down" }).waitFor({ state: "detached" });
    await r.goto(fest);
    assert.equal(await r.getByText("The sprint starts at the main gate.").count(), 0, "a message stayed after the team took it down");
  }),
  step("a coordinator starts the handover book, and only the club's team can read it", async () => {
    const c = await as("Dev Mishra"), book = base + "/clubs/robotics/manage/book";
    await c.goto(base + "/clubs/robotics/manage");
    await c.getByRole("link", { name: /Handover book/ }).click();
    await c.getByRole("button", { name: "Start with a ready plan" }).click();
    await c.getByRole("button", { name: /^Mark as done/ }).first().click();
    await c.getByRole("button", { name: /^Open again/ }).first().waitFor();
    await c.getByText("Add to the book").click();
    await c.getByLabel("Title").first().fill("How to book the lab");
    await c.getByLabel("Details (optional)").first().fill("Ask a week before.");
    await c.getByRole("button", { name: "Add", exact: true }).click();
    await c.locator("li", { hasText: "How to book the lab" }).waitFor();
    for (const name of ["Karan Singh", "Neha Gupta"]) { const o = await as(name); await o.goto(book); await sees(o, "You can't open this"); assert.equal(await o.getByText("How to book the lab").count(), 0, `${name} read the book`); }
  }),
  step("a club's older updates have their own page", async () => {
    const p = await as("Karan Singh");
    await p.goto(base + "/clubs/sargam");
    await p.getByRole("link", { name: "See all" }).click();
    await p.getByRole("heading", { name: "Updates and notices", level: 1 }).waitFor();
    await sees(p, /Thank you to everyone/);
  }),
  step("without internet a calm page shows, and the app comes back by itself", async () => {
    const p = await as("Arjun Verma");
    await p.goto(base + "/campus");
    await p.evaluate(() => navigator.serviceWorker.ready.then(r => r.active?.state === "activated" || new Promise(ok => r.active?.addEventListener("statechange", ok))));
    await p.context().setOffline(true);
    await p.getByRole("link", { name: "Study" }).last().click();
    await sees(p, "You are not connected");
    await p.context().setOffline(false);
    await p.getByRole("link", { name: "Try again" }).click();
    await p.getByRole("heading", { name: "Study", level: 1 }).waitFor();
  }),
  step("a new club is registered, approved, and its proposer can manage it", async () => {
    const p = await as("Riya Sharma");
    await p.goto(base + "/clubs/new");
    await p.getByLabel("Name of the club").fill("Test Film Club");
    await p.getByLabel("What kind of club is it?").selectOption("Society");
    await p.getByLabel("Which part of the council looks after it?").selectOption("cultural");
    await p.getByLabel("Why should it be listed?").fill("Faculty in charge: [Name to confirm]. Twelve members meet each week.");
    await p.getByRole("button", { name: "Send to the General Secretary" }).click();
    await sees(p, "Waiting for the General Secretary");
    const admin = await as("Platform Admin");
    await admin.goto(base + "/council?tab=clubs");
    await admin.getByRole("button", { name: "Approve Test Film Club" }).click();
    await sees(admin, /Test Film Club/);
    await p.goto(base + "/clubs/test-film-club/manage");
    await p.getByRole("link", { name: "See the club page" }).waitFor({ timeout: 8000 });
  }),
  step("two students connect, and only then can they chat", async () => {
    const r = await as("Karan Singh"), s = await as("Sana Ali");
    await r.goto(base + "/people?q=sana");
    await r.getByRole("link", { name: "Sana Ali" }).click();
    await r.getByRole("button", { name: "Connect" }).click();
    await sees(r, /You can chat when Sana Ali accepts/);
    await s.goto(base + "/people");
    await sees(s, "Waiting for your answer");
    await s.getByRole("button", { name: "Accept" }).click();
    await s.waitForURL(/\/chat\/talk-/);
    await s.getByLabel(/Message to/).fill("Hello Karan");
    await s.getByRole("button", { name: "Send", exact: true }).click();
    await r.goto(s.url());
    await r.getByRole("log").getByText("Hello Karan").waitFor({ timeout: 8000 });
    const other = await as("Mohit Saxena");
    await other.goto(s.url());
    await sees(other, "You can't open this chat");
  }),
  step("a team is started, someone joins, and the group chat opens only for them", async () => {
    const d = await as("Dev Mishra"), k = await as("Neha Gupta");
    await d.goto(base + "/team-up/new");
    await d.getByLabel("Title").fill("Need one designer for a robotics poster");
    await d.locator("textarea").first().fill("We want one poster for the drone demo. Bring your ideas.");
    await d.locator("label", { hasText: "Project" }).first().click();
    await d.getByLabel("People you need").fill("1");
    await d.locator("input[type=date]").fill(inDays(27));
    await d.locator("form button[type=submit]").last().click();
    await d.waitForURL(/\/team-up\/\d+/);
    await k.goto(d.url());
    await k.getByRole("button", { name: "Ask to join" }).click();
    await sees(k, /waiting|asked/i);
    await d.goto(d.url());
    await d.getByRole("button", { name: /^Accept/ }).click();
    await d.getByText("Full", { exact: true }).waitFor({ timeout: 8000 });
    await k.goto(d.url());
    await k.getByRole("link", { name: "Open group chat" }).click();
    await k.getByLabel(/Message to/).fill("When do we start?");
    await k.getByRole("button", { name: "Send", exact: true }).click();
    await k.getByRole("log").getByText("When do we start?").waitFor({ timeout: 8000 });
    const gs = await as("Aditi Rao");
    await gs.goto(k.url());
    await sees(gs, "You can't open this chat");
  }),
  step("search finds a club by what it does, and hides people from visitors", async () => {
    const out = await as(null);
    await out.goto(base + "/search?q=photography");
    await sees(out, "Shutter");
    await out.goto(base + "/search?q=arjun");
    await sees(out, /Nothing found/);
  }),
  step("a club posts an update, a student likes it, and the council can take it down after a report", async () => {
    const c = await as("Dev Mishra");
    await c.goto(base + "/updates/new?club=robotics");
    await c.locator("textarea").first().fill("Our new drone flew for the first time today.");
    await c.getByRole("button", { name: /Post/ }).last().click();
    const s = await as("Arjun Verma");
    await s.goto(base + "/clubs/robotics");
    await sees(s, "Our new drone flew for the first time today.");
    const card = s.locator("article", { hasText: "Our new drone" }).first();
    await card.getByRole("button", { name: /^Like/ }).click();
    await card.getByRole("button", { name: "Like, 1 like" }).waitFor();
    await card.getByText("Report", { exact: true }).click();
    await card.getByLabel("What is wrong?").selectOption("Something else");
    await card.getByRole("button", { name: "Send report" }).click();
    await sees(s, "Report sent to the student council.");
    const js = await as("Mohit Saxena");
    await js.goto(base + "/council?tab=reports");
    await js.locator("li", { hasText: "Our new drone" }).getByRole("button", { name: "Take down" }).click();
    await sees(js, /The people who reported it have been told/);
    await s.goto(base + "/clubs/robotics");
    await s.waitForTimeout(500);
    assert.equal(await s.getByText("Our new drone flew").count(), 0);
  }),
  step("campus: a student asks to join a hostel, its secretary confirms, and the chat opens only then", async () => {
    const h = await as("Harsh Pandey"), r = await as("Rohan Das"), out = await as("Karan Singh");
    await h.goto(base + "/hostel"); await h.getByRole("button", { name: "Take back my request" }).waitFor();
    await h.goto(base + "/chat/hostel-ganga"); await sees(h, "You can't open this chat");
    await out.goto(base + "/hostel/desk"); await sees(out, /can't open this/);
    await r.goto(base + "/hostel/desk");
    await r.getByRole("button", { name: "Confirm Harsh Pandey" }).click();
    await r.getByRole("button", { name: "Confirm Harsh Pandey" }).waitFor({ state: "detached" });
    await h.goto(base + "/hostel"); await sees(h, /Dinner|Breakfast|Lunch|Snacks/);
    await h.goto(base + "/chat/hostel-ganga"); await h.getByLabel(/Message to/).waitFor({ timeout: 8000 });
  }),
  step("campus: a journey is shared, someone asks to join, and the chat opens after a yes", async () => {
    const m = await as("Meera Joshi"), t = await as("Harsh Pandey");
    await m.goto(base + "/journeys/new");
    await m.getByLabel("The other city").fill("Gorakhpur");
    await m.getByLabel("Date", { exact: true }).fill(new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10));
    await m.getByRole("button", { name: "Share the journey" }).click();
    await m.waitForURL(/\/journeys\/\d+/);
    await t.goto(m.url());
    await t.getByRole("button", { name: "Ask to join" }).click();
    await t.getByRole("button", { name: "Take back my request" }).waitFor({ timeout: 8000 });
    await m.goto(m.url());
    await m.getByRole("button", { name: "Accept" }).click();
    await m.waitForTimeout(800);
    await t.goto(m.url());
    await t.locator("a[href^='/chat/plan-']").first().click();
    await t.getByLabel(/Message to/).waitFor({ timeout: 8000 });
    const gs = await as("Aditi Rao");
    await gs.goto(t.url()); await sees(gs, "You can't open this chat");
  }),
  step("campus: a birthday wish, and a moment only the close circle can see", async () => {
    const d = await as("Dev Mishra"), f = await as("Farhan Khan"), k = await as("Karan Singh");
    await d.goto(base + "/birthdays");
    await d.getByRole("group", { name: "Wish Farhan Khan" }).getByRole("button", { name: "Enjoy your day!" }).click();
    await d.waitForTimeout(800);
    await f.goto(base + "/birthdays"); await sees(f, "Dev Mishra");
    await d.goto(base + "/circle/new");
    await d.getByLabel("What is happening?").fill("Only for my closest people");
    await d.locator("form button[type=submit]").last().click();
    await d.waitForTimeout(1000);
    await k.goto(base + "/circle"); await k.waitForTimeout(500);
    assert.equal((await k.content()).includes("Only for my closest people"), false, "a circle moment leaked");
    await d.goto(base + "/circle");
    assert.equal((await d.content()).includes("Only for my closest people"), true, "my own moment is missing");
  }),
  step("campus: a live score changes with one tap, and only for the sports team", async () => {
    const v = await as("Vikram Chauhan"), s = await as("Karan Singh");
    await v.goto(base + "/sports");
    await v.locator("a[href^='/sports/']").filter({ hasText: "Blue team" }).first().click();
    await v.getByRole("button", { name: "Add 4 to Blue team" }).click();
    await v.waitForTimeout(800);
    await s.goto(v.url());
    assert.equal(await s.getByRole("button", { name: "Add 4 to Blue team" }).count(), 0, "a student sees the score buttons");
    assert.equal(/146\/6/.test((await s.locator("main").innerText()).replace(/\s/g, "")) || (await s.content()).includes("146/6"), true, "the score did not change");
    // Someone already watching sees the board turn without opening the page again.
    await v.getByRole("button", { name: "Add 1 to Blue team" }).click(); await v.waitForTimeout(800);
    await s.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await s.waitForFunction(() => { const row = [...document.querySelectorAll("main .sr-only")].find(e => e.textContent === "147/6"); return row && [...row.parentElement!.querySelectorAll(".flap-bottom")].map(e => e.textContent).join("") === "147/6"; }, null, { timeout: 8000 });
  }),
  step("nothing is removed until the person says yes in the sheet", async () => {
    const p = await as("Riya Sharma"), sheet = p.getByRole("alertdialog");
    await p.goto(base + "/journeys");
    await p.locator("article a[href^='/journeys/']").first().click(); await p.waitForURL(/journeys\/\d+/);
    const cancel = p.locator("#main").getByRole("button", { name: "Cancel the plan" });
    for (const no of [() => p.keyboard.press("Enter"), () => p.keyboard.press("Escape"), () => p.mouse.click(5, 100)]) {
      await cancel.click(); await sees(p, "Everyone in it is told, and the chat closes."); await no(); await sheet.waitFor({ state: "hidden" });
      await p.waitForTimeout(300); assert.equal(await cancel.isVisible(), true, "the plan was cancelled without a yes");
    }
  }),
  step("a person chooses light or dark for their own device", async () => {
    const p = await as("Karan Singh"), back = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await p.goto(base + "/me"); assert.equal(await back(), "rgb(255, 255, 255)");
    await p.getByRole("button", { name: "Dark", exact: true }).click(); await p.locator("html[data-look=dark]").waitFor();
    await p.goto(base + "/study"); assert.equal(await back(), "rgb(0, 0, 0)", "the choice was not kept");
    await p.emulateMedia({ colorScheme: "dark" }); await p.goto(base + "/me");
    await p.getByRole("button", { name: "Light", exact: true }).click(); await p.locator("html[data-look=light]").waitFor();
    assert.equal(await back(), "rgb(255, 255, 255)", "light was chosen on a dark phone");
  }),
  step("a day and a time are chosen on the app's own wheels", async () => {
    const p = await as("Meera Joshi"), sheet = p.locator("dialog.when[open]");
    await p.goto(base + "/journeys/new", { waitUntil: "networkidle" });
    await p.getByLabel("The other city").fill("Gorakhpur");
    const day = p.locator("[name=on_date]"), before = await day.inputValue();
    await day.locator("xpath=..").locator(".face").click();
    const turned = sheet.getByRole("spinbutton"); await turned.nth(2).waitFor(); const past = await turned.nth(0).locator("[data-off]").count();
    assert.ok(past, "days that are over are not dimmed");
    await turned.nth(1).press("ArrowDown"); await p.waitForTimeout(900);
    const [d, month, year] = await turned.evaluateAll(all => all.map(w => w.getAttribute("aria-valuetext")!));
    await p.mouse.click(8, 400); await sheet.waitFor({ state: "detached" });
    const picked = await day.inputValue();
    assert.notEqual(picked, before);
    assert.equal(new Date(picked).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), `${d} ${month} ${year}`);
    // By keyboard too: Space opens it, and Escape leaves the day as it was.
    await day.focus(); await p.keyboard.press("Space"); await sheet.waitFor(); await p.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" }); assert.equal(await day.inputValue(), picked);
    await p.goto(base + "/team-up/new?today=1", { waitUntil: "networkidle" });
    const time = p.locator("[name=time]");
    await time.locator("xpath=..").locator(".face").click();
    const wheels = sheet.getByRole("spinbutton");
    await wheels.nth(2).press("End"); await wheels.nth(0).press("ArrowDown"); await p.waitForTimeout(500);
    const [hour, minute, half] = await wheels.evaluateAll(all => all.map(w => w.getAttribute("aria-valuetext")!));
    await p.keyboard.press("Tab"); await p.mouse.click(8, 400); await sheet.waitFor({ state: "detached" });
    const [h, m] = (await time.inputValue()).split(":").map(Number);
    assert.deepEqual([h % 12 || 12, m, h < 12 ? "am" : "pm"], [Number(hour), Number(minute), half]);
  }),
  step("a form that is not finished says what is missing in our own words, and sends nothing", async () => {
    const p = await as("Harsh Pandey");
    await p.goto(base + "/team-up/new?today=1", { waitUntil: "networkidle" });
    await p.locator("[name=game]").fill("Cricket");
    await p.getByRole("button", { name: "Ask for players" }).click();
    await sees(p, "Choose a time.");
    assert.match(p.url(), /team-up\/new/);
  }),
  step("two events want one hall: the club is warned, and the council approves both only after a second yes", async () => {
    const gs = await as("Aditi Rao"), n = await as("Neha Gupta");
    const write = async (p: Page, title: string, venue: string, from: string, to: string) => {
      await p.goto(base + "/events/new", { waitUntil: "networkidle" });
      for (const [k, v] of Object.entries({ title, day: inDays(33), from, to, venue, about: "Come and see what we do." })) await p.locator(`[name=${k}]`).fill(v);
    };
    await write(gs, "Council meet", "Main Auditorium", "17:00", "19:00");
    await gs.getByRole("button", { name: "Post event" }).click(); await gs.waitForURL(/events\/\d+$/);
    await write(n, "Song night", "auditorium", "18:00", "20:00");
    await sees(n, "This venue is taken at that time");
    await n.getByRole("button", { name: "Send for approval" }).click();
    await sees(n, "Tick this box to go on.");
    await n.getByLabel(/both can use it/).check();
    await n.getByRole("button", { name: "Send for approval" }).click(); await n.waitForURL(/events\/\d+$/);
    await gs.goto(base + "/council?tab=events");
    const card = gs.locator("li.card", { hasText: "Song night" });
    await card.getByText("Same venue, same time.").waitFor();
    await card.getByRole("button", { name: "Approve Song night" }).click();
    await sees(gs, "Approve both for the same venue?"); await sure(gs);
    await card.waitFor({ state: "detached" });
  }),
  step("exam mode: Home keeps only tests, papers and the class, and goes back to normal", async () => {
    const p = await as("Harsh Pandey");
    await sees(p, /Exam mode keeps only/);
    await p.getByRole("button", { name: "Not now" }).click();
    await p.getByText(/Exam mode keeps only/).waitFor({ state: "detached" });
    await p.goto(base + "/study#exam", { waitUntil: "networkidle" });
    await p.locator("#exam > summary").click();
    await p.getByText("1 week", { exact: true }).click();
    await p.getByRole("button", { name: "Turn on exam mode" }).click();
    await sees(p, /Exam mode is on until/);
    await p.goto(base + "/"); await sees(p, "Papers to practise");
    assert.equal(await p.getByText("Clubs for you").count(), 0);
    assert.equal(await p.getByRole("link", { name: /Class chat/ }).count(), 1);
    await p.getByRole("button", { name: "Turn off" }).click();
    await p.getByText("Papers to practise").waitFor({ state: "detached" });
    await sees(p, "Clubs for you");
    // Someone who has left college has no switch.
    const old = await as("Karan Singh"); await old.goto(base + "/study"); await sees(old, "Papers wanted");
    assert.equal(await old.getByText("Exam mode").count(), 0);
  }),
  step("someone using only the keyboard always sees where they are", async () => {
    const p = await as("Riya Sharma");
    for (const path of ["/help", "/campus", "/journeys/new"]) {
      await p.goto(base + path);
      for (let i = 0; i < 25; i++) {
        await p.keyboard.press("Tab");
        const lost = await p.evaluate(() => { const e = document.activeElement as HTMLElement, t = e.closest("label") ?? e, r = t.getBoundingClientRect(); if (e === document.body || e.closest("nav, .fixed, header")) return ""; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return top && (t.contains(top) || top.contains(t) || top.closest(".face")?.parentElement === e.parentElement) ? "" : e.outerHTML.slice(0, 120); });
        assert.equal(lost, "", `hidden while focused on ${path}`);
      }
    }
  }),
  step("the wrong people are refused", async () => {
    const s = await as("Karan Singh");
    await s.goto(base + "/council"); await sees(s, "You can't open this");
    await s.goto(base + "/clubs/robotics/manage"); await sees(s, "You can't open this");
    await s.goto(base + "/chat/robotics-members"); await sees(s, "You can't open this chat");
    assert.equal((await s.request.get(base + "/api/chat/robotics-members?after=0")).status(), 403);
    assert.equal((await s.request.get(base + "/api/papers/8")).ok(), false);
    const out = await as(null);
    assert.equal((await out.request.get(base + "/api/chat/general?after=0")).ok(), false);
    assert.equal((await out.request.get(base + "/api/me/export")).url().includes("/signin") || !(await out.request.get(base + "/api/me/export")).ok(), true);
  }),
]);
// After the others, because it signs this person out everywhere else.
await step("a council member sets up two-step sign-in, and a password alone no longer opens the account", async () => {
  const p = await as("Vikram Chauhan");
  await p.goto(base + "/me");
  await p.getByText("Change password", { exact: true }).first().click();
  await p.getByLabel("New password").fill("a-long-password");
  await p.getByRole("button", { name: "Change password" }).click();
  await sees(p, /Password changed/);
  const email = (await p.getByRole("button", { name: /Sign out/ }).innerText()).match(/\S+@\S+/)![0];
  const enter = async (page: Page) => { await page.goto(base + "/signin"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("a-long-password"); await page.getByRole("button", { name: "Sign in", exact: true }).click(); };
  const own = await as(null);
  await enter(own);
  await own.getByRole("link", { name: /Set up two-step sign-in/ }).click();
  await own.goto(base + "/council");
  await own.waitForURL(/two-step/);
  await own.getByRole("button", { name: "Send me a code and start" }).click();
  await sees(own, "Type both codes");
  const key = (await own.locator("p", { hasText: /^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/ }).innerText()), letter = (await own.getByLabel("Test letter").innerText()).match(/\d{6}/)![0];
  await own.getByLabel("Code from your email").fill(letter);
  await own.getByLabel("Code from the app").fill("000000");
  await own.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await sees(own, /code from the app is not right/);
  await own.getByLabel("Code from your email").fill(letter);
  await own.getByLabel("Code from the app").fill(appCode(key));
  await own.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await sees(own, /keep your spare codes/);
  const spare = await own.locator("main li").first().innerText();
  await own.getByRole("button", { name: "I have saved them" }).click();
  await own.waitForURL(base + "/council");
  await sees(own, "Look after the council");
  const thief = await as(null);
  await enter(thief);
  await thief.waitForURL(/two-step/);
  for (const [path, stop] of [["/council", "You can't open this"], ["/me", "Enter your code"], ["/chat", "Sign in to open the chat."]]) { await thief.goto(base + path); await sees(thief, stop); assert.equal(await thief.getByText("Look after the council").count() + await thief.getByText("My applications").count() + await thief.getByText("Private chats").count(), 0, path); }
  await thief.goto(base + "/two-step");
  await thief.getByLabel("Code from the app").fill("000000");
  await thief.getByRole("button", { name: "Sign in", exact: true }).click();
  await sees(thief, /That code is not right/);
  await thief.getByLabel("Code from the app").fill(spare);
  await thief.getByRole("button", { name: "Sign in", exact: true }).click();
  await thief.waitForURL(base + "/");
  await thief.goto(base + "/council");
  await sees(thief, "Look after the council");
});
await Promise.all([
  step("the last place of a full event goes to the person who waited", async () => {
    const dev = await as("Dev Mishra"), gs = await as("Aditi Rao"), first = await as("Karan Singh"), next = await as("Kavya Nair");
    await gs.goto(base + "/events/new", { waitUntil: "networkidle" });
    for (const [k, v] of Object.entries({ title: "One seat talk", day: inDays(9), from: "11:00", to: "12:00", venue: "Small room nine", about: "Only one place." })) await gs.locator(`[name=${k}]`).fill(v);
    await gs.locator("form details summary").first().click(); await gs.locator("[name=places]").fill("1");
    await gs.getByRole("button", { name: "Post event" }).click();
    await gs.waitForURL(/events\/\d+$/);
    const url = gs.url();
    await first.goto(url); await first.getByRole("button", { name: "I'm going" }).click(); await sees(first, "You are going");
    await next.goto(url); await next.getByRole("button", { name: "Join the waiting list" }).click(); await sees(next, "You are number 1 on the waiting list.");
    await dev.goto(url); await dev.getByRole("button", { name: "Join the waiting list" }).click(); await sees(dev, "You are number 2 on the waiting list.");
    await next.goto(base + "/me/activity"); await sees(next, "Waiting for someone"); await sees(next, "You are next.");
    await gs.goto(url + "/people"); await sees(gs, "2 people are on the waiting list.");
    await first.goto(url); await first.getByRole("button", { name: "I can't go" }).click(); await sure(first); await first.getByRole("button", { name: "Join the waiting list" }).waitFor();
    await next.goto(base + "/notifications"); await sees(next, "Waiting for you"); await next.getByRole("link", { name: /A place is free at One seat talk/ }).click();
    await next.waitForURL(url); await next.getByRole("button", { name: "Take the place" }).click(); await sees(next, "You are going");
    await dev.goto(url); await sees(dev, "You are number 1 on the waiting list.");
  }),
  step("the council teaches the app the names of a hall", async () => {
    const gs = await as("Mohit Saxena"), other = await as("Riya Sharma");
    await gs.goto(base + "/council"); await gs.getByRole("link", { name: "Halls" }).click(); await gs.waitForURL(/halls/);
    await gs.getByLabel("Name", { exact: true }).last().fill("Lecture Hall 77"); await gs.getByLabel("Other names (optional)").last().fill("LH 77");
    await gs.getByRole("button", { name: "Add the hall" }).click(); await sees(gs, "Also LH 77");
    await other.goto(base + "/council/halls"); await sees(other, "You can't open this");
  }),
  step("alerts are put away, brought back, and news can be turned off", async () => {
    const p = await as("Arjun Verma");
    await p.goto(base + "/notifications"); const row = p.locator("main form li").first(), text = (await row.locator("span > span").first().innerText()).trim();
    await p.getByRole("button", { name: "Edit" }).click(); await row.getByRole("checkbox").check(); await p.getByRole("button", { name: "Archive" }).click();
    await p.goto(base + "/notifications?show=archived"); await sees(p, text);
    await p.getByRole("button", { name: "Edit" }).click(); await p.getByRole("checkbox").first().check(); await p.getByRole("button", { name: "Put back" }).click();
    await p.goto(base + "/notifications"); await sees(p, text);
    await p.getByText("Choose your news").click(); await p.getByLabel("Clubs I follow").selectOption("off"); await p.getByRole("button", { name: "Save" }).click(); await sees(p, "Saved.");
    await p.reload(); assert.equal(await p.getByLabel("Clubs I follow").inputValue(), "off");
  }),
  step("a person signs out their other device", async () => {
    const here = await as("Nikhil Bansal"), there = await as("Nikhil Bansal");
    await here.goto(base + "/me"); await here.locator("#devices summary").click(); await here.getByRole("button", { name: "Sign out everywhere else" }).click(); await sure(here);
    await sees(here, "Only here"); await there.goto(base + "/me/activity"); await there.waitForURL(/signin/);
  }),
  step("a town is chosen with the keyboard, and a village stays as it is typed", async () => {
    const p = await as("Karan Singh");
    await p.goto(base + "/journeys/new"); const box = p.getByLabel("The other city");
    await box.fill(""); await box.pressSequentially("allaha"); await p.getByRole("option", { name: /Prayagraj/ }).first().waitFor();
    await box.press("ArrowDown"); await box.press("Enter"); assert.match(await box.inputValue(), /^Prayagraj/); assert.equal(await box.getAttribute("aria-expanded"), "false");
    await box.fill("Chhota Gaon Xyz"); await sees(p, "This place is not in our list."); assert.equal(await box.inputValue(), "Chhota Gaon Xyz");
  }),
  step("a visitor tries the app with sample data, and nothing leaves the page", async () => {
    const p = await as(null); await p.goto(base + "/"); await p.getByRole("link", { name: "Explore with sample data" }).click(); await p.waitForURL(/try/);
    const sent: string[] = []; p.on("request", r => { if (r.method() !== "GET") sent.push(r.url()); });
    await p.getByRole("button", { name: "CT2" }).click(); await p.getByRole("button", { name: "I'm going" }).click(); await p.getByRole("button", { name: "Show my pass" }).click(); await p.getByRole("button", { name: "Be the team: let in" }).click();
    await sees(p, "All three done."); assert.deepEqual(sent, []);
    await p.getByRole("link", { name: "See everything" }).click(); await p.getByLabel("What do you want to do?").fill("train"); await p.keyboard.press("Enter"); await sees(p, "Going home");
    await p.goto(base + "/explore?q=council"); assert.equal(await p.getByRole("link", { name: /^Council/ }).count(), 0);
  }),
]);
await step("someone who lost a thing is told when it is found", async () => {
  const lost = await as("Riya Sharma"), finder = await as("Kavya Nair");
  const post = async (p: Page, kind: string, title: string) => { await p.goto(base + `/pass-on/new?kind=${kind}`, { waitUntil: "networkidle" }); await p.locator("[name=title]").fill(title); await p.getByRole("button", { name: "Post it" }).click(); await p.waitForURL(/pass-on\/\d+$/); };
  await post(lost, "lost", "Grey umbrella"); await sees(lost, "Nothing like it has been found yet."); const mine = lost.url();
  await post(finder, "found", "An umbrella near the gate"); await sees(finder, "This may be it"); await sees(finder, "Grey umbrella");
  await lost.goto(base + "/notifications"); await lost.getByRole("link", { name: /Someone found “An umbrella near the gate”/ }).click(); await lost.waitForURL(/pass-on/); await sees(lost, "Is it yours?");
  await lost.goto(mine); await sees(lost, "This may be it");
});
// Last and alone, because it signs Neha out everywhere.
await step("a forgotten password is reset with a one-time link from the General Secretary", async () => {
    const gs = await as("Aditi Rao");
    await gs.goto(base + "/council?tab=people&who=neha");
    await gs.getByRole("button", { name: "New password link" }).click(); await sure(gs);
    const link = (await gs.getByText(/\/reset\/[a-f0-9]{64}/).textContent())!.trim();
    const n = await as(null);
    await n.goto(link);
    await n.getByLabel("New password").fill("neha-new-password");
    await n.getByRole("button", { name: "Set password and sign in" }).click();
    await sees(n, "Neha");
    const again = await as(null);
    await again.goto(link);
    await sees(again, "This link does not work");
  });
if (problems.length) { console.log("Errors in the browser:\n" + problems.join("\n")); process.exitCode = 1; }
await browser.close();
