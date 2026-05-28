import matter from 'gray-matter'
import yaml from 'js-yaml'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import remarkMdx from 'remark-mdx'
import type { Root, Heading, Paragraph, Blockquote, List, PhrasingContent } from 'mdast'

export type TextNodeInfo = {
  index: number
  type: 'heading' | 'paragraph' | 'blockquote' | 'list'
  depth?: number
  ordered?: boolean
  content: string
  textContent: string
  position: {
    start: { line: number; column: number; offset: number }
    end: { line: number; column: number; offset: number }
  }
}

const yamlEngine = {
  parse: (str: string): object => yaml.load(str, { schema: yaml.JSON_SCHEMA }) as object,
  stringify: (obj: object): string => yaml.dump(obj, { schema: yaml.JSON_SCHEMA }).trim()
}

const parser = unified().use(remarkParse).use(remarkMdx)
const serializer = unified()
  .use(remarkStringify, { bullet: '-', rule: '-' })
  .use(remarkMdx)

function extractPlainText(nodes: PhrasingContent[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') return n.value
      if ('children' in n) return extractPlainText(n.children as PhrasingContent[])
      return ''
    })
    .join('')
}

function serializeNode(node: Heading | Paragraph | Blockquote | List): string {
  const tree: Root = { type: 'root', children: [node] }
  return serializer.stringify(tree).trimEnd()
}

export async function extractTextNodes(source: string): Promise<TextNodeInfo[]> {
  const { content } = matter(source, { engines: { yaml: yamlEngine } })
  const body = parser.parse(content)
  const nodes: TextNodeInfo[] = []
  let index = 0

  for (const node of body.children) {
    if (node.type === 'heading') {
      nodes.push({
        index: index++,
        type: 'heading',
        depth: node.depth,
        content: serializeNode(node),
        textContent: extractPlainText(node.children),
        position: node.position! as TextNodeInfo['position']
      })
    } else if (node.type === 'paragraph') {
      nodes.push({
        index: index++,
        type: 'paragraph',
        content: serializeNode(node),
        textContent: extractPlainText(node.children),
        position: node.position! as TextNodeInfo['position']
      })
    } else if (node.type === 'blockquote') {
      const innerText = node.children
        .filter((c): c is Paragraph => c.type === 'paragraph')
        .map((p) => extractPlainText(p.children))
        .join('\n')
      nodes.push({
        index: index++,
        type: 'blockquote',
        content: serializeNode(node),
        textContent: innerText,
        position: node.position! as TextNodeInfo['position']
      })
    } else if (node.type === 'list') {
      const itemTexts = node.children.map((li) => {
        const paras = li.children.filter((c): c is Paragraph => c.type === 'paragraph')
        return paras.map((p) => extractPlainText(p.children)).join('\n')
      })
      nodes.push({
        index: index++,
        type: 'list',
        ordered: node.ordered ?? false,
        content: serializeNode(node),
        textContent: itemTexts.join('\n'),
        position: node.position! as TextNodeInfo['position']
      })
    }
  }

  return nodes
}

export async function updateTextContent(
  source: string,
  nodeIndex: number,
  newMarkdown: string
): Promise<string> {
  const { content } = matter(source, { engines: { yaml: yamlEngine } })
  const nodes = await extractTextNodes(source)
  const target = nodes.find((n) => n.index === nodeIndex)
  if (!target) return source

  const contentStart = source.length - content.length
  const start = contentStart + target.position.start.offset
  const end = contentStart + target.position.end.offset

  return source.slice(0, start) + newMarkdown + source.slice(end)
}
