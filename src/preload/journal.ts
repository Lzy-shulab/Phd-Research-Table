import { contextBridge, ipcRenderer } from 'electron'
import type { JournalCommand, JournalPageState } from '../shared/journal-reader'

contextBridge.exposeInMainWorld('journal', {
  send: (command: JournalCommand) => ipcRenderer.invoke('journal:reader', command),
  onPage: (receive: (state: JournalPageState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: JournalPageState) => receive(state)
    ipcRenderer.on('journal:page', listener)
    return () => ipcRenderer.removeListener('journal:page', listener)
  }
})
