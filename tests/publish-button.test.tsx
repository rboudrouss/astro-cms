import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import i18n from '../src/renderer/src/i18n'
import { PublishButton } from '../src/renderer/src/components/PublishButton'
import type { GitWorkflowStatus } from '../src/shared/git-types'
import { DEFAULT_GIT_STATUS } from '../src/shared/git-types'

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)
}

const idleStatus: GitWorkflowStatus = {
  ...DEFAULT_GIT_STATUS,
  state: 'idle',
  currentBranch: 'astro-cms-work'
}

const publishingStatus: GitWorkflowStatus = {
  ...DEFAULT_GIT_STATUS,
  state: 'publishing',
  currentBranch: 'astro-cms-work'
}

const pushingStatus: GitWorkflowStatus = {
  ...DEFAULT_GIT_STATUS,
  state: 'pushing',
  currentBranch: 'astro-cms-work'
}

const committingStatus: GitWorkflowStatus = {
  ...DEFAULT_GIT_STATUS,
  state: 'committing',
  currentBranch: 'astro-cms-work'
}

const PROJECT_PATH = '/tmp/test-project'

describe('PublishButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(window.api.githubAuthCheck as ReturnType<typeof vi.fn>).mockResolvedValue(true)
    ;(window.api.gitPublish as ReturnType<typeof vi.fn>).mockResolvedValue({ status: 'ok' })
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue({
      changedFiles: [{ path: 'src/pages/index.mdx', status: 'modified' }],
      issues: [],
      canPublish: true
    })
  })

  it('renders publish button', () => {
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)
    expect(screen.getByTestId('publish-button')).toBeInTheDocument()
  })

  it('is enabled when state is idle', () => {
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)
    expect(screen.getByTestId('publish-button')).not.toBeDisabled()
  })

  it('is disabled when state is publishing', () => {
    renderWithI18n(<PublishButton gitStatus={publishingStatus} projectPath={PROJECT_PATH} />)
    expect(screen.getByTestId('publish-button')).toBeDisabled()
  })

  it('is disabled when state is pushing', () => {
    renderWithI18n(<PublishButton gitStatus={pushingStatus} projectPath={PROJECT_PATH} />)
    expect(screen.getByTestId('publish-button')).toBeDisabled()
  })

  it('is disabled when state is committing', () => {
    renderWithI18n(<PublishButton gitStatus={committingStatus} projectPath={PROJECT_PATH} />)
    expect(screen.getByTestId('publish-button')).toBeDisabled()
  })

  it('opens pre-publish modal when clicked and authenticated', async () => {
    const user = userEvent.setup()
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(window.api.githubAuthCheck).toHaveBeenCalled()
      expect(screen.getByTestId('pre-publish-modal')).toBeInTheDocument()
    })
    expect(window.api.gitPublish).not.toHaveBeenCalled()
  })

  it('publishes after confirming in pre-publish modal', async () => {
    const user = userEvent.setup()
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-confirm'))

    await waitFor(() => {
      expect(window.api.gitPublish).toHaveBeenCalled()
    })
    expect(screen.queryByTestId('pre-publish-modal')).not.toBeInTheDocument()
  })

  it('opens auth dialog when not authenticated', async () => {
    ;(window.api.githubAuthCheck as ReturnType<typeof vi.fn>).mockResolvedValue(false)
    const user = userEvent.setup()
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-dialog')).toBeInTheDocument()
    })
    expect(window.api.gitPublish).not.toHaveBeenCalled()
  })

  it('shows success toast with time after publish completes', async () => {
    const user = userEvent.setup()
    const { rerender } = renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-confirm'))

    await waitFor(() => {
      expect(window.api.gitPublish).toHaveBeenCalled()
    })

    rerender(
      <I18nextProvider i18n={i18n}>
        <PublishButton gitStatus={publishingStatus} projectPath={PROJECT_PATH} />
      </I18nextProvider>
    )
    rerender(
      <I18nextProvider i18n={i18n}>
        <PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />
      </I18nextProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('publish-toast')).toBeInTheDocument()
    })
    expect(screen.getByTestId('publish-toast')).toHaveClass('border-green-200')
  })

  it('shows conflict toast when publish returns conflict', async () => {
    ;(window.api.gitPublish as ReturnType<typeof vi.fn>).mockResolvedValue({ status: 'conflict' })
    const user = userEvent.setup()
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-confirm'))

    await waitFor(() => {
      expect(screen.getByTestId('publish-toast')).toBeInTheDocument()
    })
    expect(screen.getByTestId('publish-toast')).toHaveClass('border-amber-200')
  })

  it('shows error toast when publish fails', async () => {
    const user = userEvent.setup()
    const { rerender } = renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-confirm'))

    await waitFor(() => {
      expect(window.api.gitPublish).toHaveBeenCalled()
    })

    const errorStatus: GitWorkflowStatus = {
      ...DEFAULT_GIT_STATUS,
      state: 'error',
      error: 'push rejected'
    }

    rerender(
      <I18nextProvider i18n={i18n}>
        <PublishButton gitStatus={publishingStatus} projectPath={PROJECT_PATH} />
      </I18nextProvider>
    )
    rerender(
      <I18nextProvider i18n={i18n}>
        <PublishButton gitStatus={errorStatus} projectPath={PROJECT_PATH} />
      </I18nextProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('publish-toast')).toBeInTheDocument()
    })
    expect(screen.getByTestId('publish-toast')).toHaveClass('border-red-200')
  })

  it('auto-dismisses toast after timeout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { rerender } = renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-confirm'))

    rerender(
      <I18nextProvider i18n={i18n}>
        <PublishButton gitStatus={publishingStatus} projectPath={PROJECT_PATH} />
      </I18nextProvider>
    )
    rerender(
      <I18nextProvider i18n={i18n}>
        <PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />
      </I18nextProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('publish-toast')).toBeInTheDocument()
    })

    act(() => {
      vi.advanceTimersByTime(4000)
    })

    await waitFor(() => {
      expect(screen.queryByTestId('publish-toast')).not.toBeInTheDocument()
    })

    vi.useRealTimers()
  })

  it('shows pre-publish modal after auth dialog success', async () => {
    ;(window.api.githubAuthCheck as ReturnType<typeof vi.fn>).mockResolvedValue(false)

    let authStatusCallback: ((status: unknown) => void) | null = null
    ;(window.api.onGithubAuthStatusChanged as ReturnType<typeof vi.fn>).mockImplementation(
      (cb: (status: unknown) => void) => {
        authStatusCallback = cb
        return vi.fn()
      }
    )

    const user = userEvent.setup()
    renderWithI18n(<PublishButton gitStatus={idleStatus} projectPath={PROJECT_PATH} />)

    await user.click(screen.getByTestId('publish-button'))

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-dialog')).toBeInTheDocument()
    })

    act(() => {
      if (authStatusCallback) {
        authStatusCallback({ state: 'success', userCode: null, verificationUri: null, error: null })
      }
    })

    await waitFor(() => {
      expect(screen.queryByTestId('github-auth-dialog')).not.toBeInTheDocument()
      expect(screen.getByTestId('pre-publish-modal')).toBeInTheDocument()
    })
  })
})
