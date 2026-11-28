import type * as PageTree from 'fumadocs-core/page-tree'
import { icons } from 'lucide-react'
import { createElement } from 'react'
import type { ProjectSummary } from './tokens'

/**
 * Adds a "Projects" group to the docs sidebar, right after Overview.
 * The docs pages are static, so there it only links to the list; the
 * /projects layout passes the saved projects so each one gets a link.
 */
export function withProjects(tree: PageTree.Root, projects?: ProjectSummary[]): PageTree.Root {
  const folder: PageTree.Folder = {
    type: 'folder',
    name: 'Projects',
    icon: createElement(icons.FolderKanban),
    defaultOpen: true,
    children: [
      { type: 'page', name: 'All projects', url: '/projects' },
      ...(projects ?? []).map(
        (p): PageTree.Item => ({ type: 'page', name: p.name, url: `/projects/${p.id}` }),
      ),
    ],
  }
  const children = [...tree.children]
  const overview = children.findIndex(n => n.type === 'folder' && n.name === 'Overview')
  children.splice(overview + 1, 0, folder)
  return { ...tree, children }
}
