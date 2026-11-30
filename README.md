# caveman-toggle

A Claude Code mod that adds a 🗿 **Caveman** button to the footer (next to the model name). Click it, or type `/caveman`, to toggle (this chat); **🗿 All chats…** (or `/caveman-all`) asks whether to turn it on or off in every chat. The latest choice wins. It toggles terse "caveman" answers: answer first, short sentences, no filler or recaps; code, commands, paths, numbers and errors kept exact; warnings about risky actions stay in full sentences. Off = nothing added to the prompt.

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
