# caveman-toggle

A Claude Code mod that adds a 🗿 button to the footer (next to the model name). Click it, or type `/caveman-menu`, for a small panel above the message box with two kinds of caveman.

## Lite: answer style only
Adds caveman's answer-style rules to the system prompt: answer first, short sentences, no filler or recaps. Code, commands, paths, numbers and errors are kept exact, and warnings about risky actions stay in full sentences.
- **This chat**: Off / On
- **All chats · now**: every chat, open ones included
- **All chats · going forward**: chats started from now on; open chats keep theirs

The latest choice that applies to a chat wins. Off adds nothing.

## Heavy: the full caveman tool
Turns on [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) itself, machine-wide:
- its Claude Code plugin: `/caveman`, `/ultracave`, `/megacave`, `/caveman-compress` and the rest;
- its shell-output shrinking hook, written bash-safe into `~/.claude/settings.json`; the exact output can be recovered with `caveman retrieve`.

Restart open chats to apply it. One-time setup for Heavy:

```
npm i -g @caveman-ai/cli
caveman setup --install
caveman tools mcp install claude
claude plugin marketplace add JuliusBrussee/caveman
claude plugin install caveman@caveman
```

caveman's proxy (`caveman claude`, or `caveman enable claude`) is separate: it is not wired by this mod. caveman's CLI sends usage counts by default (`caveman telemetry off`).

## Install

At the prompt of a terminal session:

```
/plugin install caveman-toggle --marketplace caoboyeehaw/claude-caveman-toggle
```

Answer `y` to add the marketplace, then pick a scope (user = every project).

From a shell:

```
claude plugin install caveman-toggle --marketplace caoboyeehaw/claude-caveman-toggle
```

Restart Claude afterwards.
