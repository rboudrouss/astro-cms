import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, beforeEach } from 'vitest'
import { I18nextProvider } from 'react-i18next'
import { CloneDialog } from '@/components/CloneDialog'
import { initI18n } from '@/i18n'

function renderDialog(props: {
  onClose?: () => void
  onCloned?: (path: string) => void
  onAuthRequired?: () => void
} = {}) {
  const i18n = initI18n('en')
  return render(
    <I18nextProvider i18n={i18n}>
      <CloneDialog
        onClose={props.onClose ?? vi.fn()}
        onCloned={props.onCloned ?? vi.fn()}
        onAuthRequired={props.onAuthRequired ?? vi.fn()}
      />
    </I18nextProvider>
  )
}

describe('CloneDialog', () => {
  beforeEach(() => {
    vi.mocked(window.api.cloneProject).mockReset()
    vi.mocked(window.api.selectDirectory).mockReset()
  })

  it('renders URL input and folder picker', () => {
    renderDialog()
    expect(screen.getByText('Clone from git')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('https://github.com/user/repo.git')).toBeInTheDocument()
    expect(screen.getByText('Browse…')).toBeInTheDocument()
  })

  it('disables clone button when URL or folder is empty', () => {
    renderDialog()
    const cloneBtn = screen.getByRole('button', { name: 'Clone' })
    expect(cloneBtn).toBeDisabled()
  })

  it('shows validation error for invalid URL', async () => {
    const user = userEvent.setup()
    renderDialog()
    const input = screen.getByPlaceholderText('https://github.com/user/repo.git')
    await user.type(input, 'not-a-url')
    await user.tab()
    expect(screen.getByText('Enter a valid HTTPS git URL')).toBeInTheDocument()
  })

  it('allows folder selection via directory picker', async () => {
    const user = userEvent.setup()
    vi.mocked(window.api.selectDirectory).mockResolvedValue('/tmp/my-folder')
    renderDialog()

    await user.click(screen.getByText('Browse…'))
    expect(window.api.selectDirectory).toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.getByText('/tmp/my-folder')).toBeInTheDocument()
    })
  })

  it('calls cloneProject on submit and reports success', async () => {
    const user = userEvent.setup()
    const onCloned = vi.fn()
    vi.mocked(window.api.selectDirectory).mockResolvedValue('/tmp/dest')
    vi.mocked(window.api.cloneProject).mockResolvedValue({
      status: 'success',
      project: { name: 'my-repo', path: '/tmp/dest/my-repo', themeName: 'default' }
    })

    renderDialog({ onCloned })

    const input = screen.getByPlaceholderText('https://github.com/user/repo.git')
    await user.type(input, 'https://github.com/user/my-repo.git')
    await user.click(screen.getByText('Browse…'))

    await waitFor(() => {
      expect(screen.getByText('/tmp/dest')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'Clone' }))

    await waitFor(() => {
      expect(window.api.cloneProject).toHaveBeenCalledWith(
        'https://github.com/user/my-repo.git',
        '/tmp/dest'
      )
    })

    await waitFor(() => {
      expect(screen.getByText('Project cloned successfully!')).toBeInTheDocument()
    })
  })

  it('shows auth required state and calls onAuthRequired', async () => {
    const user = userEvent.setup()
    const onAuthRequired = vi.fn()
    vi.mocked(window.api.selectDirectory).mockResolvedValue('/tmp/dest')
    vi.mocked(window.api.cloneProject).mockResolvedValue({ status: 'auth_required' })

    renderDialog({ onAuthRequired })

    const input = screen.getByPlaceholderText('https://github.com/user/repo.git')
    await user.type(input, 'https://github.com/user/repo.git')
    await user.click(screen.getByText('Browse…'))
    await waitFor(() => expect(screen.getByText('/tmp/dest')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Clone' }))

    await waitFor(() => {
      expect(screen.getByText('This repository requires authentication.')).toBeInTheDocument()
    })

    await user.click(screen.getByText('Connect to GitHub'))
    expect(onAuthRequired).toHaveBeenCalled()
  })

  it('shows error message on clone failure', async () => {
    const user = userEvent.setup()
    vi.mocked(window.api.selectDirectory).mockResolvedValue('/tmp/dest')
    vi.mocked(window.api.cloneProject).mockResolvedValue({
      status: 'error',
      message: 'Repository not found'
    })

    renderDialog()

    const input = screen.getByPlaceholderText('https://github.com/user/repo.git')
    await user.type(input, 'https://github.com/user/repo.git')
    await user.click(screen.getByText('Browse…'))
    await waitFor(() => expect(screen.getByText('/tmp/dest')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Clone' }))

    await waitFor(() => {
      expect(screen.getByText('Repository not found')).toBeInTheDocument()
    })
  })

  it('shows invalid project state with initialize option', async () => {
    const user = userEvent.setup()
    vi.mocked(window.api.selectDirectory).mockResolvedValue('/tmp/dest')
    vi.mocked(window.api.cloneProject).mockResolvedValue({
      status: 'invalid_project',
      projectPath: '/tmp/dest/repo'
    })

    renderDialog()

    const input = screen.getByPlaceholderText('https://github.com/user/repo.git')
    await user.type(input, 'https://github.com/user/repo.git')
    await user.click(screen.getByText('Browse…'))
    await waitFor(() => expect(screen.getByText('/tmp/dest')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Clone' }))

    await waitFor(() => {
      expect(
        screen.getByText('The cloned repository is not a valid astro-cms project.')
      ).toBeInTheDocument()
      expect(screen.getByText('Initialize for astro-cms')).toBeInTheDocument()
    })
  })

  it('calls onClose when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderDialog({ onClose })

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
  })
})
