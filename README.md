![Three strips of label tape on a filing cabinet drawer: Empty cart 500 at checkout, + Stripe retries, + Invoice PDF](assets/hero.svg)

# Smart titles for Claude Code

A plugin that names your Claude Code sessions after the work in them, so you can find the right one in `/resume` weeks later. When a session moves on to something else, the new topic is added to the title.

[Türkçe](README.tr.md)

## Why

Claude Code titles a session by having a small model summarise your first message. At that point nobody knows what the work is yet, so you get vague titles, and typos and dictation errors end up in the list.

This plugin asks the model doing the work to write the title, once it understands the task.

| You start with | Then the title is |
|---|---|
| "hey can you look at something, checkout is broken again" | Empty cart 500 at checkout |
| "ok next, stripe sends the same webhook twice" | Empty cart 500 at checkout + Stripe retries |
| "also the invoice pdf cuts off the last row" | Empty cart 500 at checkout + Stripe retries + Invoice PDF |

## Install

In Claude Code:

```
/plugin marketplace add YigitMusstafa/claude-smart-titles
/plugin install smart-titles@yigitmusstafa
```

You need [Node.js](https://nodejs.org) 18 or newer on your `PATH`. There is nothing else to install or configure.

## What it does

- **Names the session** when the work is clear, in the language you write in.
- **Checks the topic every 4 messages.** Separate work is added with a `+`. Fixes, tests and commits for the same work are not.
- **Keeps titles readable.** Past 110 characters, Claude shortens the topics and rewrites the title.
- **Leaves your own names alone.** A title you set with `/rename` is never changed unless you ask.
- **Skips scripts.** Headless `claude -p` runs are not touched.

You can also just ask: "call this session X", "add the PDF fix to the title", or "rename my old sessions". For old sessions, Claude shows you the list of new titles before it changes any.

## Settings

The topic check runs every 4 messages. To change that, add this to `~/.claude/settings.json`:

```json
{
  "env": { "SMART_TITLES_EVERY": "8" }
}
```

`0` turns the check off; sessions still get their first title.

## How it works

Two hooks run one small script with no dependencies.

1. `SessionStart` gives Claude the rules for a good title and the command that sets it.
2. Claude runs the command when it understands the work. The title is saved in the session's transcript, the same way `/rename` saves it.
3. `UserPromptSubmit` shows the new title in the open window, and asks Claude about the topic on every 4th message.

The script makes no network requests. It keeps a small file for each session in `~/.claude/smart-titles` and deletes it after 60 days. The rules add a few hundred tokens to each session, and each topic check adds a little over a hundred.

## Good to know

- A new title appears in the open window after your next message.
- In a session that was already open when you installed the plugin, the title can take up to 4 messages to appear.
- Titles are written by a model, so an occasional one will miss. Say what you want instead and it will be changed.

## Uninstall

```
/plugin uninstall smart-titles@yigitmusstafa
```

Existing titles stay. You can delete `~/.claude/smart-titles`.

## Development

```
node --test test/title.test.js
claude --plugin-dir .
```

[MIT](LICENSE). This is an independent project, not affiliated with Anthropic.
