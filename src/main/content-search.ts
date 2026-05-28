import { readFile } from 'fs/promises'
import { join, parse } from 'path'
import matter from 'gray-matter'
import yaml from 'js-yaml'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMdx from 'remark-mdx'
import type { Root, PhrasingContent } from 'mdast'
import type { MdxJsxFlowElement, MdxJsxAttribute } from 'mdast-util-mdx-jsx'
import { scanProjectTree } from './project-scanner'
import type { SearchResult } from '../shared/types'

export type SearchEntry = {
  filePath: string
  name: string
  type: 'page' | 'entry'
  collectionName?: string
  lines: { lineNumber: number; text: string }[]
}

const yamlEngine = {
  parse: (str: string): object => yaml.load(str, { schema: yaml.JSON_SCHEMA }) as object,
  stringify: (obj: object): string => yaml.dump(obj, { schema: yaml.JSON_SCHEMA }).trim()
}

const parser = unified().use(remarkParse).use(remarkMdx)

function extractPlainText(nodes: PhrasingContent[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') return n.value
      if ('children' in n) return extractPlainText(n.children as PhrasingContent[])
      return ''
    })
    .join('')
}

function extractLines(source: string): { lineNumber: number; text: string }[] {
  const { content } = matter(source, { engines: { yaml: yamlEngine } })
  const tree = parser.parse(content) as Root
  const lines: { lineNumber: number; text: string }[] = []
  let lineNum = 0

  for (const node of tree.children) {
    if (node.type === 'heading' || node.type === 'paragraph') {
      const text = extractPlainText(node.children)
      if (text.trim()) {
        lines.push({ lineNumber: lineNum++, text })
      }
    } else if (node.type === 'blockquote') {
      for (const child of node.children) {
        if (child.type === 'paragraph') {
          const text = extractPlainText(child.children)
          if (text.trim()) {
            lines.push({ lineNumber: lineNum++, text })
          }
        }
      }
    } else if (node.type === 'mdxJsxFlowElement') {
      const jsx = node as MdxJsxFlowElement
      for (const attr of jsx.attributes) {
        if (attr.type === 'mdxJsxAttribute') {
          const a = attr as MdxJsxAttribute
          if (typeof a.value === 'string' && a.value.trim() && !looksLikePath(a.value)) {
            lines.push({ lineNumber: lineNum++, text: a.value })
          }
        }
      }
    }
  }

  return lines
}

function looksLikePath(value: string): boolean {
  return /^[./]/.test(value) || /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|ts)$/i.test(value)
}

export async function buildSearchIndex(projectPath: string): Promise<SearchEntry[]> {
  const tree = await scanProjectTree(projectPath)
  const entries: SearchEntry[] = []

  for (const page of tree.pages) {
    const source = await readFile(page.fullPath, 'utf-8')
    entries.push({
      filePath: page.fullPath,
      name: page.name,
      type: 'page',
      lines: extractLines(source)
    })
  }

  for (const collection of tree.collections) {
    for (const entry of collection.entries) {
      const source = await readFile(entry.fullPath, 'utf-8')
      entries.push({
        filePath: entry.fullPath,
        name: entry.name,
        type: 'entry',
        collectionName: collection.name,
        lines: extractLines(source)
      })
    }
  }

  return entries
}

export function searchIndex(index: SearchEntry[], query: string): SearchResult[] {
  if (!query.trim()) return []

  const lowerQuery = query.toLowerCase()
  const results: SearchResult[] = []

  for (const entry of index) {
    for (const line of entry.lines) {
      if (line.text.toLowerCase().includes(lowerQuery)) {
        results.push({
          filePath: entry.filePath,
          name: entry.name,
          type: entry.type,
          collectionName: entry.collectionName,
          matchLine: line.text,
          lineNumber: line.lineNumber
        })
      }
    }
  }

  return results
}
