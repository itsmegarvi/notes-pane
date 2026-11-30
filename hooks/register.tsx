import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Note } from '../types'

const PANE = 'notes'
const TITLE = 'Notes'
const STORE_KEY = 'notes'
const THEME_KEY = 'theme'

// Change the tag when a Note's fields change in a way old values can't meet:
// it declines what an earlier version stored, which outlives a reload.
const notes = atom({ plugin: 'notes-pane', key: 'notes' } as const, [], {
  shape: 'notes-1',
})
const editing = atom({ plugin: 'notes-pane', key: 'editing' } as const, null)
const draft = atom({ plugin: 'notes-pane', key: 'draft' } as const, '')
const editDraft = atom({ plugin: 'notes-pane', key: 'editDraft' } as const, '')
const theme = atom({ plugin: 'notes-pane', key: 'theme' } as const, 'warm')

// ---------------------------------------------------------------- colours

const COLORS = ['yellow', 'pink', 'blue', 'green', 'purple', 'orange'] as const
type ColorName = (typeof COLORS)[number]
type Swatch = { bg: string; fg: string; border: string }
type Theme = { label: string; swatches: Record<ColorName, Swatch>; done: Swatch }

const isColor = (word: string): word is ColorName =>
  (COLORS as readonly string[]).includes(word)

// Each theme paints the same six colour names its own way, so a note keeps
// its colour across themes.
const THEMES: Record<string, Theme> = {
  // Deep, warm tones with light text: easy on the eyes in dark mode.
  warm: {
    label: 'Warm',
    swatches: {
      yellow: { bg: '#4A3A12', fg: '#FFE7A3', border: '#B8892B' },
      pink: { bg: '#4A1F2C', fg: '#FFC7D6', border: '#B4536F' },
      blue: { bg: '#1E3340', fg: '#CDE6F2', border: '#4E8BA6' },
      green: { bg: '#2F3B1E', fg: '#DCEBB8', border: '#7A9440' },
      purple: { bg: '#3A2342', fg: '#EBCFF5', border: '#8E5BA3' },
      orange: { bg: '#4D2716', fg: '#FFD2B3', border: '#C0673A' },
    },
    done: { bg: '#2A2522', fg: '#8C8079', border: '#4A403A' },
  },
  // Darker still, with a glowing warm edge.
  ember: {
    label: 'Ember',
    swatches: {
      yellow: { bg: '#3A2A05', fg: '#FFD166', border: '#FFB703' },
      pink: { bg: '#3D0F1E', fg: '#FF8FAB', border: '#E05780' },
      blue: { bg: '#0E2236', fg: '#8ECAE6', border: '#219EBC' },
      green: { bg: '#1B2A12', fg: '#B5E48C', border: '#76C893' },
      purple: { bg: '#2A1238', fg: '#D0A2F7', border: '#9D4EDD' },
      orange: { bg: '#3A1606', fg: '#FFB38A', border: '#FB8500' },
    },
    done: { bg: '#1C1917', fg: '#78716C', border: '#3F3A36' },
  },
  sticky: {
    label: 'Sticky (light)',
    swatches: {
      yellow: { bg: '#FFF3A3', fg: '#4A3F00', border: '#E6C700' },
      pink: { bg: '#FFD1DC', fg: '#5A1A2B', border: '#F28AA6' },
      blue: { bg: '#CFE8FF', fg: '#0F3557', border: '#6DB3F2' },
      green: { bg: '#D2F4C9', fg: '#1E4A14', border: '#7CCB6A' },
      purple: { bg: '#E4D7FF', fg: '#2F1C5C', border: '#A68AF0' },
      orange: { bg: '#FFDDBF', fg: '#5A2E06', border: '#F5A25D' },
    },
    done: { bg: '#ECECEC', fg: '#8A8A8A', border: '#C8C8C8' },
  },
  bold: {
    label: 'Bold',
    swatches: {
      yellow: { bg: '#F4B400', fg: '#2B2100', border: '#C99400' },
      pink: { bg: '#E91E63', fg: '#FFFFFF', border: '#B0154A' },
      blue: { bg: '#1E88E5', fg: '#FFFFFF', border: '#1565C0' },
      green: { bg: '#2E7D32', fg: '#FFFFFF', border: '#1B5E20' },
      purple: { bg: '#7B1FA2', fg: '#FFFFFF', border: '#4A148C' },
      orange: { bg: '#EF6C00', fg: '#FFFFFF', border: '#BF5600' },
    },
    done: { bg: '#9E9E9E', fg: '#F5F5F5', border: '#757575' },
  },
  neon: {
    label: 'Neon',
    swatches: {
      yellow: { bg: '#15151F', fg: '#FFE600', border: '#FFE600' },
      pink: { bg: '#15151F', fg: '#FF2E97', border: '#FF2E97' },
      blue: { bg: '#15151F', fg: '#00D1FF', border: '#00D1FF' },
      green: { bg: '#15151F', fg: '#39FF14', border: '#39FF14' },
      purple: { bg: '#15151F', fg: '#B76EFF', border: '#B76EFF' },
      orange: { bg: '#15151F', fg: '#FF8A00', border: '#FF8A00' },
    },
    done: { bg: '#15151F', fg: '#6B6B80', border: '#3A3A4A' },
  },
  mono: {
    label: 'Mono',
    swatches: Object.fromEntries(
      COLORS.map(name => [name, { bg: '#2B2724', fg: '#E8E0D8', border: '#5A514A' }]),
    ) as Record<ColorName, Swatch>,
    done: { bg: '#211E1C', fg: '#7A716A', border: '#3A3430' },
  },
}
const THEME_NAMES = Object.keys(THEMES)

