export type Note = {
  id: string
  text: string
  isDone: boolean
  createdAt: number
  /** One of the card colours (yellow, pink, blue, green, purple, orange). */
  color?: string
}

declare module 'claude-code' {
  interface PluginState {
    'notes-pane': {
      notes: Shaped<Note[]>
      editing: string | null
      draft: string
      editDraft: string
      theme: string
      /** What happens when Claude finishes a note: manual, ask or auto. */
      finish: string
      /** The conversation the notes in `notes` belong to. */
      chatId: string
      /** Notes saved before notes were per conversation, waiting to be brought into one. */
      legacyCount: number
    }
  }
}
