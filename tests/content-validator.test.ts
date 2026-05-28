import { describe, it, expect } from 'vitest'
import { join } from 'path'
import { readFile } from 'fs/promises'
import {
  validateMdxSyntax,
  validateInternalLinks,
  validateImageReferences,
  validateContentFile
} from '../src/main/content-validator'

const FIXTURES = join(__dirname, 'fixtures', 'validation')

describe('content-validator', () => {
  describe('validateMdxSyntax', () => {
    it('returns no issues for valid MDX', async () => {
      const content = await readFile(join(FIXTURES, 'valid-page.mdx'), 'utf-8')
      const issues = validateMdxSyntax(content, 'src/pages/valid.mdx')
      expect(issues).toEqual([])
    })

    it('returns error for invalid MDX (unclosed JSX tag)', async () => {
      const content = await readFile(join(FIXTURES, 'invalid-mdx.mdx'), 'utf-8')
      const issues = validateMdxSyntax(content, 'src/pages/invalid.mdx')
      expect(issues).toHaveLength(1)
      expect(issues[0]).toMatchObject({
        severity: 'error',
        code: 'invalid-mdx',
        filePath: 'src/pages/invalid.mdx'
      })
    })
  })

  describe('validateInternalLinks', () => {
    it('returns no issues when all links are valid', () => {
      const content = 'Check [about](/about) page.'
      const existingSlugs = new Set(['about', 'index'])
      const issues = validateInternalLinks(content, 'src/pages/index.mdx', existingSlugs)
      expect(issues).toEqual([])
    })

    it('returns warnings for broken internal links', async () => {
      const content = await readFile(join(FIXTURES, 'broken-links.mdx'), 'utf-8')
      const existingSlugs = new Set(['index', 'about'])
      const issues = validateInternalLinks(content, 'src/pages/broken.mdx', existingSlugs)
      expect(issues).toHaveLength(2)
      expect(issues[0]).toMatchObject({
        severity: 'warning',
        code: 'broken-link',
        filePath: 'src/pages/broken.mdx'
      })
      expect(issues[1]).toMatchObject({
        severity: 'warning',
        code: 'broken-link'
      })
    })

    it('ignores external links', () => {
      const content = '[Google](https://google.com) and [MDN](http://mdn.io)'
      const issues = validateInternalLinks(content, 'src/pages/index.mdx', new Set())
      expect(issues).toEqual([])
    })

    it('ignores anchor-only links', () => {
      const content = '[section](#my-section)'
      const issues = validateInternalLinks(content, 'src/pages/index.mdx', new Set())
      expect(issues).toEqual([])
    })
  })

  describe('validateImageReferences', () => {
    it('returns no issues when all images exist', () => {
      const content = '![alt](/images/hero.png)'
      const existingAssets = new Set(['images/hero.png'])
      const issues = validateImageReferences(content, 'src/pages/index.mdx', existingAssets)
      expect(issues).toEqual([])
    })

    it('returns warnings for missing images', async () => {
      const content = await readFile(join(FIXTURES, 'missing-images.mdx'), 'utf-8')
      const existingAssets = new Set(['images/other.png'])
      const issues = validateImageReferences(content, 'src/pages/missing.mdx', existingAssets)
      expect(issues).toHaveLength(2)
      expect(issues[0]).toMatchObject({
        severity: 'warning',
        code: 'missing-image',
        filePath: 'src/pages/missing.mdx'
      })
      expect(issues[1]).toMatchObject({
        severity: 'warning',
        code: 'missing-image'
      })
    })

    it('ignores external image URLs', () => {
      const content = '![ext](https://example.com/img.png)'
      const issues = validateImageReferences(content, 'src/pages/index.mdx', new Set())
      expect(issues).toEqual([])
    })
  })

  describe('validateContentFile', () => {
    it('returns no issues for a valid file', async () => {
      const content = await readFile(join(FIXTURES, 'valid-page.mdx'), 'utf-8')
      const issues = validateContentFile(
        content,
        'src/pages/valid.mdx',
        new Set(['about']),
        new Set(['images/hero.png'])
      )
      expect(issues).toEqual([])
    })

    it('combines MDX, link, and image issues', async () => {
      const content = await readFile(join(FIXTURES, 'invalid-mdx.mdx'), 'utf-8')
      const issues = validateContentFile(
        content,
        'src/pages/invalid.mdx',
        new Set(),
        new Set()
      )
      const mdxIssues = issues.filter((i) => i.code === 'invalid-mdx')
      expect(mdxIssues.length).toBeGreaterThanOrEqual(1)
    })
  })
})
