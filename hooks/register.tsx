import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Note } from '../types'

const PANE = 'notes'
const TITLE = 'Notes'
// Each conversation keeps its own notes under `notes:<conversation id>`.
// `notes` alone is where versions before 0.4.0 kept one list for every chat.
const LEGACY_KEY = 'notes'
const CHATS_KEY = 'chats'
const MAX_CHATS = 200
const chatKey = (id: string) => `notes:${id}`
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
const finish = atom({ plugin: 'notes-pane', key: 'finish' } as const, 'ask')
const chatId = atom({ plugin: 'notes-pane', key: 'chatId' } as const, '')
const legacyCount = atom({ plugin: 'notes-pane', key: 'legacyCount' } as const, 0)

// ---------------------------------------------------------------- finishing

// What happens when Claude says it finished a note, as the person sets it.
const FINISH_MODES = ['manual', 'ask', 'auto'] as const
type FinishMode = (typeof FINISH_MODES)[number]
const FINISH_KEY = 'finish'
const FINISH_LABELS: Record<FinishMode, string> = {
  manual: 'I tick it off',
  ask: 'Ask me first',
  auto: 'Tick it off',
}
const FINISH_HELP: Record<FinishMode, string> = {
  manual: 'manual: you tick notes off yourself; Claude only tells you it finished',
  ask: 'ask: Claude asks you before it ticks a note off',
  auto: 'auto: Claude ticks a note off as soon as it finishes it',
}
const isFinishMode = (word: string): word is FinishMode =>
  (FINISH_MODES as readonly string[]).includes(word)

const TOOL_NAME = 'tick_off_note'
const TOOL = `mcp__notes-pane__${TOOL_NAME}`
const ASK_YES = 'Tick it off'
const ASK_NO = 'Leave it open'

const short = (text: string) => (text.length > 80 ? `${text.slice(0, 77)}…` : text)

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
  '  /notes finish [mode]     what happens when Claude finishes a note: manual, ask, auto',
  '  /notes import            bring notes from before notes were per chat into this chat',
  '',
  'A note can start with one of these words ("check the endpoint…"): the word is a command',
  'only when what follows fits it, like "check 2". /notes add <text> always adds.',
  'Notes belong to this conversation; the theme and finish setting are shared by every chat.',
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