const themeOf = (name: string): Theme => THEMES[name] ?? THEMES.warm!

const swatchOf = (look: Theme, note: Note): Swatch =>
  note.isDone ? look.done : look.swatches[isColor(note.color ?? '') ? (note.color as ColorName) : 'yellow']

// The colour after `color`, so notes added one after another differ.
const nextColor = (color?: string): ColorName =>
  COLORS[(COLORS.indexOf(isColor(color ?? '') ? (color as ColorName) : 'orange') + 1) % COLORS.length]!

// ---------------------------------------------------------------- help

const HELP = [
  'Usage:',
  '  /notes                   open the pane and list notes',
  '  /notes <text>            add a note (same as /notes add <text>)',
  '  /notes done <n> [n…]     tick notes off',
  '  /notes undo <n> [n…]     mark notes not done',
  '  /notes edit <n> <text>   change a note',
  '  /notes rm <n> [n…]       delete notes',
  '  /notes clear             delete every done note',
  '  /notes do <n>            send a note to Claude as your prompt',
  `  /notes color <n> <c>     colour a note: ${COLORS.join(', ')}`,
  `  /notes theme [name]      show or change the theme: ${THEME_NAMES.join(', ')}`,
  '',
  'In any message, "note 3" (or "note #3", "notes 2 and 3") lets Claude read those notes.',
].join('\n')

// "note 3", "note #3", "note number 3", "notes 2, 3 and 5"; not "footnote 3".
const REFERENCE = /\bnotes?\s*(?:number|num|no\.?)?\s*#?\s*(\d+(?:\s*(?:,|and|&)\s*#?\s*\d+)*)\b/gi

function referenced(text: string): number[] {
  const found = new Set<number>()
  for (const match of text.matchAll(REFERENCE)) {
    for (const digits of match[1]?.match(/\d+/g) ?? []) {
      found.add(Number(digits))
    }
  }

  return [...found]
}

// Open notes first, done notes after: the numbers the pane shows and the
// commands take.
const ordered = (list: Note[]): Note[] => [
  ...list.filter(note => !note.isDone),
  ...list.filter(note => note.isDone),
]

// What the store holds came from an earlier session: keep only well-formed notes.
function clean(value: unknown): Note[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.flatMap(item => {
    const one = item as Partial<Note> | null
    if (!one || typeof one.id !== 'string' || typeof one.text !== 'string') {
      return []
    }

    return [
      {
        id: one.id,
        text: one.text,
        isDone: one.isDone === true,
        createdAt: typeof one.createdAt === 'number' ? one.createdAt : 0,
        ...(typeof one.color === 'string' && isColor(one.color) ? { color: one.color } : {}),
      },
    ]
  })
}

// ---------------------------------------------------------------- changes

// Every change goes through here: the session's state for the pane, the
// store so the notes are there in the next session.
async function change($: EngineInterface, fn: (list: Note[]) => Note[]) {
  let after: Note[] = []
  await update($, notes, list => (after = fn(list ?? [])))
  await $.store.set(STORE_KEY, after)

  return after
}

async function addNote($: EngineInterface, raw: string): Promise<Note | null> {
  const text = raw.trim()
  if (!text) {
    return null
  }

  const createdAt = await $.clock.now()
  const id = `${createdAt}-${Math.random().toString(36).slice(2, 8)}`
  const after = await change($, list => [
    ...list,
    { id, text, isDone: false, createdAt, color: nextColor(list.at(-1)?.color) },
  ])

  return after.find(note => note.id === id) ?? null
}

