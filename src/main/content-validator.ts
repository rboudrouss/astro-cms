import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMdx from 'remark-mdx'
import { readFile, readdir, access } from 'fs/promises'
import { join, parse, relative } from 'path'
import type { PublishValidationIssue, FileChange } from '../shared/git-types'

const mdxParser = unified().use(remarkParse).use(remarkMdx)

export function validateMdxSyntax(
  content: string,
  filePath: string
): PublishValidationIssue[] {
  try {
    mdxParser.parse(content)
    return []
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return [
      {
        severity: 'error',
        code: 'invalid-mdx',
        message: `MDX parse error: ${message}`,
        filePath
      }
    ]
  }
}

const INTERNAL_LINK_RE = /(?<!!)\[([^\]]*)\]\(([^)]+)\)/g

export function validateInternalLinks(
  content: string,
  filePath: string,
  existingSlugs: Set<string>
): PublishValidationIssue[] {
  const issues: PublishValidationIssue[] = []
  const lines = content.split('\n')

  for (let i = 0; i < lines.length; i++) {
    let match: RegExpExecArray | null
    INTERNAL_LINK_RE.lastIndex = 0
    while ((match = INTERNAL_LINK_RE.exec(lines[i])) !== null) {
      const href = match[2]
      if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('#')) {
        continue
      }
      const slug = href.replace(/^\//, '').replace(/\/$/, '').split('#')[0]
      if (slug && !existingSlugs.has(slug)) {
        issues.push({
          severity: 'warning',
          code: 'broken-link',
          message: `Broken internal link: ${href}`,
          filePath,
          line: i + 1
        })
      }
    }
  }

  return issues
}

const IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/g

export function validateImageReferences(
  content: string,
  filePath: string,
  existingAssets: Set<string>
): PublishValidationIssue[] {
  const issues: PublishValidationIssue[] = []
  const lines = content.split('\n')

  for (let i = 0; i < lines.length; i++) {
    let match: RegExpExecArray | null
    IMAGE_RE.lastIndex = 0
    while ((match = IMAGE_RE.exec(lines[i])) !== null) {
      const src = match[2]
      if (src.startsWith('http://') || src.startsWith('https://')) {
        continue
      }
      const assetPath = src.replace(/^\//, '')
      if (!existingAssets.has(assetPath)) {
        issues.push({
          severity: 'warning',
          code: 'missing-image',
          message: `Missing image: ${src}`,
          filePath,
          line: i + 1
        })
      }
    }
  }

  return issues
}

export function validateContentFile(
  content: string,
  filePath: string,
  existingSlugs: Set<string>,
  existingAssets: Set<string>
): PublishValidationIssue[] {
  return [
    ...validateMdxSyntax(content, filePath),
    ...validateInternalLinks(content, filePath, existingSlugs),
    ...validateImageReferences(content, filePath, existingAssets)
  ]
}

const CONTENT_EXTENSIONS = new Set(['.md', '.mdx'])

async function pathExists(p: string): Promise<boolean> {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

async function collectSlugs(pagesDir: string, prefix = ''): Promise<Set<string>> {
  const slugs = new Set<string>()
  let entries
  try {
    entries = await readdir(pagesDir, { withFileTypes: true })
  } catch {
    return slugs
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const sub = await collectSlugs(join(pagesDir, entry.name), prefix ? `${prefix}/${entry.name}` : entry.name)
      sub.forEach((s) => slugs.add(s))
    } else if (CONTENT_EXTENSIONS.has(parse(entry.name).ext)) {
      const name = parse(entry.name).name
      const slug = name === 'index'
        ? (prefix || 'index')
        : (prefix ? `${prefix}/${name}` : name)
      slugs.add(slug)
    }
  }
  return slugs
}

async function collectAssets(dir: string, prefix = ''): Promise<Set<string>> {
  const assets = new Set<string>()
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return assets
  }
  for (const entry of entries) {
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      const sub = await collectAssets(join(dir, entry.name), relPath)
      sub.forEach((a) => assets.add(a))
    } else {
      assets.add(relPath)
    }
  }
  return assets
}

export async function validateContentFiles(
  projectPath: string,
  changedFiles: FileChange[]
): Promise<PublishValidationIssue[]> {
  const contentFiles = changedFiles.filter(
    (f) => f.status !== 'deleted' && CONTENT_EXTENSIONS.has(parse(f.path).ext)
  )
  if (contentFiles.length === 0) return []

  const pagesDir = join(projectPath, 'src', 'pages')
  const assetsDir = join(projectPath, 'public')

  const assetsExists = await pathExists(assetsDir)
  const [existingSlugs, existingAssets] = await Promise.all([
    collectSlugs(pagesDir),
    assetsExists ? collectAssets(assetsDir) : Promise.resolve(new Set<string>())
  ])

  const issues: PublishValidationIssue[] = []
  for (const file of contentFiles) {
    const fullPath = join(projectPath, file.path)
    try {
      const content = await readFile(fullPath, 'utf-8')
      issues.push(...validateContentFile(content, file.path, existingSlugs, existingAssets))
    } catch {
      // File unreadable — skip
    }
  }

  return issues
}
