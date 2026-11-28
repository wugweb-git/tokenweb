import { NextResponse } from 'next/server'
import { createProject, listProjects } from '@/lib/projects/db'
import { parseDescription, parseName, parseTokens, ValidationError } from '@/lib/projects/tokens'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ projects: await listProjects() })
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const project = await createProject({
      name: parseName(body.name),
      description: parseDescription(body.description),
      tokens: parseTokens(body.tokens ?? []),
    })
    return NextResponse.json({ project }, { status: 201 })
  } catch (error) {
    if (error instanceof ValidationError || error instanceof SyntaxError)
      return NextResponse.json({ error: error.message }, { status: 400 })
    throw error
  }
}
