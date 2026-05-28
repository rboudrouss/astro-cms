import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SearchBar } from '../src/renderer/src/components/SearchBar'
import type { SearchResult } from '../src/shared/types'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'search.placeholder': 'Search content…',
        'search.noResults': 'No results',
        'search.results': '{{count}} result(s)',
        'search.page': 'Page',
        'search.entry': 'Entry'
      }
      return map[key] ?? key
    }
  })
}))

const mockResults: SearchResult[] = [
  {
    filePath: '/project/src/pages/index.mdx',
    name: 'index',
    type: 'page',
    matchLine: "Bienvenue sur la page d'accueil",
    lineNumber: 0
  },
  {
    filePath: '/project/src/content/blog/article.mdx',
    name: 'article',
    type: 'entry',
    collectionName: 'blog',
    matchLine: 'Un article sur la page web',
    lineNumber: 2
  }
]

describe('SearchBar', () => {
  beforeEach(() => {
    vi.mocked(window.api.searchContent).mockResolvedValue([])
  })

  it('renders the search input', () => {
    render(
      <SearchBar
        projectPath="/project"
        onNavigate={vi.fn()}
        onClose={vi.fn()}
      />
    )
    expect(screen.getByPlaceholderText('Search content…')).toBeInTheDocument()
  })

  it('calls searchContent on input and displays results', async () => {
    vi.mocked(window.api.searchContent).mockResolvedValue(mockResults)
    const user = userEvent.setup()

    render(
      <SearchBar
        projectPath="/project"
        onNavigate={vi.fn()}
        onClose={vi.fn()}
      />
    )

    await user.type(screen.getByPlaceholderText('Search content…'), 'page')

    await waitFor(() => {
      expect(window.api.searchContent).toHaveBeenCalledWith('/project', 'page')
    })

    await waitFor(() => {
      expect(screen.getByText(/Bienvenue sur la page d'accueil/)).toBeInTheDocument()
      expect(screen.getByText(/Un article sur la page web/)).toBeInTheDocument()
    })
  })

  it('calls onNavigate when clicking a result', async () => {
    vi.mocked(window.api.searchContent).mockResolvedValue(mockResults)
    const onNavigate = vi.fn()
    const user = userEvent.setup()

    render(
      <SearchBar
        projectPath="/project"
        onNavigate={onNavigate}
        onClose={vi.fn()}
      />
    )

    await user.type(screen.getByPlaceholderText('Search content…'), 'page')

    await waitFor(() => {
      expect(screen.getByText(/Bienvenue sur la page d'accueil/)).toBeInTheDocument()
    })

    await user.click(screen.getByText(/Bienvenue sur la page d'accueil/))

    expect(onNavigate).toHaveBeenCalledWith(mockResults[0])
  })

  it('calls onClose when pressing Escape', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()

    render(
      <SearchBar
        projectPath="/project"
        onNavigate={vi.fn()}
        onClose={onClose}
      />
    )

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('shows no results message when search finds nothing', async () => {
    vi.mocked(window.api.searchContent).mockResolvedValue([])
    const user = userEvent.setup()

    render(
      <SearchBar
        projectPath="/project"
        onNavigate={vi.fn()}
        onClose={vi.fn()}
      />
    )

    await user.type(screen.getByPlaceholderText('Search content…'), 'nonexistent')

    await waitFor(() => {
      expect(screen.getByText('No results')).toBeInTheDocument()
    })
  })

  it('focuses the input on mount', () => {
    render(
      <SearchBar
        projectPath="/project"
        onNavigate={vi.fn()}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByPlaceholderText('Search content…')).toHaveFocus()
  })
})
