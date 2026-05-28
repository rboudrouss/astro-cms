import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, FileText, FolderOpen, X } from 'lucide-react'
import type { SearchResult } from '../../../shared/types'

const DEBOUNCE_MS = 300

export function SearchBar({
  projectPath,
  onNavigate,
  onClose
}: {
  projectPath: string
  onNavigate: (result: SearchResult) => void
  onClose: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const doSearch = useCallback(
    async (q: string) => {
      if (!q.trim()) {
        setResults([])
        setHasSearched(false)
        return
      }
      const r = await window.api.searchContent(projectPath, q)
      setResults(r)
      setHasSearched(true)
    },
    [projectPath]
  )

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value
      setQuery(value)
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => doSearch(value), DEBOUNCE_MS)
    },
    [doSearch]
  )

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20">
      <div className="w-full max-w-lg rounded-lg bg-background shadow-lg">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={handleChange}
            placeholder={t('search.placeholder')}
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <button onClick={onClose} className="rounded p-1 hover:bg-accent">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {hasSearched && results.length === 0 && (
          <div className="px-3 py-4 text-center text-sm text-muted-foreground">
            {t('search.noResults')}
          </div>
        )}

        {results.length > 0 && (
          <ul className="max-h-80 overflow-y-auto py-1">
            {results.map((result, i) => (
              <li key={`${result.filePath}-${result.lineNumber}-${i}`}>
                <button
                  onClick={() => onNavigate(result)}
                  className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-accent/50"
                >
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {result.type === 'page' ? (
                      <FileText className="h-3 w-3" />
                    ) : (
                      <FolderOpen className="h-3 w-3" />
                    )}
                    <span>
                      {result.collectionName
                        ? `${result.collectionName}/${result.name}`
                        : result.name}
                    </span>
                  </div>
                  <span className="truncate text-sm">{result.matchLine}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
