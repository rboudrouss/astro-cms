import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import i18n from '../src/renderer/src/i18n'
import { GitHubAuthDialog } from '../src/renderer/src/components/GitHubAuthDialog'
import { DEFAULT_GITHUB_AUTH_STATUS, type GitHubAuthStatus } from '../src/shared/github-auth-types'

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)
}

describe('GitHubAuthDialog', () => {
  const onClose = vi.fn()

  beforeEach(() => {
    onClose.mockClear()
    vi.mocked(window.api.githubAuthStatus).mockResolvedValue({ ...DEFAULT_GITHUB_AUTH_STATUS })
    vi.mocked(window.api.onGithubAuthStatusChanged).mockReturnValue(vi.fn())
  })

  it('renders idle state with connect button', async () => {
    renderWithI18n(<GitHubAuthDialog onClose={onClose} />)

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-dialog')).toBeInTheDocument()
    })
    expect(screen.getByTestId('github-auth-start')).toBeInTheDocument()
  })

  it('calls githubAuthStart when connect clicked', async () => {
    const user = userEvent.setup()
    renderWithI18n(<GitHubAuthDialog onClose={onClose} />)

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-start')).toBeInTheDocument()
    })

    await user.click(screen.getByTestId('github-auth-start'))
    expect(window.api.githubAuthStart).toHaveBeenCalled()
  })

  it('displays user code when polling', async () => {
    const pollingStatus: GitHubAuthStatus = {
      state: 'polling',
      userCode: 'ABCD-1234',
      verificationUri: 'https://github.com/login/device',
      error: null
    }
    vi.mocked(window.api.githubAuthStatus).mockResolvedValue(pollingStatus)

    renderWithI18n(<GitHubAuthDialog onClose={onClose} />)

    await waitFor(() => {
      expect(screen.getByTestId('github-auth-code')).toHaveTextContent('ABCD-1234')
    })
    expect(screen.getByTestId('github-auth-link')).toHaveAttribute(
      'href',
      'https://github.com/login/device'
    )
  })

  it('shows success state', async () => {
    const successStatus: GitHubAuthStatus = {
      state: 'success',
      userCode: null,
      verificationUri: null,
      error: null
    }
    vi.mocked(window.api.githubAuthStatus).mockResolvedValue(successStatus)

    renderWithI18n(<GitHubAuthDialog onClose={onClose} />)

    await waitFor(() => {
      expect(screen.getByText(/githubAuth\.success/)).toBeInTheDocument()
    })
  })

  it('shows error state with retry button', async () => {
    const errorStatus: GitHubAuthStatus = {
      state: 'error',
      userCode: null,
      verificationUri: null,
      error: 'Access denied by user'
    }
    vi.mocked(window.api.githubAuthStatus).mockResolvedValue(errorStatus)

    renderWithI18n(<GitHubAuthDialog onClose={onClose} />)

    await waitFor(() => {
      expect(screen.getByText('Access denied by user')).toBeInTheDocument()
    })
  })

  it('subscribes to status changes on mount', async () => {
    renderWithI18n(<GitHubAuthDialog onClose={onClose} />)

    await waitFor(() => {
      expect(window.api.onGithubAuthStatusChanged).toHaveBeenCalled()
    })
  })
})
