import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Upload, Loader2, CheckCircle, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GitHubAuthDialog } from '@/components/GitHubAuthDialog'
import type { GitWorkflowStatus } from '../../../shared/git-types'

type ToastInfo = {
  type: 'success' | 'error'
  message: string
}

const TOAST_DURATION_MS = 3500

export function SaveButton({ gitStatus }: { gitStatus: GitWorkflowStatus }): React.JSX.Element {
  const { t } = useTranslation()
  const [showAuthDialog, setShowAuthDialog] = useState(false)
  const [toast, setToast] = useState<ToastInfo | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveTriggeredRef = useRef(false)
  const prevStateRef = useRef(gitStatus.state)

  const busy = gitStatus.state === 'pushing' || gitStatus.state === 'committing' || gitStatus.state === 'publishing'

  const showToast = useCallback((info: ToastInfo) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(info)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, TOAST_DURATION_MS)
  }, [])

  useEffect(() => {
    const prev = prevStateRef.current
    prevStateRef.current = gitStatus.state

    if (!saveTriggeredRef.current) return

    if (prev === 'pushing' && gitStatus.state === 'idle') {
      saveTriggeredRef.current = false
      showToast({ type: 'success', message: t('git.saveSuccess') })
    } else if (prev === 'pushing' && gitStatus.state === 'error') {
      saveTriggeredRef.current = false
      showToast({ type: 'error', message: gitStatus.error ?? t('git.saveError') })
    }
  }, [gitStatus.state, gitStatus.error, t, showToast])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const doSave = useCallback(async () => {
    saveTriggeredRef.current = true
    await window.api.gitSave()
  }, [])

  const handleClick = useCallback(async () => {
    const isAuthed = await window.api.githubAuthCheck()
    if (!isAuthed) {
      setShowAuthDialog(true)
      return
    }
    await doSave()
  }, [doSave])

  const handleAuthClose = useCallback(() => {
    setShowAuthDialog(false)
  }, [])

  const handleAuthSuccess = useCallback(() => {
    setShowAuthDialog(false)
    doSave()
  }, [doSave])

  return (
    <>
      <Button
        data-testid="save-button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={handleClick}
      >
        {busy ? (
          <Loader2 className="mr-1 h-4 w-4 animate-spin" />
        ) : (
          <Upload className="mr-1 h-4 w-4" />
        )}
        {t('git.save')}
      </Button>

      {showAuthDialog && (
        <SaveAuthDialog onClose={handleAuthClose} onSuccess={handleAuthSuccess} />
      )}

      {toast && (
        <div
          data-testid="save-toast"
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border px-4 py-3 shadow-lg ${
            toast.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span className="text-sm">{toast.message}</span>
        </div>
      )}
    </>
  )
}

function SaveAuthDialog({
  onClose,
  onSuccess
}: {
  onClose: () => void
  onSuccess: () => void
}): React.JSX.Element {
  useEffect(() => {
    const unsub = window.api.onGithubAuthStatusChanged((status) => {
      if (status.state === 'success') {
        onSuccess()
      }
    })
    return unsub
  }, [onSuccess])

  return <GitHubAuthDialog onClose={onClose} />
}
