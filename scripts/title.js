#!/usr/bin/env node
// Session titles written by the model that does the work.
//
//   node title.js set "<title>"   title this session, replacing the current title
//   node title.js add "<topic>"   append " + topic" to the current title
//   node title.js rules           print the title rules
//   node title.js hook            SessionStart and UserPromptSubmit hook
//
// Titles the user set with /rename are left alone. Headless runs (claude -p) are skipped.

"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const CONFIG = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const STATE = path.join(CONFIG, "smart-titles", "sessions");
const SCRIPT = `node "${__filename.replace(/\\/g, "/")}"`;

const MAX_TITLE = 60; // one topic
const MAX_COMBINED = 110; // "a + b + c"
const MAX_TOPIC = 40; // a topic added later
const KEEP_DAYS = 60;
const JOIN = " + ";
const every = Number.parseInt(process.env.SMART_TITLES_EVERY ?? "4", 10);
const EVERY = Number.isNaN(every) ? 4 : every; // 0 turns the topic check off

const RULES = `Session title: you name this session. The automatic title only sees the first message, so it is often vague. As soon as you understand what the work is, run this ONCE, alongside your other tool calls:
${SCRIPT} set "<title>"
Write 3-7 words in the language the user writes in, concrete enough to recognise in a list months later. Put the distinctive part first (ticket, customer, screen, file, tool), then the work being done. Fix typos and dictation errors; if you are not sure what a word should be, leave it out. Do not copy the user's sentence, and avoid filler such as "issue", "question about" or "help with". Good: "Empty cart 500 at checkout", "Postgres 17 upgrade plan". Bad: "Code question", "Database issue".
If the session later moves to separate work, keep the title and add to it: ${SCRIPT} add "<new topic>". Do not mention any of this to the user, and do not title a session that is only a greeting.`;

const topicCheck = (title) => `Session title check (do not mention it to the user). The title is now "${title}". If the session has moved to SEPARATE work that this title does not cover, run once:
${SCRIPT} add "<new topic>"
Write the topic in 2-5 concrete words, in the same language as the title. More of the same work, its details, fixes, tests, commit or release are NOT a new topic; in that case do nothing.`;

const validId = (id) => /^[0-9a-f-]{36}$/i.test(id || "");
const stateFile = (id) => path.join(STATE, `${id}.json`);
const clean = (text) => (text || "").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
const length = (text) => [...text].length;

function load(id) {
  try {
    return JSON.parse(fs.readFileSync(stateFile(id), "utf8"));
  } catch {
    return null;
  }
}

function save(id, state) {
  fs.mkdirSync(STATE, { recursive: true });
  fs.writeFileSync(stateFile(id), JSON.stringify(state) + "\n", "utf8");
}

function finish(message, code) {
  console.log(message);
  process.exitCode = code;
}

