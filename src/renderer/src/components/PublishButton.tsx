import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Rocket, Loader2, CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GitHubAuthDialog } from '@/components/GitHubAuthDialog'
import { PrePublishModal } from '@/components/PrePublishModal'
import type { GitWorkflowStatus } from '../../../shared/git-types'

type ToastInfo = {
  type: 'success' | 'error' | 'conflict'
  message: string
}

const TOAST_DURATION_MS = 3500

const TOAST_CLASSES: Record<ToastInfo['type'], string> = {
  success: 'border-green-200 bg-green-50 text-green-800',
  conflict: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-800'
}

const TOAST_ICONS: Record<ToastInfo['type'], typeof CheckCircle> = {
  success: CheckCircle,
  conflict: AlertCircle,
  error: AlertTriangle
}

export function PublishButton({ gitStatus, projectPath }: { gitStatus: GitWorkflowStatus; projectPath: string }): React.JSX.Element {
  const { t } = useTranslation()
  const [showAuthDialog, setShowAuthDialog] = useState(false)
  const [showPrePublish, setShowPrePublish] = useState(false)
  const [toast, setToast] = useState<ToastInfo | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const publishTriggeredRef = useRef(false)
  const prevStateRef = useRef(gitStatus.state)

  const busy =
    gitStatus.state === 'publishing' ||
    gitStatus.state === 'pushing' ||
    gitStatus.state === 'committing'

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

    if (!publishTriggeredRef.current) return

    if (prev === 'publishing' && gitStatus.state === 'idle') {
      publishTriggeredRef.current = false
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      showToast({ type: 'success', message: t('git.publishSuccess', { time }) })
    } else if (prev === 'publishing' && gitStatus.state === 'error') {
      publishTriggeredRef.current = false
      showToast({ type: 'error', message: gitStatus.error ?? t('git.publishError') })
    }
  }, [gitStatus.state, gitStatus.error, t, showToast])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const doPublish = useCallback(async () => {
    publishTriggeredRef.current = true
    const result = await window.api.gitPublish()
    if (result.status === 'conflict') {
      publishTriggeredRef.current = false
      showToast({ type: 'conflict', message: t('git.publishConflict') })
    }
  }, [showToast, t])

  const handleClick = useCallback(async () => {
    const isAuthed = await window.api.githubAuthCheck()
    if (!isAuthed) {
      setShowAuthDialog(true)
      return
    }
    setShowPrePublish(true)
  }, [])

  const handlePrePublishConfirm = useCallback(() => {
    setShowPrePublish(false)
    doPublish()
  }, [doPublish])

  const handlePrePublishCancel = useCallback(() => {
    setShowPrePublish(false)
  }, [])

  const handleAuthClose = useCallback(() => {
    setShowAuthDialog(false)
  }, [])

  const handleAuthSuccess = useCallback(() => {
    setShowAuthDialog(false)
    setShowPrePublish(true)
  }, [])

  const toastClass = toast ? TOAST_CLASSES[toast.type] : ''
  const ToastIcon = toast ? TOAST_ICONS[toast.type] : null

  return (
    <>
      <Button
        data-testid="publish-button"
        variant="default"
        size="sm"
        disabled={busy}
        onClick={handleClick}
      >
        {busy ? (
          <Loader2 className="mr-1 h-4 w-4 animate-spin" />
        ) : (
          <Rocket className="mr-1 h-4 w-4" />
        )}
        {t('git.publish')}
      </Button>

      {showPrePublish && (
        <PrePublishModal
          projectPath={projectPath}
          onConfirm={handlePrePublishConfirm}
          onCancel={handlePrePublishCancel}
        />
      )}

      {showAuthDialog && (
        <PublishAuthDialog onClose={handleAuthClose} onSuccess={handleAuthSuccess} />
      )}

      {toast && ToastIcon && (
        <div
          data-testid="publish-toast"
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border px-4 py-3 shadow-lg ${toastClass}`}
        >
          <ToastIcon className="h-4 w-4" />
          <span className="text-sm">{toast.message}</span>
        </div>
      )}
    </>
  )
}

function PublishAuthDialog({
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
