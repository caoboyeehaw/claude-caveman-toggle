# caveman-toggle

A Claude Code mod that adds a 🗿 button to the footer (next to the model name). Click it, or type `/caveman-menu`, for a small panel above the message box with two kinds of caveman.

## Lite: answer style only
Adds caveman's answer-style rules to the system prompt: answer first, short sentences, no filler or recaps. Code, commands, paths, numbers and errors are kept exact, and warnings about risky actions stay in full sentences.
- **This chat**: Off / On
- **All chats · now**: every chat, open ones included
- **All chats · going forward**: chats started from now on; open chats keep theirs

The latest choice that applies to a chat wins. Off adds nothing.

## Heavy: everything caveman does
Turns the real [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) fully on, for every chat on the machine:
- its Claude Code plugin: `/caveman`, `/ultracave`, `/megacave`, `/caveman-compress`, the cavecrew agents and its skills;
- `caveman enable claude`: its local proxy (input and output compression, waste fixes), its native hooks (the proxy starts itself from them), output recovery over MCP, and its scripts.

Heavy On turns Lite off. Off runs `caveman disable claude`, disables the plugin and removes the old Bash shrink-hook entry that 0.10.x wrote into `~/.claude/settings.json` (Off leaves the CLI and plugin installed; `npm uninstall -g @caveman-ai/cli` and `claude plugin uninstall caveman@caveman` remove them). New chats pick up a change; open chats need a restart to load Heavy, and none to drop it.

Setup is automatic: the first time you turn Heavy on, the mod asks once, then installs whatever is missing -
`npm i -g @caveman-ai/cli`, `caveman setup --yes`, the `JuliusBrussee/caveman` marketplace and the `caveman@caveman`
plugin - showing each step in the menu, and turns Heavy on. Needs Node.js / npm on PATH. To do it by hand instead:

```
npm i -g @caveman-ai/cli
caveman setup --yes
claude plugin marketplace add JuliusBrussee/caveman
claude plugin install caveman@caveman
```

Routing (model picking) also needs a caveman account: `caveman login`. caveman sends usage counts by default (`caveman telemetry off`).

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
