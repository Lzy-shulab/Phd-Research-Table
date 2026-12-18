export type JournalPaper = {
  title: string
  journal: string
  manuscriptId: string
  revisionDueDate: string | null
  stages: { name: string; occurredOn: string }[]
}

export type JournalReading = {
  papers: JournalPaper[]
  source: string
  notice: string
}

export type JournalReaderInfo = {
  url: string
  mobile: boolean
  target?: Pick<JournalPaper, 'title' | 'journal' | 'manuscriptId' | 'revisionDueDate'>
  engine: string
  existing: number
}

export type JournalCommand =
  | { action: 'init' | 'back' | 'reload' | 'show' | 'hide' | 'read' | 'cancel' }
  | { action: 'visit'; url: string }
  | { action: 'paste'; text: string }
  | { action: 'save'; paper: JournalPaper; sourceIndex: number; rowOrder: number[] }

export type JournalPageState = { url: string; loading: boolean; error: string; canGoBack: boolean }
export type JournalReaderResult = { id: string; added: number; first: boolean }
export type JournalReply = { info?: JournalReaderInfo; reading?: JournalReading; error?: string }
