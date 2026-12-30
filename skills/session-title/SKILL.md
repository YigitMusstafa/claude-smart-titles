---
name: session-title
description: Set, change or extend the title of a Claude Code session, or retitle old sessions. Use when the user says "rename this chat", "give this session a better title", "add that to the title", "my chat names are bad", "rename my old sessions", or asks how the automatic titles work or how to turn them off.
---

# Session title

Script: `node "${CLAUDE_PLUGIN_ROOT}/scripts/title.js"`

| Command | Effect |
|---|---|
| `rules` | Prints how a title should be written. Read it before writing one. |
| `set "<title>"` | Replaces the title. |
| `add "<new topic>"` | Appends ` + new topic`. |
| `set --force "<title>"` | Replaces a title the user set with `/rename`. |

## What the user may ask for

- **A specific title:** use their words exactly, with `set --force`.
- **One more topic:** use `add`. If it reports that the title is too long, shorten the topics and write the whole title again with `set`.
- **Old sessions:** transcripts are in `~/.claude/projects/<project>/<session-id>.jsonl`. Read the first and last user messages of each, show the user a list of old and new titles, and wait for approval. Then run `set` for each one with the environment variable `CLAUDE_CODE_SESSION_ID` set to that session's id.
- **How often the topic is checked:** `SMART_TITLES_EVERY` under `env` in `~/.claude/settings.json`. The default is 4 messages; 0 turns the check off.
- **Turning it off:** `/plugin disable smart-titles`.

A new title shows in the open window after the user's next message.
