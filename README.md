# notes-pane

Sticky notes for Claude Code, kept in a side pane next to the chat. Add as many
notes as you like, tick them off when they are done, edit or delete them right
in the pane or with the `/notes` command, and hand any note to Claude as a
prompt.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install notes-pane --marketplace itsmegarvi/notes-pane
```

Answer `y` to add the marketplace, then pick a scope (user scope keeps it in
every session).

From a shell:

```
claude plugin install notes-pane --marketplace itsmegarvi/notes-pane
```

In the Claude desktop app, where `/plugin` does not run: click **+** next to
the prompt box, then **Plugins**, **Add marketplace** with
`itsmegarvi/notes-pane`, then **Add plugin**.

## Use it

Type `/notes` to open the **Notes** pane. In the pane:

- type in **Add a note…** and press Enter to add a note
- click ☐ to tick a note off (✓ unticks it); done notes move to the bottom, struck through
- click a note's text to edit it, then Enter or **Save**
- click ▶ to send the note to Claude as your prompt
- click ✕ to delete a note; **Clear done** removes every ticked note

From the chat box:

| Command | What it does |
| --- | --- |
| `/notes` | open the pane and list your notes |
| `/notes buy milk` | add a note (same as `/notes add buy milk`) |
| `/notes done 2` | tick off note 2 (several: `done 1 3`) |
| `/notes undo 2` | untick note 2 |
| `/notes edit 2 new text` | change note 2 |
| `/notes rm 2` | delete note 2 |
| `/notes clear` | delete every ticked note |
| `/notes do 2` | send note 2 to Claude as your prompt |

You can also just name a note in any message, for example "do note 2 now" or
"notes 1 and 3": Claude is given the text of those notes alongside your
message. Numbers follow the pane's order (open notes first), so they shift when
you tick one off.

## Where your notes live

Notes are saved on your own machine in Claude Code's plugin store and come
back in every session until you delete them. The mod sends nothing anywhere
by itself; Claude only sees a note when you run a `/notes` command or name a
note in a message. The pane opens by itself at the start of a session in the
desktop app or VS Code when you have open notes.

## License

MIT
