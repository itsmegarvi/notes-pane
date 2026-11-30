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
function engine(on: Parameters<TestBody>[1], saved?: unknown) {
  const store = new Map<string, unknown>()
  if (saved !== undefined) {
    store.set('notes', saved)
  }
  let now = 1_000
  on('clock.now', () => ({ value: now++ }))
  on('command.register', () => ({ value: { command: 'notes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })

  return store
}

test('commands add, tick off, edit and delete notes', async ($, on) => {
  const store = engine(on)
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

  const stored = store.get('notes') as { text: string }[]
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
    await ui.input({ key: `edit-input-${id}`, text: 'water the plants' })
    expect(await ui.find({ type: 'Text', text: /water the plants/ })).toBeDefined()

    await ui.press({ key: `del-${id}` })
    expect(await ui.find({ type: 'Text', text: /No notes yet/ })).toBeDefined()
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
  expect(sent.at(-1)?.context?.join('\n')).toContain('Note 2: the marketplace entry')

  await $.prompt.submit({ ...SAID, text: 'notes 1 and 2 please' })
  expect(sent.at(-1)?.context?.join('\n')).toContain('Note 1: use my github, not the work id')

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
  const store = engine(on, [])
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