// What Claude reads beside a message that names notes: their text, their ids
// for the tool, and what the person wants done when one is finished.
function notesContext(entries: { n: number; note: Note }[], mode: FinishMode): string {
  const lines = entries.map(
    ({ n, note }) =>
      `Note ${n} [id: ${note.id}]${note.isDone ? ' (already ticked off)' : ''}: ${note.text}`,
  )
  const howToFinish =
    mode === 'manual'
      ? `The person ticks notes off themselves: when you finish a note, say so plainly and do not call ${TOOL_NAME}.`
      : `When you have fully finished what an open note asks, call ${TOOL_NAME} with its id` +
        (mode === 'ask' ? ' (the person is asked before it is ticked off).' : ' (it is ticked off at once).') +
        ' Do not call it when the work is partial, blocked or only discussed.'

  return [
    'The person keeps numbered sticky notes in a Notes pane. The notes this message names read:',
    ...lines,
    'Where they ask you to do a note, treat its text as their request.',
    howToFinish,
  ].join('\n')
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

// Where this session draws, from session.start (a reload runs it again).
let surface: string | null = null

// In the terminal the pane opens only on /notes, so the status line keeps
// the count of open notes in sight.
function showStatus($: EngineInterface, list: Note[]) {
  if (surface !== 'terminal') {
    return
  }
  const open = list.filter(note => !note.isDone).length
  try {
    $.ui.status(open ? `📌 ${open} open note${open === 1 ? '' : 's'} · /notes` : undefined)
  } catch {
    // A status line is a nicety; a surface without one changes nothing.
  }
}

// Notes from before colours existed get rotating colours.
function withColors(list: Note[]): Note[] {
  let previous: string | undefined

  return list.map(note => {
    const color = isColor(note.color ?? '') ? note.color : nextColor(previous)
    previous = color

    return { ...note, color }
  })
}

// Keeps this conversation's notes in the store, and an index of when each
// conversation last changed, so the oldest are let go past MAX_CHATS.
async function saveChat($: EngineInterface, id: string, list: Note[]) {
  const index = (await $.store.get(CHATS_KEY)) as Record<string, number> | undefined
  const chats: Record<string, number> = index && typeof index === 'object' ? { ...index } : {}
  if (list.length) {
    await $.store.set(chatKey(id), list)
    chats[id] = await $.clock.now()
  } else {
    await $.store.delete(chatKey(id))
    delete chats[id]
  }
  const stale = Object.entries(chats)
    .sort(([, a], [, b]) => b - a)
    .slice(MAX_CHATS)
  for (const [old] of stale) {
    await $.store.delete(chatKey(old))
    delete chats[old]
  }
  await $.store.set(CHATS_KEY, chats)
}

async function loadChat($: EngineInterface, id: string) {
  const list = withColors(clean(await $.store.get(chatKey(id))))
  await update($, notes, () => list)
  await update($, chatId, () => id)
  await update($, editing, () => null)
  showStatus($, list)
}

// The conversation can change under a running process (/clear, switching to
// another chat): every hook that acts checks first and loads that chat's notes.
async function syncChat($: EngineInterface): Promise<string> {
  const id = await $.session.id().catch(() => '')
  if (id && id !== (await read($, chatId))) {
    await loadChat($, id)
  }

  return id || (await read($, chatId))
}

// Every change goes through here: the session's state for the pane, the
// store so this conversation's notes are there when it is opened again.
async function change($: EngineInterface, fn: (list: Note[]) => Note[]) {
  const id = await syncChat($)
  let after: Note[] = []
  await update($, notes, list => (after = fn(list ?? [])))
  if (id) {
    await saveChat($, id, after)
  }
  showStatus($, after)

  return after
}

// Brings the notes an earlier version kept for every chat into this one.
async function importLegacy($: EngineInterface): Promise<number> {
  const legacy = clean(await $.store.get(LEGACY_KEY))
  if (legacy.length) {
    await change($, list => withColors([...list, ...legacy.filter(old => !list.some(n => n.id === old.id))]))
  }
  await $.store.delete(LEGACY_KEY)
  await update($, legacyCount, () => 0)

  return legacy.length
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

async function setFinish($: EngineInterface, mode: string) {
  if (!isFinishMode(mode)) {
    return
  }
  await update($, finish, () => mode)
  await $.store.set(FINISH_KEY, mode)
}

const finishModeOf = async ($: EngineInterface): Promise<FinishMode> => {
  const mode = await read($, finish)

  return isFinishMode(mode) ? mode : 'ask'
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
const SENT_PREFIX = 'From my notes: '

function sendNote($: EngineInterface, note: Note) {
  void $.prompt
    .submit({ text: `${SENT_PREFIX}${note.text}`, asUser: true })
    .catch(() => $.ui.toast('Could not send that note to Claude.'))
}

// ---------------------------------------------------------------- commands

function listText(list: Note[]): string {
  const shown = ordered(list)
  if (shown.length === 0) {
    return 'No notes in this chat yet. Add one with /notes <text>.'
  }

  const open = shown.filter(note => !note.isDone).length
  const lines = shown.map(
    (note, i) => `${i + 1}. ${note.isDone ? '✓' : '☐'} ${note.text}`,
  )

  return [`Notes (${open} open, ${shown.length - open} done):`, ...lines].join('\n')
}

// "2 4", "2, 4", "#2 and #4" → ['2', '4'] (with any '#' still on).
function numberWords(text: string): string[] {
  return text.split(/[\s,&]+/).filter(word => word && word.toLowerCase() !== 'and')
}

const isNumberWord = (word: string) => /^#?\d+$/.test(word)

// A note may start with a command word: "check the endpoint…", "clear the
// cache…". The word is a command only when what follows fits that command;
// anything else is a note to add. /notes add <text> always adds.
function fitsCommand(verb: string, rest: string): boolean {
  const words = rest.split(/\s+/).filter(Boolean)
  switch (verb) {
    case 'list':
    case 'ls':
    case 'help':
    case 'import':
    case 'clear':
      return words.length === 0
    case 'done':
    case 'tick':
    case 'check':
    case 'undo':
    case 'untick':
    case 'reopen':
    case 'rm':
    case 'remove':
    case 'delete':
    case 'del':
      return numberWords(rest).every(isNumberWord)
    case 'do':
    case 'run':
    case 'ask':
    case 'send':
      return words.length <= 1 && words.every(isNumberWord)
    case 'edit':
      return words.length === 0 || isNumberWord(words[0] ?? '')
    case 'color':
    case 'colour':
      return words.length === 0 || (words.length <= 2 && isNumberWord(words[0] ?? ''))
    case 'theme':
    case 'finish':
    case 'mode':
      return words.length <= 1
    default:
      return true
  }
}

// Turns "2 4" into the notes shown at those numbers; names any that don't exist.
function pick(list: Note[], args: string): { found: Note[]; bad: string[] } {
  const shown = ordered(list)
  const found: Note[] = []
  const bad: string[] = []
  for (const word of numberWords(args)) {
    const n = Number(word.replace(/^#/, ''))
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
  if (!fitsCommand(verb, rest)) {
    const note = await addNote($, args)

    return note ? `Added: ${note.text}` : HELP
  }

  switch (verb) {
    case '':
    case 'list':
    case 'ls': {
      const waiting = await read($, legacyCount)
      const hint = waiting
        ? `\n\n${waiting} note${waiting === 1 ? '' : 's'} from before notes were per chat. /notes import brings ${waiting === 1 ? 'it' : 'them'} here.`
        : ''
      return listText(list) + hint
    }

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

    case 'import': {
      const count = await importLegacy($)

      return count
        ? `Brought ${count} note(s) from before notes were per chat into this chat.`
        : 'There are no notes from before notes were per chat.'
    }

    case 'finish':
    case 'mode': {
      const mode = rest.toLowerCase()
      const current = await finishModeOf($)
      if (!mode) {
        return [
          `When Claude finishes a note: ${current}.`,
          ...FINISH_MODES.map(one => `  ${FINISH_HELP[one]}`),
          'Change it with /notes finish <manual|ask|auto>.',
        ].join('\n')
      }
      if (!isFinishMode(mode)) {
        return `No mode "${mode}". Use manual, ask or auto.`
      }
      await setFinish($, mode)

      return `When Claude finishes a note: ${FINISH_HELP[mode]}.`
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
    surface = e.surface
    await $.command.register({
      name: 'notes',
      description: 'Sticky notes in a side pane: add, tick off, edit, colour, send to Claude',
      argumentHint:
        '[<text> | do <n> | done <n> | edit <n> <text> | color <n> <c> | theme <name> | finish <manual|ask|auto> | rm <n>]',
    })

    // This conversation's notes: loaded for a new or resumed chat; after a
    // reload of the mod they are already in the session's state.
    await syncChat($)
    const legacy = clean(await $.store.get(LEGACY_KEY))
    await update($, legacyCount, () => legacy.length)
    const savedTheme = await $.store.get(THEME_KEY)
    if (typeof savedTheme === 'string' && THEMES[savedTheme]) {
      await update($, theme, () => savedTheme)
    }
    const savedFinish = await $.store.get(FINISH_KEY)
    if (typeof savedFinish === 'string' && isFinishMode(savedFinish)) {
      await update($, finish, () => savedFinish)
    }

    // The tool Claude calls when it has finished a note. Always there; the
    // person's finish setting decides what a call does.
    try {
      await $.tool.register({
        name: TOOL_NAME,
        description: [
          "Tick off one of the person's sticky notes in their Notes pane once you have fully finished the work that note asks for.",
          'Call it only after the request is complete: not when it is partial, blocked, or only discussed, and never for a note you were not asked to do.',
          'Pass the note id shown as [id: …] beside the note in your context.',
          "The person's setting decides what happens: it may be ticked off at once, after asking them, or not at all, and the result says which.",
        ].join(' '),
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'The note id, from [id: …] in the notes context.' },
            summary: { type: 'string', description: 'One short line on what you did.' },
          },
          required: ['id'],
        },
      })
    } catch {
      $.ui.log('notes-pane: could not register the tick_off_note tool', { to: 'debug' })
    }

    // Open the pane by itself only on a surface that docks it beside the
    // chat, and only when there is something still to do.
    const loaded = await read($, notes)
    showStatus($, loaded)
    const hasOpen = loaded.some(note => !note.isDone)
    if (hasOpen && (e.surface === 'desktop' || e.surface === 'vscode')) {
      void $.ui.open({ id: PANE, title: TITLE })
    }

    return next(e)
  })

  // /clear, or switching to another conversation, carries on under a new id
  // with no session.start: load that chat's notes once the id has moved.
  on('session.end', async ($, e, next) => {
    const ended = await next(e)
    if (e.reason === 'clear' || e.reason === 'resume') {
      for (const wait of [0, 250, 1000]) {
        if (wait) {
          await $.clock.sleep(wait)
        }
        if ((await syncChat($)) !== e.sessionId) {
          break
        }
      }
    }

    return ended
  })

  on('command.run', { command: 'notes' }, async ($, e) => {
    await syncChat($)
    const args = e.args.trim()
    const text = await runCommand($, args)

    if (surface === 'terminal') {
      // In the terminal, a bare /notes hands the keyboard to the pane (Tab and
      // the arrows walk it, Esc closes it); other commands open it unfocused.
      // Sized to the cards: about five rows each, plus the header and the add box.
      const count = (await read($, notes)).length
      const isLook = /^(list|ls)?$/i.test(args)
      await $.ui.open({
        id: PANE,
        title: TITLE,
        rows: Math.min(40, 10 + count * 5),
        columns: 56,
        ...(isLook ? { focus: true, closeOnEscape: true } : {}),
      })
    } else {
      await $.ui.open({ id: PANE, title: TITLE })
    }

    return { text }
  })

  // A message that names "note 3" carries that note's text for Claude, out of
  // the person's sight, so "do note 3 now" is enough.
  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta) {
      return next(e)
    }

    await syncChat($)
    const shown = ordered(await read($, notes))
    const entries: { n: number; note: Note }[] = []
    // A note sent with ▶ or /notes do arrives as "From my notes: <text>".
    if (e.text.startsWith(SENT_PREFIX)) {
      const text = e.text.slice(SENT_PREFIX.length)
      const i = shown.findIndex(note => note.text === text && !note.isDone)
      if (i >= 0) {
        entries.push({ n: i + 1, note: shown[i]! })
      }
    }
    for (const n of referenced(e.text)) {
      const note = shown[n - 1]
      if (note && !entries.some(one => one.note.id === note.id)) {
        entries.push({ n, note })
      }
    }
    if (entries.length === 0) {
      return next(e)
    }

    const block = notesContext(entries, await finishModeOf($))

    return next({ ...e, context: [...(e.context ?? []), block] })
  })

  // Claude says it finished a note: the person's setting decides the rest.
  // Answered here, ahead of the permission check, since the setting is the
  // person's own say over it.
  on('tool.call', { tool: TOOL }, async ($, e) => {
    const input = e as unknown as { id?: unknown; summary?: unknown }
    const id = typeof input.id === 'string' ? input.id : ''
    await syncChat($)
    const note = (await read($, notes)).find(one => one.id === id)
    if (!note) {
      return { deny: `No note has the id "${id}". Use an id shown as [id: …] in the notes context.` }
    }
    if (note.isDone) {
      return { result: `That note is already ticked off: ${note.text}` }
    }

    const mode = await finishModeOf($)
    if (mode === 'manual') {
      return {
        result: `Not ticked off: the person ticks notes off themselves. Tell them you finished "${note.text}".`,
      }
    }
    if (mode === 'ask') {
      const summary = typeof input.summary === 'string' && input.summary ? `\n${input.summary}` : ''
      const answer = await $.ui
        .ask(`Claude says it finished this note: "${short(note.text)}"${summary}\nTick it off?`, {
          options: [ASK_YES, ASK_NO],
          header: 'Notes',
        })
        .catch(() => ASK_NO)
      if (answer !== ASK_YES) {
        return {
          result: `The person left the note open: "${note.text}". Do not tick it off again unless they ask.`,
        }
      }
    }

    await setDone($, [note.id], true)
    $.ui.toast(`Ticked off: ${short(note.text)}`)

    return { result: `Ticked off the note: ${note.text}` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input, Select } = $.ui.resolve(e)
    const list = ordered(await read($, notes))
    const editingId = await read($, editing)
    const typed = await read($, draft)
    const editTyped = await read($, editDraft)
    const themeName = await read($, theme)
    const finishMode = await finishModeOf($)
    const waiting = await read($, legacyCount)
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

        <Box flexDirection="row" justifyContent="flex-end">
          <Select
            key="finish"
            label="When Claude finishes a note"
            value={finishMode}
            options={FINISH_MODES.map(mode => ({ value: mode, label: FINISH_LABELS[mode] }))}
            onSelect={value => setFinish($, value)}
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
          <Text dimColor>No notes in this chat yet. Type one above, or use /notes add.</Text>
        )}

        {waiting > 0 && (
          <Box flexDirection="row" columnGap={1} alignItems="center" flexWrap="wrap">
            <Text dimColor>
              {waiting} note{waiting === 1 ? '' : 's'} from before notes were per chat.
            </Text>
            <Button key="import" dimColor label="Bring them here" onPress={() => importLegacy($)} />
          </Box>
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
        {e.surface === 'terminal' && (
          <Text dimColor>Tab or arrows move · Enter presses · Esc back to the prompt</Text>
        )}
      </Box>
    )
  })
}
