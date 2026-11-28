import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import type { ReactNode } from 'react'
import { baseOptions } from '@/lib/layout.shared'
import { listProjects } from '@/lib/projects/db'
import type { ProjectSummary } from '@/lib/projects/tokens'
import { withProjects } from '@/lib/projects/tree'
import { source } from '@/lib/source'

export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: ReactNode }) {
  let projects: ProjectSummary[] = []
  try {
    projects = await listProjects()
  } catch {
    // The sidebar still links to the list page, which reports the failure.
  }
  return (
    <DocsLayout tree={withProjects(source.pageTree, projects)} {...baseOptions()}>
      {children}
    </DocsLayout>
  )
}