const setDone = ($: EngineInterface, ids: string[], isDone: boolean) =>
  change($, list =>
    list.map(note => (ids.includes(note.id) ? { ...note, isDone } : note)),
  )

// Flips from the value held now, not one a drawing captured: two quick
// presses both land.
const toggle = ($: EngineInterface, id: string) =>
  change($, list =>
    list.map(note => (note.id === id ? { ...note, isDone: !note.isDone } : note)),
  )

const setColor = ($: EngineInterface, id: string, color: ColorName) =>
  change($, list => list.map(note => (note.id === id ? { ...note, color } : note)))

const cycleColor = ($: EngineInterface, id: string) =>
  change($, list =>
    list.map(note => (note.id === id ? { ...note, color: nextColor(note.color) } : note)),
  )

async function setTheme($: EngineInterface, name: string) {
  if (!THEMES[name]) {
    return
  }
  await update($, theme, () => name)
  await $.store.set(THEME_KEY, name)
}

async function clearDone($: EngineInterface): Promise<number> {
  const done = (await read($, notes)).filter(note => note.isDone)
  await removeNotes($, done.map(note => note.id))

  return done.length
}

const setText = ($: EngineInterface, id: string, text: string) =>
  change($, list => list.map(note => (note.id === id ? { ...note, text } : note)))

async function removeNotes($: EngineInterface, ids: string[]) {
  await change($, list => list.filter(note => !ids.includes(note.id)))
  await update($, editing, current => (current && ids.includes(current) ? null : current))
}

async function startEdit($: EngineInterface, note: Note) {
  await update($, editDraft, () => note.text)
  await update($, editing, () => note.id)
}

async function saveEdit($: EngineInterface, id: string, raw: string) {
  const text = raw.trim()
  if (text) {
    await setText($, id, text)
  }
  await update($, editing, () => null)
}

// Sends the note as the person's own prompt. It runs once Claude is idle,
// so nothing waits on it here.
function sendNote($: EngineInterface, note: Note) {
  void $.prompt
    .submit({ text: `From my notes: ${note.text}`, asUser: true })
    .catch(() => $.ui.toast('Could not send that note to Claude.'))
}

// ---------------------------------------------------------------- commands

function listText(list: Note[]): string {
  const shown = ordered(list)
  if (shown.length === 0) {
    return 'No notes yet. Add one with /notes <text>.'
  }

  const open = shown.filter(note => !note.isDone).length
  const lines = shown.map(
    (note, i) => `${i + 1}. ${note.isDone ? '✓' : '☐'} ${note.text}`,
  )

  return [`Notes (${open} open, ${shown.length - open} done):`, ...lines].join('\n')
}

// Turns "2 4" into the notes shown at those numbers; names any that don't exist.
function pick(list: Note[], args: string): { found: Note[]; bad: string[] } {
  const shown = ordered(list)
  const found: Note[] = []
  const bad: string[] = []
  for (const word of args.split(/[\s,]+/).filter(Boolean)) {
    const n = Number(word)
    const note = Number.isInteger(n) ? shown[n - 1] : undefined
    if (note) {
      found.push(note)
    } else {
      bad.push(word)
    }
  }

  return { found, bad }
}

