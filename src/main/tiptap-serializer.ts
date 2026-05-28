import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import remarkRehype from 'remark-rehype'
import rehypeParse from 'rehype-parse'
import rehypeStringify from 'rehype-stringify'
import rehypeRemark from 'rehype-remark'

const mdToHtml = unified()
  .use(remarkParse)
  .use(remarkRehype)
  .use(rehypeStringify)

const htmlToMd = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeRemark)
  .use(remarkStringify, { bullet: '-', emphasis: '*', strong: '*' })

export async function markdownToHtml(markdown: string): Promise<string> {
  const result = await mdToHtml.process(markdown)
  return String(result)
}

export async function htmlToMarkdown(html: string): Promise<string> {
  const result = await htmlToMd.process(html)
  return String(result)
}

export function sanitizePastedHtml(html: string): string {
  let s = html
  s = s.replace(/\s*class="Mso[^"]*"/gi, '')
  s = s.replace(/\s*style="[^"]*mso-[^"]*"/gi, '')
  s = s.replace(/\s*style="[^"]*"/gi, '')
  s = s.replace(/<b\b([^>]*)>/gi, '<strong$1>')
  s = s.replace(/<\/b>/gi, '</strong>')
  s = s.replace(/<i\b([^>]*)>/gi, '<em$1>')
  s = s.replace(/<\/i>/gi, '</em>')
  s = s.replace(/<span[^>]*>\s*<\/span>/gi, '')
  s = s.replace(/<div[^>]*>\s*<\/div>/gi, '')
  s = s.replace(/<span[^>]*>([\s\S]*?)<\/span>/gi, '$1')
  s = s.replace(/<o:p>[\s\S]*?<\/o:p>/gi, '')
  return s
}
