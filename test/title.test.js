"use strict";
const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const SCRIPT = path.join(__dirname, "..", "scripts", "title.js");
const ID = "11111111-2222-4333-8444-555555555555";
const OTHER = "11111111-2222-4333-8444-666666666666";
let config, transcript;

beforeEach(() => {
  config = fs.mkdtempSync(path.join(os.tmpdir(), "smart-titles-"));
  const project = path.join(config, "projects", "demo");
  fs.mkdirSync(project, { recursive: true });
  transcript = path.join(project, `${ID}.jsonl`);
  fs.writeFileSync(transcript, '{"type":"user"}\n');
});
afterEach(() => fs.rmSync(config, { recursive: true, force: true }));

function run(args, { input, env = {} } = {}) {
  const base = { ...process.env, CLAUDE_CONFIG_DIR: config, CLAUDE_CODE_SESSION_ID: ID, CLAUDE_CODE_ENTRYPOINT: "cli" };
  delete base.SMART_TITLES_EVERY;
  delete base.SMART_TITLES_HEADLESS;
  return spawnSync(process.execPath, [SCRIPT, ...args], { input, encoding: "utf8", env: { ...base, ...env } });
}
function hook(event, fields = {}, env) {
  const { stdout, status } = run(["hook"], { input: JSON.stringify({ hook_event_name: event, session_id: ID, ...fields }), env });
  assert.equal(status, 0);
  return stdout ? JSON.parse(stdout).hookSpecificOutput : null;
}
const prompt = (fields, env) => hook("UserPromptSubmit", { prompt: "hi", ...fields }, env);
const titles = () => fs.readFileSync(transcript, "utf8").split("\n").filter((l) => l.includes("custom-title")).map((l) => JSON.parse(l).customTitle);

test("a new session gets the title rules", () => {
  assert.match(hook("SessionStart", { source: "startup" }).additionalContext, /title\.js" set/);
});

test("headless runs are skipped", () => {
  assert.equal(hook("SessionStart", {}, { CLAUDE_CODE_ENTRYPOINT: "sdk-cli" }), null);
});

test("set writes the title, and the next message applies it once", () => {
  assert.equal(run(["set", "Empty cart 500 at checkout"]).status, 0);
  assert.deepEqual(titles(), ["Empty cart 500 at checkout"]);
  assert.equal(prompt().sessionTitle, "Empty cart 500 at checkout");
  assert.equal(prompt({ session_title: "Empty cart 500 at checkout" }), null);
});

test("add joins topics and ignores one that is already there", () => {
  run(["set", "Empty cart 500 at checkout"]);
  run(["add", "Stripe retries"]);
  run(["add", "stripe RETRIES"]);
  assert.equal(titles().at(-1), "Empty cart 500 at checkout + Stripe retries");
  assert.equal(titles().length, 2);
});

test("add refuses long topics and titles that grow too long", () => {
  run(["set", "Empty cart 500 at checkout"]);
  assert.equal(run(["add", "x".repeat(41)]).status, 1);
  run(["add", "a".repeat(40)]);
  const { status, stdout } = run(["add", "b".repeat(39)]);
  assert.equal(status, 1);
  assert.match(stdout, /Shorten the topics/);
  assert.equal(titles().length, 2);
});

test("the topic check comes every 4th message", () => {
  run(["set", "Empty cart 500 at checkout"]);
  const replies = [1, 2, 3, 4, 5].map(() => prompt()?.additionalContext);
  assert.deepEqual(replies.map(Boolean), [false, false, false, true, false]);
  assert.match(replies[3], /Empty cart 500 at checkout/);
});

test("SMART_TITLES_EVERY changes the interval, and 0 turns the check off", () => {
  run(["set", "Empty cart 500 at checkout"]);
  assert.ok(prompt({}, { SMART_TITLES_EVERY: "1" }).additionalContext);
  for (let i = 0; i < 6; i++) assert.equal(prompt({}, { SMART_TITLES_EVERY: "0" }), null);
});

test("slash commands do not count as messages", () => {
  for (let i = 0; i < 6; i++) assert.equal(prompt({ prompt: "/compact" }), null);
});

test("a title set with /rename is left alone unless forced", () => {
  fs.appendFileSync(transcript, JSON.stringify({ type: "custom-title", customTitle: "Mine", sessionId: ID }) + "\n");
  assert.equal(hook("SessionStart", { session_title: "Mine" }), null);
  for (let i = 0; i < 6; i++) assert.equal(prompt({ session_title: "Mine" }), null);
  run(["set", "Something else"]);
  assert.deepEqual(titles(), ["Mine"]);
  run(["set", "--force", "Something else"]);
  assert.equal(titles().at(-1), "Something else");
});

test("a session that inherits our title through /clear is titled again", () => {
  run(["set", "Empty cart 500 at checkout"]);
  const out = hook("SessionStart", { session_id: OTHER, source: "clear", session_title: "Empty cart 500 at checkout" });
  assert.match(out.additionalContext, /Session title/);
});

test("broken hook input never fails the session", () => {
  const { status, stdout } = run(["hook"], { input: "not json" });
  assert.equal(status, 0);
  assert.equal(stdout, "");
});
