# caveman-toggle

A Claude Code mod that adds a 🗿 **Caveman** button to the footer (next to the model name). Click it for a small panel above the message box: turn caveman on/off in this chat, or **On for all chats** / **Off for all chats** (the latest choice wins). `/caveman` toggles this chat, `/caveman-all` asks for all chats. Caveman = terse answers: answer first, short sentences, no filler or recaps; code, commands, paths, numbers and errors kept exact; warnings about risky actions stay in full sentences. Off = nothing added to the prompt.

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
