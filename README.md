# notes-pane

Sticky notes for Claude Code, kept as coloured cards in a side pane next to
the chat. Add as many notes as you like, tick them off when they are done,
edit, recolour or delete them right in the pane or with the `/notes` command,
pick a theme, and hand any note to Claude as a prompt.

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
| ✎ | edit the note in place, then Enter or **Save** |
| 🎨 | switch the card to the next colour |
| ▶ | send the note to Claude as your prompt |
| ✕ | delete the note |

Type in **Add a note…** and press Enter to add one; **Clear done** removes
every ticked note; the **Theme** picker at the top changes the look.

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

You can also just name a note in any message, for example "do note 2 now" or
"notes 1 and 3": Claude is given the text of those notes alongside your
message. Numbers follow the pane's order (open notes first), so they shift when
you tick one off.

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

Notes and your theme are saved on your own machine in Claude Code's plugin
store and come back in every session until you delete them. The mod sends
nothing anywhere by itself; Claude only sees a note when you run a `/notes`
command or name a note in a message. The pane opens by itself at the start of
a session in the desktop app or VS Code when you have open notes.

## License

MIT
