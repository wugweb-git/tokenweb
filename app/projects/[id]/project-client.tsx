'use client'

import { Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { downloadTokens, readTokensFile } from '@/components/projects/import-tokens'
import { TokenBoard } from '@/components/projects/token-view'
import { Button } from '@/components/ui/button'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { KIND_LABELS, TOKEN_KINDS, type Project, type ProjectToken, type TokenKind } from '@/lib/projects/tokens'

type Draft = { name: string; description: string; tokens: ProjectToken[] }

const emptyToken = (): ProjectToken => ({ path: '', kind: 'color', value: '' })

export function ProjectClient({ initial }: { initial: Project }) {
  const router = useRouter()
  const id = initial.id
  const [project, setProject] = useState<Project>(initial)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function save(next: Draft, message: string) {
    setError('')
    setNotice('')
    setSaving(true)
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        // Rows left completely empty in the editor are dropped, not rejected.
        body: JSON.stringify({ ...next, tokens: next.tokens.filter(t => t.path.trim() || t.value.trim()) }),
      })
      const data = (await res.json()) as { project?: Project; error?: string }
      if (!res.ok || !data.project) throw new Error(data.error ?? 'Couldn’t save the project.')
      setProject(data.project)
      setDraft(null)
      router.refresh() // title, description and sidebar come from the server
      setNotice(message)
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setSaving(false)
    }
  }

  async function onImport(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = ''
    if (!file) return
    setError('')
    setNotice('')
    try {
      const incoming = await readTokensFile(file)
      // Tokens in the file replace tokens with the same name; the rest are kept.
      const byPath = new Map(project.tokens.map(t => [t.path, t]))
      for (const t of incoming) byPath.set(t.path, t)
      await save(
        { name: project.name, description: project.description, tokens: [...byPath.values()] },
        `Imported ${incoming.length} tokens from ${file.name}.`,
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function onDelete() {
    if (!window.confirm(`Delete “${project.name}” and all its tokens? This can’t be undone.`)) return
    setError('')
    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' })
    if (res.ok) window.location.assign('/projects') // a full load, so the sidebar drops it
    else setError('Couldn’t delete the project. Try again.')
  }

  const setToken = (i: number, patch: Partial<ProjectToken>) =>
    setDraft(d => d && { ...d, tokens: d.tokens.map((t, j) => (j === i ? { ...t, ...patch } : t)) })

  return (
    <>
      {draft && (
        <div className="not-prose max-w-xl space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Name</Label>
            <Input
              id="edit-name"
              maxLength={100}
              value={draft.name}
              onChange={e => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-description">Description</Label>
            <Textarea
              id="edit-description"
              maxLength={500}
              value={draft.description}
              onChange={e => setDraft({ ...draft, description: e.target.value })}
            />
          </div>
        </div>
      )}

      <div className="not-prose mt-4 flex flex-wrap gap-2">
        {draft ? (
          <>
            <Button onClick={() => save(draft, 'Saved.')} disabled={saving || !draft.name.trim()}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
            <Button variant="outline" onClick={() => (setDraft(null), setError(''))} disabled={saving}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={() =>
                setDraft({
                  name: project.name,
                  description: project.description,
                  tokens: project.tokens.length ? project.tokens : [emptyToken()],
                })
              }
            >
              <Pencil /> Edit tokens
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Tokens JSON file"
              onChange={e => onImport(e.target.files?.[0])}
            />
            <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={saving}>
              <Upload /> Import JSON
            </Button>
            <Button variant="outline" onClick={() => downloadTokens(project)} disabled={!project.tokens.length}>
              <Download /> Export JSON
            </Button>
            <Button variant="ghost" className="text-destructive" onClick={onDelete}>
              <Trash2 /> Delete project
            </Button>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="not-prose mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="not-prose mt-4 text-sm text-muted-foreground">
          {notice}
        </p>
      )}

      <div className="mt-8">
        {draft ? (
          <section aria-labelledby="edit-tokens">
            <h2 id="edit-tokens">Tokens</h2>
            <p>
              Name tokens with dots to group them, e.g. <code>color.brand.primary</code>. Values are CSS, e.g.{' '}
              <code>#0ea5e9</code>, <code>8px</code>, <code>200ms</code>.
            </p>
            <div className="not-prose space-y-3">
            <div className="hidden grid-cols-[1fr_10rem_1fr_2.25rem] gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid">
              <span>Name</span>
              <span>Type</span>
              <span>Value</span>
            </div>
            <ul className="space-y-2">
              {draft.tokens.map((t, i) => (
                <li key={i} className="grid gap-2 sm:grid-cols-[1fr_10rem_1fr_2.25rem]">
                  <Input
                    aria-label={`Token ${i + 1} name`}
                    value={t.path}
                    maxLength={200}
                    placeholder="color.brand.primary"
                    onChange={e => setToken(i, { path: e.target.value })}
                  />
                  <Select
                    aria-label={`Token ${i + 1} type`}
                    value={t.kind}
                    onChange={e => setToken(i, { kind: e.target.value as TokenKind })}
                  >
                    {TOKEN_KINDS.map(k => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </Select>
                  <Input
                    aria-label={`Token ${i + 1} value`}
                    value={t.value}
                    maxLength={1000}
                    placeholder="#0ea5e9"
                    onChange={e => setToken(i, { value: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove token ${i + 1}`}
                    onClick={() => setDraft({ ...draft, tokens: draft.tokens.filter((_, j) => j !== i) })}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
            <Button variant="outline" onClick={() => setDraft({ ...draft, tokens: [...draft.tokens, emptyToken()] })}>
              <Plus /> Add token
            </Button>
            </div>
          </section>
        ) : project.tokens.length ? (
          <TokenBoard tokens={project.tokens} />
        ) : (
          <p>
            No tokens yet. Choose <strong>Edit tokens</strong> to add some, or <strong>Import JSON</strong> to load a
            design tokens file.
          </p>
        )}
      </div>
    </>
  )
}
