# caveman-toggle

A Claude Code mod that adds a 🗿 **Caveman** button to the footer (next to the model name). Click it (or type `/caveman`) for a small panel above the message box with six choices:

- **Off in this chat** / **On in this chat**
- **Off for all chats NOW** / **On for all chats NOW**: every chat, open ones included
- **Off for all chats going forward** / **On for all chats going forward**: chats started from now on; open chats keep their setting

The latest choice that applies to a chat wins.

Caveman = terse answers: answer first, short sentences, no filler or recaps; code, commands, paths, numbers and errors kept exact; warnings about risky actions stay in full sentences. Off = nothing added to the prompt.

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
