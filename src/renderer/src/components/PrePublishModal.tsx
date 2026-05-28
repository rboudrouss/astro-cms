import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  Loader2,
  FilePlus,
  FilePenLine,
  FileX,
  AlertTriangle,
  AlertCircle,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { PrePublishReport, FileChange } from '../../../shared/git-types'

const STATUS_ICONS: Record<FileChange['status'], typeof FilePlus> = {
  added: FilePlus,
  modified: FilePenLine,
  deleted: FileX
}

const STATUS_COLORS: Record<FileChange['status'], string> = {
  added: 'text-green-600',
  modified: 'text-blue-600',
  deleted: 'text-red-600'
}

const STATUS_TRANSLATION_KEYS: Record<FileChange['status'], string> = {
  added: 'git.prePublishAdded',
  modified: 'git.prePublishModified',
  deleted: 'git.prePublishDeleted'
}

export function PrePublishModal({
  projectPath,
  onConfirm,
  onCancel
}: {
  projectPath: string
  onConfirm: () => void
  onCancel: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [report, setReport] = useState<PrePublishReport | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    window.api.gitPrePublish(projectPath).then((r) => {
      if (!cancelled) {
        setReport(r)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [projectPath])

  const errors = report?.issues.filter((i) => i.severity === 'error') ?? []
  const warnings = report?.issues.filter((i) => i.severity === 'warning') ?? []
  const hasErrors = errors.length > 0
  const hasWarnings = warnings.length > 0

  return (
    <div
      data-testid="pre-publish-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
    >
      <div className="w-full max-w-lg rounded-lg bg-background p-6 shadow-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('git.prePublishTitle')}</h2>
          <button data-testid="pre-publish-close" onClick={onCancel} className="text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div data-testid="pre-publish-loading" className="flex items-center gap-2 py-8 justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>{t('git.prePublishLoading')}</span>
          </div>
        )}

        {!loading && report && (
          <>
            {report.changedFiles.length === 0 ? (
              <p data-testid="pre-publish-no-changes" className="py-4 text-center text-muted-foreground">
                {t('git.prePublishNoChanges')}
              </p>
            ) : (
              <>
                <p className="mb-3 text-sm text-muted-foreground">
                  {t('git.prePublishSummary', { count: report.changedFiles.length })}
                </p>

                <div data-testid="pre-publish-file-list" className="mb-4 max-h-48 overflow-y-auto rounded border">
                  {report.changedFiles.map((f) => {
                    const Icon = STATUS_ICONS[f.status]
                    return (
                      <div key={f.path} className="flex items-center gap-2 px-3 py-1.5 text-sm border-b last:border-b-0">
                        <Icon className={`h-4 w-4 flex-shrink-0 ${STATUS_COLORS[f.status]}`} />
                        <span className="truncate">{f.path}</span>
                        <span className={`ml-auto text-xs ${STATUS_COLORS[f.status]}`}>
                          {t(STATUS_TRANSLATION_KEYS[f.status])}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            {hasErrors && (
              <div data-testid="pre-publish-errors" className="mb-3 rounded border border-red-200 bg-red-50 p-3">
                <div className="mb-2 flex items-center gap-1 text-sm font-medium text-red-800">
                  <AlertCircle className="h-4 w-4" />
                  {t('git.prePublishErrors')}
                </div>
                <ul className="space-y-1">
                  {errors.map((issue, i) => (
                    <li key={i} className="text-xs text-red-700">
                      <span className="font-mono">{issue.filePath}</span>
                      {issue.line ? `:${issue.line}` : ''} — {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {hasWarnings && (
              <div data-testid="pre-publish-warnings" className="mb-3 rounded border border-amber-200 bg-amber-50 p-3">
                <div className="mb-2 flex items-center gap-1 text-sm font-medium text-amber-800">
                  <AlertTriangle className="h-4 w-4" />
                  {t('git.prePublishWarnings')}
                </div>
                <ul className="space-y-1">
                  {warnings.map((issue, i) => (
                    <li key={i} className="text-xs text-amber-700">
                      <span className="font-mono">{issue.filePath}</span>
                      {issue.line ? `:${issue.line}` : ''} — {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={onCancel}>
                {t('git.prePublishCancel')}
              </Button>
              <PublishAction hasErrors={hasErrors} hasWarnings={hasWarnings} onConfirm={onConfirm} t={t} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function PublishAction({
  hasErrors,
  hasWarnings,
  onConfirm,
  t
}: {
  hasErrors: boolean
  hasWarnings: boolean
  onConfirm: () => void
  t: TFunction
}): React.JSX.Element {
  if (hasErrors) {
    return (
      <Button size="sm" disabled data-testid="pre-publish-blocked">
        {t('git.prePublishBlocked')}
      </Button>
    )
  }
  if (hasWarnings) {
    return (
      <Button size="sm" onClick={onConfirm} data-testid="pre-publish-bypass" variant="default">
        {t('git.prePublishBypass')}
      </Button>
    )
  }
  return (
    <Button size="sm" onClick={onConfirm} data-testid="pre-publish-confirm">
      {t('git.prePublishConfirm')}
    </Button>
  )
}
