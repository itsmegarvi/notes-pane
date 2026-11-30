import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const PANE = {
  plugin: 'notes-pane',
  component: 'Pane',
  requestId: 'notes',
  props: {
    title: 'Notes',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

// A command as the person types it at the prompt.
const TYPED = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
} as const

// A message as the person sends it from the prompt.
const SAID = { origin: { kind: 'composer' }, wait: false } as const

// Each hook here stands for the engine beneath the mod.
// Registered before the test's first call on `$`, which loads the plugins.
// `saved` seeds this chat's notes; `legacy` the list versions before 0.4.0
// shared by every chat. The chat id can be switched mid-test with useChat.
function engine(on: Parameters<TestBody>[1], saved?: unknown, legacy?: unknown) {
  const store = new Map<string, unknown>()
  if (saved !== undefined) {
    store.set('notes:chat-A', saved)
  }
  if (legacy !== undefined) {
    store.set('notes', legacy)
  }
  let chat = 'chat-A'
  on('session.id', () => ({ value: chat }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('store.delete', (_, e) => {
    store.delete(e.key)

    return { value: undefined }
  })
  let now = 1_000
  on('clock.now', () => ({ value: now++ }))
  on('command.register', () => ({ value: { command: 'notes' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__notes-pane__tick_off_note' } }))
  const opened: Record<string, unknown>[] = []
  const statuses: (string | undefined)[] = []
  on('ui.open', (_, e) => {
    opened.push({ ...e })

    return { value: { isPlaced: true } }
  })
  on('ui.status', (_, e) => {
    statuses.push((e as { text?: string }).text)

    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })

  return {
    store,
    opened,
    statuses,
    useChat: (id: string) => {
      chat = id
    },
  }
}

test('commands add, tick off, edit and delete notes', async ($, on) => {
  const { store } = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  await $.command.run({ ...TYPED, command: 'notes', args: 'add call the printer' })
  await $.command.run({ ...TYPED, command: 'notes', args: 'buy milk' })
  await $.command.run({ ...TYPED, command: 'notes', args: 'done 1' })
  const listed = await $.command.run({ ...TYPED, command: 'notes', args: '' })
  expect(listed.text).toContain('1. ☐ buy milk')
  expect(listed.text).toContain('2. ✓ call the printer')

  await $.command.run({ ...TYPED, command: 'notes', args: 'edit 1 buy oat milk' })
  await $.command.run({ ...TYPED, command: 'notes', args: 'rm 2' })
  const after = await $.command.run({ ...TYPED, command: 'notes', args: 'list' })
  expect(after.text).toContain('1. ☐ buy oat milk')
  expect(after.text).not.toContain('printer')

  const stored = store.get('notes:chat-A') as { text: string }[]
  expect(stored.map(note => note.text)).toEqual(['buy oat milk'])
})

test('the pane adds, ticks, edits and deletes, on every surface', async ($, on) => {
  engine(on, [])
  for (const surface of ['terminal', 'desktop'] as const) {
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })

    await ui.input({ key: 'add', text: 'water plants' })
    const row = await ui.findAll({ type: 'Text', text: /water plants/ })
    expect(row.length).toBeGreaterThan(0)

    const first = (await ui.findAll({ type: 'Button' })).find(b =>
      String(b.key).startsWith('tick-'),
    )
    const id = String(first?.key).slice('tick-'.length)
    await ui.press({ key: `tick-${id}` })
    expect((await ui.find({ key: `tick-${id}` }))?.text).toBe('↺')

    await ui.press({ key: `edit-${id}` })
    // One save: the field's own (Enter, or its "save" beside it); no second button.
    expect(await ui.find({ key: `save-${id}` })).toBeUndefined()
    expect(await ui.find({ key: `cancel-${id}` })).toBeDefined()
    await ui.input({ key: `edit-input-${id}`, text: 'water the plants' })
    expect(await ui.find({ type: 'Text', text: /water the plants/ })).toBeDefined()

    await ui.press({ key: `del-${id}` })
    expect(await ui.find({ type: 'Text', text: /No notes in this chat yet/ })).toBeDefined()
    await ui.unmount()
  }
})

test('naming a note in a message lets Claude read it; ▶ and /notes do send one', async ($, on) => {
  engine(on, [])
  const sent: { text: string; context?: readonly string[] }[] = []
  on('prompt.submit', (_, e) => {
    sent.push({ text: e.text, context: e.context })

    return { text: e.text, context: e.context }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ ...TYPED, command: 'notes', args: 'use my github, not the work id' })
  await $.command.run({ ...TYPED, command: 'notes', args: 'add the marketplace entry' })

  await $.prompt.submit({ ...SAID, text: 'do note number 2 now' })
  expect(sent.at(-1)?.text).toBe('do note number 2 now')
  expect(sent.at(-1)?.context?.join('\n')).toMatch(/Note 2 \[id: [^\]]+\]: the marketplace entry/)
  expect(sent.at(-1)?.context?.join('\n')).toContain('call tick_off_note')

  await $.prompt.submit({ ...SAID, text: 'notes 1 and 2 please' })
  expect(sent.at(-1)?.context?.join('\n')).toMatch(/Note 1 \[id: [^\]]+\]: use my github, not the work id/)

  await $.prompt.submit({ ...SAID, text: 'see footnote 2, and note 9' })
  expect(sent.at(-1)?.context).toBeUndefined()

  const reply = await $.command.run({ ...TYPED, command: 'notes', args: 'do 2' })
  expect(reply.text).toBe('Sending note 2 to Claude: the marketplace entry')

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const send = (await ui.findAll({ type: 'Button' })).find(b => String(b.key).startsWith('send-'))
  await ui.press({ key: String(send?.key) })
  expect(sent.map(p => p.text)).toContain('From my notes: use my github, not the work id')
  await ui.unmount()
})

test('themes and colours paint the cards, from the pane and by command', async ($, on) => {
  const { store } = engine(on, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ ...TYPED, command: 'notes', args: 'first' })
  await $.command.run({ ...TYPED, command: 'notes', args: 'second' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const cards = async () =>
    (await ui.findAll({ type: 'Box' })).filter(box => String(box.key).startsWith('card-'))

  const [first, second] = await cards()
  // Warm is the default theme: deep yellow, then deep rose.
  expect(first?.props.backgroundColor).toBe('#4A3A12')
  expect(second?.props.backgroundColor).toBe('#4A1F2C')

  const themed = await $.command.run({ ...TYPED, command: 'notes', args: 'theme neon' })
  expect(themed.text).toBe('Theme set to neon.')
  expect(store.get('theme')).toBe('neon')

  await ui.select({ key: 'theme', value: 'bold' })
  expect(store.get('theme')).toBe('bold')
  expect((await cards())[0]?.props.backgroundColor).toBe('#F4B400')

  const coloured = await $.command.run({ ...TYPED, command: 'notes', args: 'color 1 green' })
  expect(coloured.text).toBe('Note 1 is now green.')

  const id = String((await cards())[0]?.key).slice('card-'.length)
  await ui.press({ key: `color-${id}` })
  expect((await cards())[0]?.props.backgroundColor).toBe('#7B1FA2')

  const bad = await $.command.run({ ...TYPED, command: 'notes', args: 'theme rainbow' })
  expect(bad.text).toContain('No theme "rainbow"')
  await ui.unmount()
})

test('when Claude finishes a note: ask, auto and manual', async ($, on) => {
  const { store } = engine(on, [])
  const questions: string[] = []
  const answers = ['Tick it off', 'Leave it open']
  // $.ui.ask is a call of AskUserQuestion: the person picks an answer here.
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const asked = (e as unknown as { questions: { question: string }[] }).questions
    const question = asked[0]?.question ?? ''
    questions.push(question)

    return { result: { questions: asked, answers: { [question]: answers.shift() ?? 'Leave it open' } } }
  })
  const sent: { text: string; context?: readonly string[] }[] = []
  on('prompt.submit', (_, e) => {
    sent.push({ text: e.text, context: e.context })

    return { text: e.text, context: e.context }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const text of ['one', 'two', 'three', 'four']) {
    await $.command.run({ ...TYPED, command: 'notes', args: text })
  }
  const idOf = (text: string) =>
    (store.get('notes:chat-A') as { id: string; text: string }[]).find(note => note.text === text)!.id
  const isDone = (text: string) =>
    (store.get('notes:chat-A') as { text: string; isDone: boolean }[]).find(note => note.text === text)!.isDone
  const tick = (text: string) =>
    $.tool.call({ tool: 'mcp__notes-pane__tick_off_note', id: idOf(text), summary: 'did it' })

  // ask (the default): yes ticks it off, no leaves it open.
  const yes = await tick('one')
  expect(questions[0]).toContain('one')
  expect(isDone('one')).toBe(true)
  expect(String(yes.result)).toContain('Ticked off')
  const no = await tick('two')
  expect(isDone('two')).toBe(false)
  expect(String(no.result)).toContain('left the note open')

  // auto: ticked at once, nobody asked.
  const auto = await $.command.run({ ...TYPED, command: 'notes', args: 'finish auto' })
  expect(auto.text).toContain('auto')
  expect(store.get('finish')).toBe('auto')
  await tick('three')
  expect(isDone('three')).toBe(true)
  expect(questions).toHaveLength(2)

  // manual: never ticked, and Claude is told not to try.
  await $.command.run({ ...TYPED, command: 'notes', args: 'finish manual' })
  const manual = await tick('four')
  expect(isDone('four')).toBe(false)
  expect(String(manual.result)).toContain('ticks notes off themselves')
  await $.prompt.submit({ ...SAID, text: 'do note 1' })
  expect(sent.at(-1)?.context?.join('\n')).toContain('do not call tick_off_note')

  // A note sent with ▶ carries its id too.
  await $.command.run({ ...TYPED, command: 'notes', args: 'finish ask' })
  await $.prompt.submit({ ...SAID, text: 'From my notes: four' })
  expect(sent.at(-1)?.context?.join('\n')).toContain(`[id: ${idOf('four')}]`)

  const unknown = await $.tool.call({ tool: 'mcp__notes-pane__tick_off_note', id: 'nope' })
  expect(unknown.deny).toContain('No note has the id')
  expect((await $.command.run({ ...TYPED, command: 'notes', args: 'finish later' })).text).toContain(
    'No mode',
  )
})

test('in the terminal: /notes takes the keyboard, the status line counts open notes', async ($, on) => {
  const { opened, statuses } = engine(on, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.command.run({ ...TYPED, command: 'notes', args: 'add one' })
  expect(opened.at(-1)?.focus).toBeUndefined()
  expect(statuses.at(-1)).toBe('📌 1 open note · /notes')

  await $.command.run({ ...TYPED, command: 'notes', args: '' })
  expect(opened.at(-1)).toMatchObject({ id: 'notes', focus: true, closeOnEscape: true })

  const before = statuses.length
  await $.command.run({ ...TYPED, command: 'notes', args: 'done 1' })
  expect(statuses.length).toBeGreaterThan(before)
  expect(statuses.at(-1)).toBeUndefined()

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Esc back to the prompt/ })).toBeDefined()
  await ui.unmount()
})

test('the desktop app gets no terminal hints and no status line', async ($, on) => {
  const { opened, statuses } = engine(on, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ ...TYPED, command: 'notes', args: '' })
  expect(opened.at(-1)?.focus).toBeUndefined()
  expect(statuses).toHaveLength(0)
})