async function runCommand($: EngineInterface, args: string): Promise<string> {
  const verb = args.split(/\s+/)[0]?.toLowerCase() ?? ''
  const rest = args.slice(verb.length).trim()
  const list = await read($, notes)

  switch (verb) {
    case '':
    case 'list':
    case 'ls':
      return listText(list)

    case 'help':
      return HELP

    case 'add': {
      const note = await addNote($, rest)

      return note ? `Added: ${note.text}` : 'Usage: /notes add <text>'
    }

    case 'done':
    case 'tick':
    case 'check':
    case 'undo':
    case 'untick':
    case 'reopen':
    case 'rm':
    case 'remove':
    case 'delete':
    case 'del': {
      const { found, bad } = pick(list, rest)
      if (found.length === 0) {
        return `No note numbered ${bad.join(', ') || '(none given)'}.\n\n${listText(list)}`
      }
      const ids = found.map(note => note.id)
      const isRemove = ['rm', 'remove', 'delete', 'del'].includes(verb)
      const isDone = ['done', 'tick', 'check'].includes(verb)
      if (isRemove) {
        await removeNotes($, ids)
      } else {
        await setDone($, ids, isDone)
      }
      const did = isRemove ? 'Deleted' : isDone ? 'Ticked off' : 'Reopened'
      const skipped = bad.length ? ` (no note numbered ${bad.join(', ')})` : ''

      return `${did}: ${found.map(note => note.text).join('; ')}${skipped}`
    }

    case 'do':
    case 'run':
    case 'ask':
    case 'send': {
      const { found } = pick(list, rest.split(/\s+/)[0] ?? '')
      const note = found[0]
      if (!note) {
        return `Usage: /notes do <n>\n\n${listText(list)}`
      }
      sendNote($, note)

      return `Sending note ${rest.split(/\s+/)[0]} to Claude: ${note.text}`
    }

    case 'color':
    case 'colour': {
      const [num = '', word = ''] = rest.split(/\s+/)
      const color = word.toLowerCase()
      const note = pick(list, num).found[0]
      if (!note || !isColor(color)) {
        return `Usage: /notes color <n> <${COLORS.join('|')}>`
      }
      await setColor($, note.id, color)

      return `Note ${num} is now ${color}.`
    }

    case 'theme': {
      const name = rest.toLowerCase()
      const current = await read($, theme)
      if (!name) {
        return `Theme: ${current}. Themes: ${THEME_NAMES.join(', ')}. Change it with /notes theme <name>.`
      }
      if (!THEMES[name]) {
        return `No theme "${name}". Themes: ${THEME_NAMES.join(', ')}.`
      }
      await setTheme($, name)

      return `Theme set to ${name}.`
    }

    case 'edit': {
      const [num = '', ...words] = rest.split(/\s+/)
      const text = words.join(' ').trim()
      const { found } = pick(list, num)
      const note = found[0]
      if (!note || !text) {
        return 'Usage: /notes edit <n> <new text>'
      }
      await setText($, note.id, text)

      return `Changed note ${num}: ${text}`
    }

    case 'clear': {
      const count = await clearDone($)

      return count ? `Cleared ${count} done note(s).` : 'No done notes to clear.'
    }

    default: {
      const note = await addNote($, args)

      return note ? `Added: ${note.text}` : HELP
    }
  }
}

