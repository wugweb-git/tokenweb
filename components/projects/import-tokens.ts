import { fromDtcg, toDtcg, type Project } from '@/lib/projects/tokens'

/** Reads a design tokens JSON file chosen by the user. Throws with a readable message. */
export async function readTokensFile(file: File) {
  let doc: unknown
  try {
    doc = JSON.parse(await file.text())
  } catch {
    throw new Error(`${file.name} is not valid JSON.`)
  }
  return fromDtcg(doc)
}

/** Downloads a project as a W3C design tokens JSON file. */
export function downloadTokens(project: Pick<Project, 'name' | 'description' | 'tokens'>) {
  const blob = new Blob([JSON.stringify(toDtcg(project), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${project.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tokens'}.tokens.json`
  a.click()
  URL.revokeObjectURL(url)
}