test('each conversation keeps its own notes', async ($, on) => {
  const { store, useChat } = engine(on, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ ...TYPED, command: 'notes', args: 'only in A' })

  // /clear: the process goes on under a new id, and no session.start fires.
  useChat('chat-B')
  await $.session.end({ reason: 'clear', sessionId: 'chat-A', resume: { id: 'chat-A' } } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /only in A/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /No notes in this chat yet/ })).toBeDefined()
  await ui.unmount()
  await $.command.run({ ...TYPED, command: 'notes', args: 'only in B' })

  // Back in the first conversation: its notes, and only its notes.
  useChat('chat-A')
  const backInA = await $.command.run({ ...TYPED, command: 'notes', args: '' })
  expect(backInA.text).toContain('only in A')
  expect(backInA.text).not.toContain('only in B')
  expect(store.get('notes:chat-B')).toHaveLength(1)
  expect(Object.keys(store.get('chats') as object).sort()).toEqual(['chat-A', 'chat-B'])

  // A chat whose last note goes lets its saved list go too.
  await $.command.run({ ...TYPED, command: 'notes', args: 'rm 1' })
  expect(store.has('notes:chat-A')).toBe(false)
  expect(Object.keys(store.get('chats') as object)).toEqual(['chat-B'])
})

test('notes from before 0.4.0 can be brought into a chat', async ($, on) => {
  const { store } = engine(on, undefined, [
    { id: 'old', text: 'from the shared list', isDone: false, createdAt: 1 },
  ])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const listed = await $.command.run({ ...TYPED, command: 'notes', args: '' })
  expect(listed.text).toContain('No notes in this chat yet')
  expect(listed.text).toContain('1 note from before notes were per chat. /notes import brings it here.')

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /1 note from before notes were per chat/ })).toBeDefined()

  await ui.press({ key: 'import' })
  expect(store.has('notes')).toBe(false)
  expect((store.get('notes:chat-A') as { text: string }[]).map(note => note.text)).toEqual([
    'from the shared list',
  ])
  expect(await ui.find({ type: 'Text', text: /from the shared list/ })).toBeDefined()
  expect(await ui.find({ key: 'import' })).toBeUndefined()
  await ui.unmount()
})

