import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/page'
import type { Metadata } from 'next'
import { listProjects } from '@/lib/projects/db'
import type { ProjectSummary } from '@/lib/projects/tokens'
import { ProjectsClient } from './projects-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Projects',
  description: 'Save a design system’s tokens as a project and see them drawn with Token UI’s components.',
}

export default async function Page() {
  let projects: ProjectSummary[] | null = null
  try {
    projects = await listProjects()
  } catch {
    projects = null
  }
  return (
    <DocsPage toc={[{ title: 'All projects', url: '#all-projects', depth: 2 }, { title: 'New project', url: '#new-project', depth: 2 }]}>
      <DocsTitle>Projects</DocsTitle>
      <DocsDescription>
        Save a design system’s tokens as a project. Each project draws its tokens with Token UI’s components, and can
        be imported from or exported to a W3C design tokens JSON file.
      </DocsDescription>
      <DocsBody>
        <ProjectsClient projects={projects} />
      </DocsBody>
    </DocsPage>
  )
}
