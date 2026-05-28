import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import i18n from '../src/renderer/src/i18n'
import { PrePublishModal } from '../src/renderer/src/components/PrePublishModal'
import type { PrePublishReport } from '../src/shared/git-types'

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)
}

const emptyReport: PrePublishReport = {
  changedFiles: [],
  issues: [],
  canPublish: true
}

const reportWithFiles: PrePublishReport = {
  changedFiles: [
    { path: 'src/pages/index.mdx', status: 'modified' },
    { path: 'src/pages/new.mdx', status: 'added' },
    { path: 'src/pages/old.mdx', status: 'deleted' }
  ],
  issues: [],
  canPublish: true
}

const reportWithWarnings: PrePublishReport = {
  changedFiles: [
    { path: 'src/pages/index.mdx', status: 'modified' }
  ],
  issues: [
    { severity: 'warning', code: 'broken-link', message: 'Broken internal link: /missing', filePath: 'src/pages/index.mdx', line: 5 }
  ],
  canPublish: true
}

const reportWithErrors: PrePublishReport = {
  changedFiles: [
    { path: 'src/pages/broken.mdx', status: 'modified' }
  ],
  issues: [
    { severity: 'error', code: 'invalid-mdx', message: 'MDX parse error: unclosed tag', filePath: 'src/pages/broken.mdx' }
  ],
  canPublish: false
}

const reportWithBoth: PrePublishReport = {
  changedFiles: [
    { path: 'src/pages/broken.mdx', status: 'modified' },
    { path: 'src/pages/links.mdx', status: 'modified' }
  ],
  issues: [
    { severity: 'error', code: 'invalid-mdx', message: 'MDX parse error', filePath: 'src/pages/broken.mdx' },
    { severity: 'warning', code: 'broken-link', message: 'Broken link: /foo', filePath: 'src/pages/links.mdx', line: 3 }
  ],
  canPublish: false
}

describe('PrePublishModal', () => {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows loading state initially', () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}))
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    expect(screen.getByTestId('pre-publish-loading')).toBeInTheDocument()
    expect(screen.getByTestId('pre-publish-modal')).toBeInTheDocument()
  })

  it('shows no changes message when report has no files', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(emptyReport)
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-no-changes')).toBeInTheDocument()
    })
  })

  it('displays file list with status indicators', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithFiles)
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-file-list')).toBeInTheDocument()
    })

    expect(screen.getByText('src/pages/index.mdx')).toBeInTheDocument()
    expect(screen.getByText('src/pages/new.mdx')).toBeInTheDocument()
    expect(screen.getByText('src/pages/old.mdx')).toBeInTheDocument()
  })

  it('shows publish button when no issues', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithFiles)
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    expect(screen.getByTestId('pre-publish-confirm')).not.toBeDisabled()
  })

  it('calls onConfirm when publish button is clicked', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithFiles)
    const user = userEvent.setup()
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-confirm')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-confirm'))
    expect(onConfirm).toHaveBeenCalled()
  })

  it('calls onCancel when close button is clicked', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithFiles)
    const user = userEvent.setup()
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-close')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-close'))
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows warnings section with bypassable publish button', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithWarnings)
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-warnings')).toBeInTheDocument()
    })
    expect(screen.getByTestId('pre-publish-bypass')).toBeInTheDocument()
    expect(screen.getByTestId('pre-publish-bypass')).not.toBeDisabled()
  })

  it('allows publish despite warnings via bypass button', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithWarnings)
    const user = userEvent.setup()
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-bypass')).toBeInTheDocument()
    })
    await user.click(screen.getByTestId('pre-publish-bypass'))
    expect(onConfirm).toHaveBeenCalled()
  })

  it('shows errors section and disables publish', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithErrors)
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-errors')).toBeInTheDocument()
    })
    expect(screen.getByTestId('pre-publish-blocked')).toBeDisabled()
  })

  it('shows both errors and warnings when both present', async () => {
    ;(window.api.gitPrePublish as ReturnType<typeof vi.fn>).mockResolvedValue(reportWithBoth)
    renderWithI18n(<PrePublishModal projectPath="/tmp/project" onConfirm={onConfirm} onCancel={onCancel} />)

    await waitFor(() => {
      expect(screen.getByTestId('pre-publish-errors')).toBeInTheDocument()
    })
    expect(screen.getByTestId('pre-publish-warnings')).toBeInTheDocument()
    expect(screen.getByTestId('pre-publish-blocked')).toBeDisabled()
  })
})