// ---------------------------------------------------------------- hooks

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'notes',
      description: 'Sticky notes in a side pane: add, tick off, edit, colour, send to Claude',
      argumentHint: '[<text> | do <n> | done <n> | edit <n> <text> | color <n> <c> | theme <name> | rm <n>]',
    })

    // The session's state is empty in a new session: fill it from the store.
    // After a reload it is already there and stays as it is.
    const saved = clean(await $.store.get(STORE_KEY))
    await update($, notes, current => (current && current.length ? current : saved))
    // Notes from before colours existed get rotating colours, once.
    if ((await read($, notes)).some(note => !note.color)) {
      await change($, list => {
        let previous: string | undefined

        return list.map(note => {
          const color = note.color ?? nextColor(previous)
          previous = color

          return { ...note, color }
        })
      })
    }
    const savedTheme = await $.store.get(THEME_KEY)
    if (typeof savedTheme === 'string' && THEMES[savedTheme]) {
      await update($, theme, () => savedTheme)
    }

    // Open the pane by itself only on a surface that docks it beside the
    // chat, and only when there is something still to do.
    const hasOpen = (await read($, notes)).some(note => !note.isDone)
    if (hasOpen && (e.surface === 'desktop' || e.surface === 'vscode')) {
      void $.ui.open({ id: PANE, title: TITLE })
    }

    return next(e)
  })

  on('command.run', { command: 'notes' }, async ($, e) => {
    const text = await runCommand($, e.args.trim())
    await $.ui.open({ id: PANE, title: TITLE })

    return { text }
  })

  // A message that names "note 3" carries that note's text for Claude, out of
  // the person's sight, so "do note 3 now" is enough.
  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta) {
      return next(e)
    }
    const numbers = referenced(e.text)
    if (numbers.length === 0) {
      return next(e)
    }

    const shown = ordered(await read($, notes))
    const lines = numbers.flatMap(n => {
      const note = shown[n - 1]

      return note ? [`Note ${n}${note.isDone ? ' (ticked off)' : ''}: ${note.text}`] : []
    })
    if (lines.length === 0) {
      return next(e)
    }

    const block = [
      'The person keeps numbered sticky notes in a Notes pane. The notes this message names read:',
      ...lines,
      'Where they ask you to do a note, treat its text as their request.',
    ].join('\n')

    return next({ ...e, context: [...(e.context ?? []), block] })
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input, Select } = $.ui.resolve(e)
    const list = ordered(await read($, notes))
    const editingId = await read($, editing)
    const typed = await read($, draft)
    const editTyped = await read($, editDraft)
    const themeName = await read($, theme)
    const look = themeOf(themeName)
    const openNotes = list.filter(note => !note.isDone)
    const open = openNotes.length
    const done = list.length - open

    // The small, minimized form: a glance at what is still open.
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>
            📌 {open} open note{open === 1 ? '' : 's'}
          </Text>
          {openNotes.slice(0, 3).map(note => {
            const sw = swatchOf(look, note)

            return (
              <Box
                key={`glance-${note.id}`}
                borderStyle="round"
                borderColor={sw.border}
                backgroundColor={sw.bg}
                paddingX={1}
              >
                <Text color={sw.fg} wrap="truncate-end">
                  {note.text}
                </Text>
              </Box>
            )
          })}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
          <Text bold>
            📌 {open} open · {done} done
          </Text>
          <Select
            key="theme"
            label="Theme"
            value={themeName}
            options={THEME_NAMES.map(name => ({ value: name, label: THEMES[name]!.label }))}
            onSelect={value => setTheme($, value)}
          />
        </Box>

        <Input
          key="add"
          placeholder="Add a note…"
          submitLabel="add"
          value={typed}
          onInput={value => void update($, draft, () => value)}
          onSubmit={async value => {
            await addNote($, value)
            await update($, draft, () => '')
          }}
        />

        {list.length === 0 && (
          <Text dimColor>No notes yet. Type one above, or use /notes add.</Text>
        )}

        {list.map((note, i) => {
          const sw = swatchOf(look, note)
          const card = {
            borderStyle: 'round',
            borderColor: sw.border,
            backgroundColor: sw.bg,
            paddingX: 1,
          } as const

          if (note.id === editingId) {
            return (
              <Box key={`card-${note.id}`} flexDirection="column" gap={1} {...card}>
                <Input
                  key={`edit-input-${note.id}`}
                  label={`#${i + 1}`}
                  value={editTyped}
                  rows={2}
                  autoFocus
                  submitLabel="save"
                  onInput={value => void update($, editDraft, () => value)}
                  onSubmit={value => saveEdit($, note.id, value)}
                />
                <Box flexDirection="row" columnGap={1}>
                  <Button
                    key={`save-${note.id}`}
                    variant="primary"
                    label="Save"
                    onPress={async () => saveEdit($, note.id, await read($, editDraft))}
                  />
                  <Button
                    key={`cancel-${note.id}`}
                    label="Cancel"
                    onPress={() => update($, editing, () => null)}
                  />
                </Box>
              </Box>
            )
          }

          return (
            <Box
              key={`card-${note.id}`}
              flexDirection="column"
              hover={{ borderColor: sw.fg }}
              {...card}
            >
              <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                <Text color={sw.fg} bold>
                  #{i + 1}
                  {note.isDone ? ' · done' : ''}
                </Text>
                <Box flexDirection="row" columnGap={1}>
                  <Button key={`tick-${note.id}`} plain onPress={() => toggle($, note.id)}>
                    <Text color={sw.fg}>{note.isDone ? '↺' : '✓'}</Text>
                  </Button>
                  <Button key={`edit-${note.id}`} plain onPress={() => startEdit($, note)}>
                    <Text color={sw.fg}>✎</Text>
                  </Button>
                  <Button key={`color-${note.id}`} plain onPress={() => cycleColor($, note.id)}>
                    <Text color={sw.fg}>🎨</Text>
                  </Button>
                  {!note.isDone && (
                    <Button key={`send-${note.id}`} plain onPress={() => sendNote($, note)}>
                      <Text color={sw.fg}>▶</Text>
                    </Button>
                  )}
                  <Button key={`del-${note.id}`} plain onPress={() => removeNotes($, [note.id])}>
                    <Text color={sw.fg}>✕</Text>
                  </Button>
                </Box>
              </Box>
              <Text color={sw.fg} strikethrough={note.isDone}>
                {note.text}
              </Text>
            </Box>
          )
        })}

        {done > 0 && (
          <Box flexDirection="row" justifyContent="flex-end">
            <Button key="clear-done" dimColor label="Clear done" onPress={() => clearDone($)} />
          </Box>
        )}

        {list.length > 0 && (
          <Text dimColor>✓ done · ✎ edit · 🎨 colour · ▶ send to Claude · ✕ delete</Text>
        )}
      </Box>
    )
  })
}
