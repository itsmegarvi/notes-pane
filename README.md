# notes-pane

Sticky notes for Claude Code, kept as coloured cards in a side pane next to
the chat. Add as many notes as you like, tick them off when they are done,
edit, recolour or delete them right in the pane or with the `/notes` command,
pick a theme, and hand any note to Claude as a prompt. Each conversation keeps
its own notes.

![The Notes pane in the Claude desktop app, Warm theme](docs/notes-pane.png)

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

## Updating

Marketplaces from outside Anthropic don't update by themselves, so a new
release reaches you only when you update.

**In a terminal session:** run `/plugin`, open **Marketplaces**, pick
**itsmegarvi**, choose **Update marketplace**, then run `/reload-plugins`.

**From a shell:**

```
claude plugin marketplace update itsmegarvi
claude plugin update notes-pane@itsmegarvi
```

The new version loads in your next session, or at once after `/reload-plugins`.

**Get updates automatically:** run `/plugin`, open **Marketplaces**, pick
**itsmegarvi** and turn auto-update on. A few minutes into a session Claude
Code then installs any new release and says
`Plugin updated: notes-pane · Run /reload-plugins to apply`.

**Hear about new releases:** on GitHub, click **Watch**, then **Custom**,
then **Releases**. Each version is listed under
[Releases](https://github.com/itsmegarvi/notes-pane/releases) with what changed.

## Use it

Type `/notes` to open the **Notes** pane. Each note is its own card, and new
notes take turns through six colours. On each card:

| Button | What it does |
| --- | --- |
| ✓ | mark the note done (↺ reopens it); done cards turn grey and move to the bottom |
| ✎ | edit the note in place, then press Enter (or **save** beside the field); **Cancel** leaves it as it was |
| 🎨 | switch the card to the next colour |
| ▶ | send the note to Claude as your prompt |
| ✕ | delete the note |

Type in **Add a note…** and press Enter to add one; **Clear done** removes
every ticked note; the **Theme** picker at the top changes the look. In the
desktop app and VS Code, the pane opens by itself when a session starts and
that chat has open notes.

From the chat box:

| Command | What it does |
| --- | --- |
| `/notes` | open the pane and list your notes |
| `/notes buy milk` | add a note (same as `/notes add buy milk`) |
| `/notes done 2` | tick off note 2 (several: `done 1 3`) |
| `/notes undo 2` | reopen note 2 |
| `/notes edit 2 new text` | change note 2 |
| `/notes color 2 pink` | colour note 2: yellow, pink, blue, green, purple or orange |
| `/notes theme` | show the current theme and list the others |
| `/notes theme ember` | switch theme |
| `/notes rm 2` | delete note 2 |
| `/notes clear` | delete every ticked note |
| `/notes do 2` | send note 2 to Claude as your prompt |
| `/notes finish ask` | what happens when Claude finishes a note: `manual`, `ask` or `auto` |
| `/notes import` | bring notes saved before 0.4.0 into this chat |

A note can start with one of these words. A command word acts only when what
follows fits it: `/notes check 2` ticks off note 2, while
`/notes check the endpoint` adds a note. `/notes add <text>` always adds.

You can also just name a note in any message, for example "do note 2 now" or
"notes 1 and 3": Claude is given the text of those notes alongside your
message. Numbers follow the pane's order (open notes first), so they shift when
you tick one off.

## Notes belong to each chat

Notes you add in a conversation stay with that conversation. A new chat starts
with an empty list, and resuming a conversation brings its notes back.
`/clear` starts a new conversation, so it starts a new list too; switching
chats in the same window switches the notes with it.

Your theme and your **When Claude finishes a note** setting are shared by
every chat.

**Coming from 0.3.0 or earlier:** notes you saved before are kept aside, not
shown in any chat. The pane shows how many there are with a **Bring them here**
button; click it, or run `/notes import`, in the chat you want them in. They
move into that chat once.

## When Claude finishes a note

When you ask Claude to do a note, Claude also gets that note's id and a
`tick_off_note` tool it may call once the work is fully done. Your setting
decides what that call does; set it with the **When Claude finishes a note**
picker in the pane or `/notes finish <mode>`:

| Mode | What happens |
| --- | --- |
| `manual` | nothing is ticked; Claude just tells you it finished |
| `ask` (default) | you're asked "Tick it off?" and choose **Tick it off** or **Leave it open** |
| `auto` | the note is ticked off at once, with a small notice |

Claude can only tick notes off; it can't add, edit or delete them.

## In the terminal (Claude Code CLI)

Everything works in the CLI too, with the same commands:

- `/notes` opens the pane and gives it the keyboard: **Tab** or the arrows
  move between buttons and fields, **Enter** presses, **Esc** closes it and
  returns to the prompt. In the fullscreen layout it docks beside the chat;
  otherwise it opens above the prompt.
- `/notes <text>`, `/notes done 2` and the rest work straight from the prompt
  without taking the keyboard.
- The status line shows how many notes are still open (`📌 2 open notes · /notes`).
- To reach the pane again later without a command, use **ctrl+x** then **tab**,
  or click it where your terminal supports the mouse.

## Themes

| Theme | Look |
| --- | --- |
| `warm` (default) | deep amber, wine, teal, moss, plum and terracotta cards with light text; made for dark mode |
| `ember` | darker still, with brighter glowing borders |
| `bold` | strong saturated colours with white text |
| `neon` | near-black cards with neon borders and text |
| `mono` | warm dark grey, no colour |
| `sticky` | light pastel sticky notes, for light mode |

A note keeps its colour name across themes; each theme paints the six colours
its own way. Your theme is saved between sessions.

## Where your notes live

Your notes are saved in a file on your own machine, in Claude Code's plugin
store:

```
~/.claude/plugins/store/notes-pane_itsmegarvi-c494599ef777.json
```

It's a small JSON file:

| Key | What it holds |
| --- | --- |
| `notes:<conversation id>` | one chat's notes |
| `chats` | when each chat's notes last changed, used for cleanup |
| `theme`, `finish` | your theme and finish setting, shared by every chat |
| `notes` | notes from before 0.4.0, until you bring them into a chat |

**Closing the app loses nothing.** Every add, tick, edit or delete is written
to the file at once. The copy in memory only draws the pane while a session
runs, and it's read back from the file whenever you open or resume a chat.
Your notes survive closing the app, quitting the CLI and restarting your
computer.

**How long notes are kept.** There's no time limit. A chat's notes are removed
only when you delete its last note, or when that chat falls outside the 200
chats whose notes changed most recently (the oldest go first).

Good to know:

- `/clear` starts a new conversation, so it starts an empty list. The earlier
  chat's notes are kept and come back when you resume that chat.
- Deleting a conversation in the app doesn't delete its notes from the file;
  they stay until the 200-chat cleanup removes them.
- Notes stay on this machine. They aren't synced to other computers, and the
  mod sends nothing anywhere by itself. Claude only sees a note when you run a
  `/notes` command or name a note in a message.

## License

MIT
