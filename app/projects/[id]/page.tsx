import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/page'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getProject } from '@/lib/projects/db'
import { kindsOf } from '@/lib/projects/tokens'
import { ProjectClient } from './project-client'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject((await params).id).catch(() => null)
  return { title: project?.name ?? 'Project', robots: { index: false } }
}

export default async function Page({ params }: Props) {
  const project = await getProject((await params).id)
  if (!project) notFound()
  const toc = kindsOf(project.tokens).map(k => ({ title: k.label, url: `#${k.kind}`, depth: 2 }))
  return (
    <DocsPage toc={toc}>
      <DocsTitle>{project.name}</DocsTitle>
      {project.description && <DocsDescription>{project.description}</DocsDescription>}
      <DocsBody>
        <ProjectClient initial={project} />
      </DocsBody>
    </DocsPage>
  )
}
