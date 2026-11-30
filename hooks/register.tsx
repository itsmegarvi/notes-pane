import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Note } from '../types'

const PANE = 'notes'
const TITLE = 'Notes'
const STORE_KEY = 'notes'

// Change the tag when a Note's fields change: it declines what an earlier
// version stored, which outlives a reload.
const notes = atom({ plugin: 'notes-pane', key: 'notes' } as const, [], {
  shape: 'notes-1',
})
const editing = atom({ plugin: 'notes-pane', key: 'editing' } as const, null)
const draft = atom({ plugin: 'notes-pane', key: 'draft' } as const, '')
const editDraft = atom({ plugin: 'notes-pane', key: 'editDraft' } as const, '')

const HELP = [
  'Usage:',
  '  /notes                 open the pane and list notes',
  '  /notes <text>          add a note (same as /notes add <text>)',
  '  /notes done <n> [n…]   tick notes off',
  '  /notes undo <n> [n…]   mark notes not done',
  '  /notes edit <n> <text> change a note',
  '  /notes rm <n> [n…]     delete notes',
  '  /notes clear           delete every done note',
  '  /notes do <n>          send a note to Claude as your prompt',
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
      },
    ]
  })
}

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
  const note: Note = {
    id: `${createdAt}-${Math.random().toString(36).slice(2, 8)}`,
    text,
    isDone: false,
    createdAt,
  }
  await change($, list => [...list, note])

  return note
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'notes',
      description: 'Sticky notes in a side pane: add, tick off, edit, delete',
      argumentHint: '[<text> | do <n> | done <n> | undo <n> | edit <n> <text> | rm <n> | clear]',
    })

    // The session's state is empty in a new session: fill it from the store.
    // After a reload it is already there and stays as it is.
    const saved = clean(await $.store.get(STORE_KEY))
    await update($, notes, current => (current && current.length ? current : saved))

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
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const list = ordered(await read($, notes))
    const editingId = await read($, editing)
    const typed = await read($, draft)
    const editTyped = await read($, editDraft)
    const open = list.filter(note => !note.isDone).length
    const done = list.length - open

    // The small, minimized form: a glance at what is still open.
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column">
          <Text bold>
            {open} open note{open === 1 ? '' : 's'}
          </Text>
          {list
            .filter(note => !note.isDone)
            .slice(0, 3)
            .map(note => (
              <Text wrap="truncate-end">☐ {note.text}</Text>
            ))}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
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

        <Box flexDirection="column">
          {list.map((note, i) =>
            note.id === editingId ? (
              <Box key={`row-${note.id}`} flexDirection="column">
                <Input
                  key={`edit-input-${note.id}`}
                  label={`${i + 1}.`}
                  value={editTyped}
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
            ) : (
              <Box key={`row-${note.id}`} flexDirection="row" columnGap={1}>
                <Button
                  key={`tick-${note.id}`}
                  plain
                  label={note.isDone ? '✓' : '☐'}
                  onPress={() => toggle($, note.id)}
                />
                <Text dimColor>{i + 1}.</Text>
                <Button key={`edit-${note.id}`} plain onPress={() => startEdit($, note)}>
                  <Text strikethrough={note.isDone} dimColor={note.isDone}>
                    {note.text}
                  </Text>
                </Button>
                {!note.isDone && (
                  <Button
                    key={`send-${note.id}`}
                    plain
                    dimColor
                    label="▶"
                    onPress={() => sendNote($, note)}
                  />
                )}
                <Button
                  key={`del-${note.id}`}
                  plain
                  dimColor
                  label="✕"
                  onPress={() => removeNotes($, [note.id])}
                />
              </Box>
            ),
          )}
        </Box>

        {list.length > 0 && (
          <Box flexDirection="row" columnGap={1}>
            <Text dimColor>
              {open} open · {done} done · click a note to edit · ▶ sends it to Claude
            </Text>
            {done > 0 && (
              <Button
                key="clear-done"
                dimColor
                label="Clear done"
                onPress={() => clearDone($)}
              />
            )}
          </Box>
        )}
      </Box>
    )
  })
}
