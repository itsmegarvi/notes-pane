export type Note = {
  id: string
  text: string
  isDone: boolean
  createdAt: number
}

declare module 'claude-code' {
  interface PluginState {
    'notes-pane': {
      notes: Shaped<Note[]>
      editing: string | null
      draft: string
      editDraft: string
    }
  }
}
