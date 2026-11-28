import { NextResponse } from 'next/server'
import { deleteProject, getProject, updateProject } from '@/lib/projects/db'
import { parseDescription, parseName, parseTokens, ValidationError } from '@/lib/projects/tokens'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: 'Project not found.' }, { status: 404 })

export async function GET(_request: Request, { params }: Params) {
  const project = await getProject((await params).id)
  return project ? NextResponse.json({ project }) : notFound()
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const project = await updateProject((await params).id, {
      name: parseName(body.name),
      description: parseDescription(body.description),
      tokens: parseTokens(body.tokens),
    })
    return project ? NextResponse.json({ project }) : notFound()
  } catch (error) {
    if (error instanceof ValidationError || error instanceof SyntaxError)
      return NextResponse.json({ error: error.message }, { status: 400 })
    throw error
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  return (await deleteProject((await params).id)) ? new NextResponse(null, { status: 204 }) : notFound()
}
