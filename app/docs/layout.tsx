import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import { baseOptions } from '@/lib/layout.shared'
import { withProjects } from '@/lib/projects/tree'
import { source } from '@/lib/source'

export default function Layout({ children }: LayoutProps<'/docs'>) {
  return (
    <DocsLayout tree={withProjects(source.pageTree)} {...baseOptions()}>
      {children}
    </DocsLayout>
  )
}
