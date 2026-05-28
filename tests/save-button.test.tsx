import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import i18n from '../src/renderer/src/i18n'
import { SaveButton } from '../src/renderer/src/components/SaveButton'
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

const errorStatus: GitWorkflowStatus = {
  ...DEFAULT_GIT_STATUS,
  state: 'error',
  currentBranch: 'astro-cms-work',
  error: 'push rejected (non-fast-forward)'
}

describe('SaveButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(window.api.githubAuthCheck as ReturnType<typeof vi.fn>).mockResolvedValue(true)
    ;(window.api.gitSave as ReturnType<typeof vi.fn>).mockResolvedValue(undefined)
  })

  it('renders save button', () => {
    renderWithI18n(<SaveButton gitStatus={idleStatus} />)
    expect(screen.getByTestId('save-button')).toBeInTheDocument()
  })

  it('is enabled when state is idle', () => {
    renderWithI18n(<SaveButton gitStatus={idleStatus} />)
    expect(screen.getByTestId('save-button')).not.toBeDisabled()
  })

  it('is disabled when state is pushing', () => {
    renderWithI18n(<SaveButton gitStatus={pushingStatus} />)
    expect(screen.getByTestId('save-button')).toBeDisabled()
  })

  it('is disabled when state is committing', () => {
    renderWithI18n(<SaveButton gitStatus={committingStatus} />)
    expect(screen.getByTestId('save-button')).toBeDisabled()
  })

  it('calls gitSave when clicked and authenticated', async () => {
    const user = userEvent.setup()
    renderWithI18n(<SaveButton gitStatus={idleStatus} />)

    await user.click(screen.getByTestId('save-button'))

    await waitFor(() => {
      expect(window.api.githubAuthCheck).toHaveBeenCalled()
      expect(window.api.gitSave).toHaveBeenCalled()
    })
  })

  it('opens auth dialog when not authenticated', async () => {
    ;(window.api.githubAuthCheck as ReturnType<typeof vi.fn>).mockResolvedValue(false)
    const user = userEvent.setup()
    renderWithI18n(<SaveButton gitStatus={idleStatus} />)

    await user.click(screen.getByTestId('save-button'))

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-dialog')).toBeInTheDocument()
    })
    expect(window.api.gitSave).not.toHaveBeenCalled()
  })

  it('shows toast on successful save', async () => {
    let gitStatusCallback: (status: GitWorkflowStatus) => void = () => {}
    ;(window.api.onGitStatusChanged as ReturnType<typeof vi.fn>).mockImplementation(
      (cb: (status: GitWorkflowStatus) => void) => {
        gitStatusCallback = cb
        return vi.fn()
      }
    )

    const user = userEvent.setup()
    const { rerender } = renderWithI18n(<SaveButton gitStatus={idleStatus} />)

    await user.click(screen.getByTestId('save-button'))

    await waitFor(() => {
      expect(window.api.gitSave).toHaveBeenCalled()
    })

    // Simulate the status transitioning through pushing → idle
    rerender(
      <I18nextProvider i18n={i18n}>
        <SaveButton gitStatus={pushingStatus} />
      </I18nextProvider>
    )
    rerender(
      <I18nextProvider i18n={i18n}>
        <SaveButton gitStatus={idleStatus} />
      </I18nextProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('save-toast')).toBeInTheDocument()
    })
  })

  it('shows error toast when save fails', async () => {
    const user = userEvent.setup()
    const { rerender } = renderWithI18n(<SaveButton gitStatus={idleStatus} />)

    await user.click(screen.getByTestId('save-button'))

    await waitFor(() => {
      expect(window.api.gitSave).toHaveBeenCalled()
    })

    rerender(
      <I18nextProvider i18n={i18n}>
        <SaveButton gitStatus={pushingStatus} />
      </I18nextProvider>
    )
    rerender(
      <I18nextProvider i18n={i18n}>
        <SaveButton gitStatus={errorStatus} />
      </I18nextProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('save-toast')).toBeInTheDocument()
    })
    expect(screen.getByTestId('save-toast')).toHaveClass('border-red-200')
  })

  it('auto-dismisses toast after timeout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { rerender } = renderWithI18n(<SaveButton gitStatus={idleStatus} />)

    await user.click(screen.getByTestId('save-button'))

    rerender(
      <I18nextProvider i18n={i18n}>
        <SaveButton gitStatus={pushingStatus} />
      </I18nextProvider>
    )
    rerender(
      <I18nextProvider i18n={i18n}>
        <SaveButton gitStatus={idleStatus} />
      </I18nextProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('save-toast')).toBeInTheDocument()
    })

    act(() => {
      vi.advanceTimersByTime(4000)
    })

    await waitFor(() => {
      expect(screen.queryByTestId('save-toast')).not.toBeInTheDocument()
    })

    vi.useRealTimers()
  })

  it('saves after auth dialog success', async () => {
    ;(window.api.githubAuthCheck as ReturnType<typeof vi.fn>).mockResolvedValue(false)

    let authStatusCallback: ((status: unknown) => void) | null = null
    ;(window.api.onGithubAuthStatusChanged as ReturnType<typeof vi.fn>).mockImplementation(
      (cb: (status: unknown) => void) => {
        authStatusCallback = cb
        return vi.fn()
      }
    )

    const user = userEvent.setup()
    renderWithI18n(<SaveButton gitStatus={idleStatus} />)

    await user.click(screen.getByTestId('save-button'))

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-dialog')).toBeInTheDocument()
    })

    // Simulate auth success
    act(() => {
      if (authStatusCallback) {
        authStatusCallback({ state: 'success', userCode: null, verificationUri: null, error: null })
      }
    })

    await waitFor(() => {
      expect(screen.queryByTestId('github-auth-dialog')).not.toBeInTheDocument()
      expect(window.api.gitSave).toHaveBeenCalled()
    })
  })
})