test('notes saved in an earlier session come back', async ($, on) => {
  engine(on, [
    { id: 'a', text: 'renew passport', isDone: false, createdAt: 1 },
    { bogus: true },
  ])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /renew passport/ })).toBeDefined()
  expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('del-'))).toHaveLength(1)
  await ui.unmount()
})

test('a note may start with a command word; the word acts only when what follows fits it', async ($, on) => {
  const { store } = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const run = async (args: string) =>
    (await $.command.run({ ...TYPED, command: 'notes', args })).text ?? ''

  const texts = [
    'check the endpoint for vendor billing estimates',
    'clear the cache before deploy',
    'remove dead code in the billing job',
    'check 2 things before merging',
    'edit the readme',
    'do the release notes',
    'ask Sam about invoices',
    'import the vendor rates',
    'theme ideas for the pane',
    'list every endpoint',
    'help the new joiner',
    'color scheme for dark mode',
    'finish the migration first',
  ]
  for (const text of texts) {
    expect(await run(text)).toBe(`Added: ${text}`)
  }
  expect(store.get('notes:chat-A')).toHaveLength(texts.length)

  // Followed by note numbers, the same words still act.
  expect(await run('check 1 and #2')).toBe(
    'Ticked off: check the endpoint for vendor billing estimates; clear the cache before deploy',
  )
  expect(await run('rm 1, 2')).toBe('Deleted: remove dead code in the billing job; check 2 things before merging')
  expect(await run('theme ember')).toBe('Theme set to ember.')
  expect(await run('clear')).toBe('Cleared 2 done note(s).')
  expect(store.get('notes:chat-A')).toHaveLength(texts.length - 4)
})
