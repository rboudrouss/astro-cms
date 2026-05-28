import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { buildSearchIndex, searchIndex, type SearchEntry } from '../src/main/content-search'

let fixtureDir: string

beforeAll(async () => {
  fixtureDir = await mkdtemp(join(tmpdir(), 'search-test-'))

  await mkdir(join(fixtureDir, 'src', 'pages'), { recursive: true })
  await mkdir(join(fixtureDir, 'src', 'content', 'blog'), { recursive: true })

  await writeFile(
    join(fixtureDir, 'src', 'pages', 'index.mdx'),
    `---
title: Accueil
layout: ../layouts/Main.astro
---

# Bienvenue sur le site

Ceci est la page d'accueil avec du contenu important.

<ImageText image="/hero.png" text="Découvrez nos services" reversed={true} />
`
  )

  await writeFile(
    join(fixtureDir, 'src', 'pages', 'about.md'),
    `---
title: À propos
---

## Notre équipe

Nous sommes une association dédiée à la culture.
`
  )

  await writeFile(
    join(fixtureDir, 'src', 'content', 'blog', 'premier-article.mdx'),
    `---
title: Premier article
date: 2024-01-15
---

# Mon premier article de blog

Le contenu de cet article parle de technologie et d'innovation.

<ColorLigne color="#ff0000" label="Section tech" />
`
  )

  await writeFile(
    join(fixtureDir, 'src', 'content', 'blog', 'deuxieme.md'),
    `---
title: Deuxième article
---

Un article sur la culture et les arts.
`
  )
})

afterAll(async () => {
  await rm(fixtureDir, { recursive: true, force: true })
})

describe('buildSearchIndex', () => {
  it('indexes all pages and collection entries', async () => {
    const index = await buildSearchIndex(fixtureDir)
    const names = index.map((e) => e.name).sort()
    expect(names).toEqual(['about', 'deuxieme', 'index', 'premier-article'])
  })

  it('sets correct type and collectionName for entries', async () => {
    const index = await buildSearchIndex(fixtureDir)
    const entry = index.find((e) => e.name === 'premier-article')!
    expect(entry.type).toBe('entry')
    expect(entry.collectionName).toBe('blog')

    const page = index.find((e) => e.name === 'index')!
    expect(page.type).toBe('page')
    expect(page.collectionName).toBeUndefined()
  })

  it('extracts markdown text lines', async () => {
    const index = await buildSearchIndex(fixtureDir)
    const page = index.find((e) => e.name === 'index')!
    const texts = page.lines.map((l) => l.text)
    expect(texts).toContain('Bienvenue sur le site')
    expect(texts).toContain("Ceci est la page d'accueil avec du contenu important.")
  })

  it('extracts string prop values from blocks', async () => {
    const index = await buildSearchIndex(fixtureDir)
    const page = index.find((e) => e.name === 'index')!
    const texts = page.lines.map((l) => l.text)
    expect(texts).toContain('Découvrez nos services')
  })

  it('does not include non-string prop values', async () => {
    const index = await buildSearchIndex(fixtureDir)
    const page = index.find((e) => e.name === 'index')!
    const texts = page.lines.map((l) => l.text)
    expect(texts.some((t) => t.includes('/hero.png'))).toBe(false)
    expect(texts.some((t) => t.includes('true'))).toBe(false)
  })
})

describe('searchIndex', () => {
  let index: SearchEntry[]

  beforeAll(async () => {
    index = await buildSearchIndex(fixtureDir)
  })

  it('finds matches in page content', () => {
    const results = searchIndex(index, 'accueil')
    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].name).toBe('index')
    expect(results[0].matchLine).toContain('accueil')
  })

  it('finds matches in collection entry content', () => {
    const results = searchIndex(index, 'technologie')
    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].name).toBe('premier-article')
    expect(results[0].collectionName).toBe('blog')
  })

  it('finds matches in block string props', () => {
    const results = searchIndex(index, 'services')
    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].matchLine).toContain('services')
  })

  it('is case-insensitive', () => {
    const results = searchIndex(index, 'BIENVENUE')
    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].name).toBe('index')
  })

  it('returns empty array for no matches', () => {
    const results = searchIndex(index, 'xyznonexistent')
    expect(results).toEqual([])
  })

  it('returns results with correct structure', () => {
    const results = searchIndex(index, 'culture')
    expect(results.length).toBeGreaterThanOrEqual(1)
    for (const r of results) {
      expect(r).toHaveProperty('filePath')
      expect(r).toHaveProperty('name')
      expect(r).toHaveProperty('type')
      expect(r).toHaveProperty('matchLine')
      expect(r).toHaveProperty('lineNumber')
    }
  })

  it('returns empty for empty query', () => {
    const results = searchIndex(index, '')
    expect(results).toEqual([])
  })
})