function findTranscript(id) {
  const projects = path.join(CONFIG, "projects");
  if (!fs.existsSync(projects)) return null;
  for (const project of fs.readdirSync(projects)) {
    const file = path.join(projects, project, `${id}.jsonl`);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

function lastCustomTitle(transcript) {
  let title = null;
  for (const line of fs.readFileSync(transcript, "utf8").split("\n")) {
    if (!line.startsWith('{"type":"custom-title"')) continue;
    try {
      title = JSON.parse(line).customTitle || null;
    } catch {}
  }
  return title;
}

// /clear carries a custom title into the new session. If the title is one of ours, the new
// session gets its own.
function isOurs(title) {
  try {
    return fs.readdirSync(STATE).some((f) => (load(path.basename(f, ".json"))?.titles ?? []).includes(title));
  } catch {
    return false;
  }
}

function set(text, force) {
  const id = process.env.CLAUDE_CODE_SESSION_ID;
  const title = clean(text);
  const max = title.includes(JOIN) ? MAX_COMBINED : MAX_TITLE;
  if (!validId(id)) return finish("No session id found, so no title was set.", 1);
  if (!title) return finish('Usage: title.js set "<title>"', 1);
  if (length(title) > max) return finish(`Keep the title under ${max} characters.`, 1);
  const transcript = findTranscript(id);
  if (!transcript) return finish("Session transcript not found, so no title was set.", 1);

  const state = load(id);
  const current = lastCustomTitle(transcript);
  if (!force && current && !state?.titles.includes(current)) {
    return finish(`The user named this session "${current}", so it was left alone. If the user asked for this change: set --force "<title>"`, 0);
  }
  // The same kind of line that /rename writes.
  fs.appendFileSync(transcript, JSON.stringify({ type: "custom-title", customTitle: title, sessionId: id }) + "\n", "utf8");
  save(id, { title, titles: [...new Set([...(state?.titles ?? []), title])], applied: false, count: 0 });
  finish(`Title set: ${title}`, 0);
}

function add(text) {
  const topic = clean(text).replace(/^\+\s*/, "");
  const state = load(process.env.CLAUDE_CODE_SESSION_ID);
  if (!topic) return finish('Usage: title.js add "<new topic>"', 1);
  if (!state?.title) return set(topic);
  if (state.title.split(JOIN).some((t) => t.toLowerCase() === topic.toLowerCase())) {
    return finish(`Already in the title: ${state.title}`, 0);
  }
  if (length(topic) > MAX_TOPIC) return finish(`Keep an added topic under ${MAX_TOPIC} characters.`, 1);
  const title = state.title + JOIN + topic;
  if (length(title) > MAX_COMBINED) {
    return finish(`The title would pass ${MAX_COMBINED} characters. Shorten the topics, merge related ones, and rewrite it: ${SCRIPT} set "<topic + topic>". It would be: ${title}`, 1);
  }
  set(title);
}

function hook() {
  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  const id = input.session_id;
  const headless = (process.env.CLAUDE_CODE_ENTRYPOINT || "").startsWith("sdk");
  if (!validId(id) || (headless && !process.env.SMART_TITLES_HEADLESS)) return;
  const reply = (output) =>
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, ...output } }));
  const state = load(id);

  if (input.hook_event_name === "SessionStart") {
    prune();
    if (state?.title) return;
    if (input.session_title) {
      if (!isOurs(input.session_title)) return;
      save(id, { title: null, titles: [input.session_title], applied: true, count: 0 });
    }
    return reply({ additionalContext: RULES });
  }

  if (input.hook_event_name !== "UserPromptSubmit") return;
  if (input.session_title && !state?.titles.includes(input.session_title)) return; // named by the user
  if (/^\s*(\/|<task-notification)/.test(input.prompt || "")) return;

  const next = { title: null, titles: [], applied: true, count: 0, ...state };
  const output = {};
  if (next.title && !next.applied) {
    output.sessionTitle = next.title;
    next.applied = true;
  }
  next.count += 1;
  if (EVERY > 0 && next.count >= EVERY) {
    output.additionalContext = next.title ? topicCheck(next.title) : RULES;
    next.count = 0;
  }
  save(id, next);
  if (Object.keys(output).length) reply(output);
}

function prune() {
  try {
    const limit = Date.now() - KEEP_DAYS * 864e5;
    for (const f of fs.readdirSync(STATE)) {
      const file = path.join(STATE, f);
      if (f.endsWith(".json") && fs.statSync(file).mtimeMs < limit) fs.unlinkSync(file);
    }
  } catch {}
}

const [command, ...rest] = process.argv.slice(2);
const words = rest.filter((w) => w !== "--force").join(" ");
if (command === "hook") {
  // A hook must never get in the way of the session.
  try {
    hook();
  } catch {}
} else if (command === "set") set(words, rest.includes("--force"));
else if (command === "add") add(words);
else if (command === "rules") finish(RULES, 0);
else finish('Usage: title.js set "<title>" | add "<new topic>" | rules', 1);
