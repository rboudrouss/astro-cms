import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GitBranch, Loader2, CheckCircle, AlertTriangle, FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isValidGitHttpsUrl } from '../../../shared/git-url'
import type { CloneProjectResult } from '../../../shared/types'

type CloneState =
  | { step: 'idle' }
  | { step: 'cloning' }
  | { step: 'done'; result: CloneProjectResult }

export function CloneDialog({
  onClose,
  onCloned,
  onAuthRequired
}: {
  onClose: () => void
  onCloned: (projectPath: string) => void
  onAuthRequired: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [url, setUrl] = useState('')
  const [destDir, setDestDir] = useState<string | null>(null)
  const [urlTouched, setUrlTouched] = useState(false)
  const [state, setState] = useState<CloneState>({ step: 'idle' })

  const isValidUrl = isValidGitHttpsUrl(url)
  const canClone = isValidUrl && destDir !== null && state.step !== 'cloning'
  const showUrlError = urlTouched && url.length > 0 && !isValidUrl

  const handleSelectFolder = async (): Promise<void> => {
    const selected = await window.api.selectDirectory()
    if (selected) setDestDir(selected)
  }

  const handleClone = async (): Promise<void> => {
    if (!canClone || !destDir) return
    setState({ step: 'cloning' })

    const result = await window.api.cloneProject(url, destDir)
    setState({ step: 'done', result })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg bg-background p-6 shadow-lg" data-testid="clone-dialog">
        <div className="mb-4 flex items-center gap-2">
          <GitBranch className="h-5 w-5" />
          <h2 className="text-lg font-semibold">{t('cloneDialog.title')}</h2>
        </div>

        {state.step === 'idle' && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">{t('cloneDialog.urlLabel')}</label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={() => setUrlTouched(true)}
                placeholder={t('cloneDialog.urlPlaceholder')}
                className="w-full rounded-md border px-3 py-2 text-sm"
              />
              {showUrlError && (
                <p className="mt-1 text-xs text-destructive">{t('cloneDialog.urlInvalid')}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">{t('cloneDialog.destLabel')}</label>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  {destDir ?? t('cloneDialog.noFolderSelected')}
                </span>
                <Button variant="outline" size="sm" onClick={handleSelectFolder}>
                  <FolderOpen className="mr-1 h-4 w-4" />
                  {t('cloneDialog.selectFolder')}
                </Button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={onClose}>
                {t('cloneDialog.cancel')}
              </Button>
              <Button onClick={handleClone} disabled={!canClone}>
                {t('cloneDialog.clone')}
              </Button>
            </div>
          </div>
        )}

        {state.step === 'cloning' && (
          <div className="flex flex-col items-center gap-3 py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{t('cloneDialog.cloning')}</p>
          </div>
        )}

        {state.step === 'done' && state.result.status === 'success' && (
          <div>
            <div className="mb-6 flex items-center justify-center gap-2 text-green-600">
              <CheckCircle className="h-6 w-6" />
              <span className="text-sm font-medium">{t('cloneDialog.successValid')}</span>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => onCloned(state.result.status === 'success' ? state.result.project.path : '')}>
                {t('cloneDialog.close')}
              </Button>
            </div>
          </div>
        )}

        {state.step === 'done' && state.result.status === 'auth_required' && (
          <div>
            <div className="mb-4 flex items-center justify-center gap-2 text-yellow-600">
              <AlertTriangle className="h-6 w-6" />
              <span className="text-sm">{t('cloneDialog.authRequired')}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                {t('cloneDialog.cancel')}
              </Button>
              <Button onClick={onAuthRequired}>
                {t('cloneDialog.connectGitHub')}
              </Button>
            </div>
          </div>
        )}

        {state.step === 'done' && state.result.status === 'error' && (
          <div>
            <div className="mb-2 flex items-center justify-center gap-2 text-destructive">
              <AlertTriangle className="h-6 w-6" />
              <span className="text-sm font-medium">{t('cloneDialog.errorTitle')}</span>
            </div>
            <p className="mb-6 text-center text-sm text-muted-foreground">
              {state.result.message}
            </p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setState({ step: 'idle' })}>
                {t('cloneDialog.cancel')}
              </Button>
            </div>
          </div>
        )}

        {state.step === 'done' && state.result.status === 'invalid_project' && (
          <div>
            <div className="mb-4 flex items-center justify-center gap-2 text-yellow-600">
              <AlertTriangle className="h-6 w-6" />
              <span className="text-sm">{t('cloneDialog.invalidProject')}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                {t('cloneDialog.cancel')}
              </Button>
              <Button
                onClick={() => {
                  if (state.result.status === 'invalid_project') {
                    onCloned(state.result.projectPath)
                  }
                }}
              >
                {t('cloneDialog.initProject')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
