'use client'

import { Plus, Upload } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { readTokensFile } from '@/components/projects/import-tokens'
import { Button } from '@/components/ui/button'
import { Input, Label, Textarea } from '@/components/ui/input'
import type { ProjectSummary, ProjectToken } from '@/lib/projects/tokens'

export function ProjectsClient({ projects }: { projects: ProjectSummary[] | null }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [imported, setImported] = useState<{ file: string; tokens: ProjectToken[] } | null>(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function onFile(file: File | undefined) {
    setFormError('')
    if (!file) return
    try {
      setImported({ file: file.name, tokens: await readTokensFile(file) })
    } catch (e) {
      setImported(null)
      setFormError((e as Error).message)
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, description, tokens: imported?.tokens ?? [] }),
      })
      const data = (await res.json()) as { project?: { id: string }; error?: string }
      if (!res.ok || !data.project) throw new Error(data.error ?? 'Couldn’t create the project.')
      // A full load, so the sidebar lists the new project.
      window.location.assign(`/projects/${data.project.id}`)
    } catch (e) {
      setFormError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <>
      <h2 id="all-projects">All projects</h2>
      {!projects && <p className="text-destructive">Couldn’t load projects. Refresh the page to try again.</p>}
      {projects?.length === 0 && <p>No projects yet. Create the first one below.</p>}
      {projects && projects.length > 0 && (
        <ul className="not-prose grid gap-3 sm:grid-cols-2">
          {projects.map(p => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}`}
                className="block h-full rounded-xl border bg-fd-card p-4 transition-colors hover:bg-fd-accent/80"
              >
                <span className="font-medium">{p.name}</span>
                {p.description && (
                  <span className="mt-1 line-clamp-2 block text-sm text-fd-muted-foreground">{p.description}</span>
                )}
                <span className="mt-3 block text-xs text-fd-muted-foreground">
                  {p.tokenCount} {p.tokenCount === 1 ? 'token' : 'tokens'} · updated{' '}
                  {p.updatedAt.slice(0, 10)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 id="new-project">New project</h2>
      <form onSubmit={create} className="not-prose max-w-md space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="project-name">Name</Label>
          <Input
            id="project-name"
            required
            maxLength={100}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Acme design system"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-description">Description (optional)</Label>
          <Textarea
            id="project-description"
            maxLength={500}
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Start from a tokens file (optional)</span>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Tokens JSON file"
            onChange={e => onFile(e.target.files?.[0])}
          />
          <Button type="button" variant="outline" className="w-full" onClick={() => fileInput.current?.click()}>
            <Upload /> {imported ? 'Choose a different file' : 'Import JSON'}
          </Button>
          {imported && (
            <p className="text-xs text-muted-foreground">
              {imported.tokens.length} tokens from {imported.file}
            </p>
          )}
        </div>
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={saving || !name.trim()}>
          <Plus /> {saving ? 'Creating…' : 'Create project'}
        </Button>
      </form>
    </>
  )
}
