import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Github, Loader2, CheckCircle, AlertTriangle, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { GitHubAuthStatus } from '../../../shared/github-auth-types'
import { DEFAULT_GITHUB_AUTH_STATUS } from '../../../shared/github-auth-types'

export function GitHubAuthDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const [status, setStatus] = useState<GitHubAuthStatus>({ ...DEFAULT_GITHUB_AUTH_STATUS })

  useEffect(() => {
    window.api.githubAuthStatus().then(setStatus)
    const unsub = window.api.onGithubAuthStatusChanged(setStatus)
    return unsub
  }, [])

  const handleStart = async (): Promise<void> => {
    await window.api.githubAuthStart()
  }

  const handleCancel = async (): Promise<void> => {
    await window.api.githubAuthCancel()
    onClose()
  }

  const handleRetry = async (): Promise<void> => {
    await window.api.githubAuthStart()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg bg-background p-6 shadow-lg" data-testid="github-auth-dialog">
        <div className="mb-4 flex items-center gap-2">
          <Github className="h-5 w-5" />
          <h2 className="text-lg font-semibold">{t('githubAuth.title')}</h2>
        </div>

        {status.state === 'idle' && (
          <div>
            <p className="mb-6 text-sm text-muted-foreground">{t('githubAuth.description')}</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                {t('githubAuth.cancel')}
              </Button>
              <Button onClick={handleStart} data-testid="github-auth-start">
                {t('githubAuth.startLogin')}
              </Button>
            </div>
          </div>
        )}

        {(status.state === 'awaiting_code' || status.state === 'polling') && (
          <div>
            {status.userCode ? (
              <div className="mb-4">
                <p className="mb-2 text-sm text-muted-foreground">{t('githubAuth.enterCode')}</p>
                <div
                  className="mb-4 rounded-md bg-muted p-4 text-center font-mono text-2xl font-bold tracking-widest"
                  data-testid="github-auth-code"
                >
                  {status.userCode}
                </div>
                {status.verificationUri && (
                  <a
                    href={status.verificationUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mb-4 block text-center text-sm text-primary underline"
                    data-testid="github-auth-link"
                  >
                    {t('githubAuth.openGitHub')}
                  </a>
                )}
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('githubAuth.polling')}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            )}
            <div className="flex justify-end">
              <Button variant="outline" onClick={handleCancel}>
                {t('githubAuth.cancel')}
              </Button>
            </div>
          </div>
        )}

        {status.state === 'success' && (
          <div>
            <div className="mb-6 flex items-center justify-center gap-2 text-green-600">
              <CheckCircle className="h-6 w-6" />
              <span className="text-sm font-medium">{t('githubAuth.success')}</span>
            </div>
            <div className="flex justify-end">
              <Button onClick={onClose}>{t('githubAuth.close')}</Button>
            </div>
          </div>
        )}

        {status.state === 'expired' && (
          <div>
            <div className="mb-6 flex items-center justify-center gap-2 text-yellow-600">
              <Clock className="h-6 w-6" />
              <span className="text-sm">{t('githubAuth.expired')}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                {t('githubAuth.cancel')}
              </Button>
              <Button onClick={handleRetry}>{t('githubAuth.retry')}</Button>
            </div>
          </div>
        )}

        {status.state === 'error' && (
          <div>
            <div className="mb-2 flex items-center justify-center gap-2 text-destructive">
              <AlertTriangle className="h-6 w-6" />
              <span className="text-sm font-medium">{t('githubAuth.error')}</span>
            </div>
            {status.error && (
              <p className="mb-6 text-center text-sm text-muted-foreground">{status.error}</p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                {t('githubAuth.cancel')}
              </Button>
              <Button onClick={handleRetry}>{t('githubAuth.retry')}</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
