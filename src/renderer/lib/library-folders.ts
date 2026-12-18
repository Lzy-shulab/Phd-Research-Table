import type { LibraryFolder } from '../../shared/types'

// An imported child can precede its parent in the snapshot. Index once, then
// walk only the requested branch when the user switches folders.
export function indexFolders(folders: LibraryFolder[]) {
  const byId = new Map<string, LibraryFolder>()
  const children = new Map<string | null, LibraryFolder[]>()
  for (const item of folders) {
    byId.set(item.id, item)
    const siblings = children.get(item.parentId) ?? []
    siblings.push(item)
    children.set(item.parentId, siblings)
  }
  function branch(id: string) {
    const included = new Set([id])
    for (const parent of included) {
      for (const child of children.get(parent) ?? []) included.add(child.id)
    }
    return included
  }
  return { byId, children, branch }
}
