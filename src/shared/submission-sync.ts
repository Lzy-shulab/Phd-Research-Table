export interface SubmissionConnectionInput {
  url: string
  email: string
  password?: string
}

export interface SubmissionConnection {
  pageReader?: boolean
  url: string
  email: string
  hasPassword: boolean
  lastCheckedAt: string | null
  lastAttemptAt: string | null
  remoteStatus: string
  remoteStatusDate?: string | null
  state: 'idle' | 'checking' | 'success' | 'error' | 'verification'
  message: string
}

export interface SubmissionSyncResult {
  changed: boolean
  added: number
  first: boolean
  connection: SubmissionConnection
}
