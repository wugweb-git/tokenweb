import { getCloudflareContext } from '@opennextjs/cloudflare'
import type { Project, ProjectSummary, ProjectToken } from './tokens'

type D1Result<T> = { results: T[] }
type D1Statement = {
  bind(...values: unknown[]): D1Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<D1Result<T>>
  run(): Promise<{ meta: { changes: number } }>
}
type D1Database = { prepare(sql: string): D1Statement }

type Row = {
  id: string
  name: string
  description: string
  tokens: string
  created_at: string
  updated_at: string
}

async function db(): Promise<D1Database> {
  const { env } = await getCloudflareContext({ async: true })
  const binding = (env as unknown as { DB?: D1Database }).DB
  if (!binding) throw new Error('The DB binding is missing. Check wrangler.jsonc.')
  return binding
}

const toProject = (row: Row): Project => ({
  id: row.id,
  name: row.name,
  description: row.description,
  tokens: JSON.parse(row.tokens) as ProjectToken[],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

export async function listProjects(): Promise<ProjectSummary[]> {
  const { results } = await (await db())
    .prepare(
      `SELECT id, name, description, created_at, updated_at, json_array_length(tokens) AS token_count
       FROM projects ORDER BY updated_at DESC LIMIT 200`,
    )
    .all<Omit<Row, 'tokens'> & { token_count: number }>()
  return results.map(r => ({
    id: r.id,
    name: r.name,
    description: r.description,
    tokenCount: r.token_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export async function getProject(id: string): Promise<Project | null> {
  const row = await (await db()).prepare('SELECT * FROM projects WHERE id = ?').bind(id).first<Row>()
  return row ? toProject(row) : null
}

export async function createProject(input: {
  name: string
  description: string
  tokens: ProjectToken[]
}): Promise<Project> {
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  await (await db())
    .prepare(
      'INSERT INTO projects (id, name, description, tokens, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(id, input.name, input.description, JSON.stringify(input.tokens), now, now)
    .run()
  return { id, ...input, createdAt: now, updatedAt: now }
}

export async function updateProject(
  id: string,
  input: { name: string; description: string; tokens: ProjectToken[] },
): Promise<Project | null> {
  const now = new Date().toISOString()
  const { meta } = await (await db())
    .prepare('UPDATE projects SET name = ?, description = ?, tokens = ?, updated_at = ? WHERE id = ?')
    .bind(input.name, input.description, JSON.stringify(input.tokens), now, id)
    .run()
  return meta.changes ? getProject(id) : null
}

export async function deleteProject(id: string): Promise<boolean> {
  const { meta } = await (await db()).prepare('DELETE FROM projects WHERE id = ?').bind(id).run()
  return meta.changes > 0
}
