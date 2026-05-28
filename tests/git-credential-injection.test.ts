import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GitWorkflow } from '../src/main/git-workflow'
import type { GitOps } from '../src/main/git-ops'
import { DEFAULT_GIT_CONFIG } from '../src/shared/git-types'

function createMockGitOps(overrides: Partial<GitOps> = {}): GitOps {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
    currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
    checkout: vi.fn().mockResolvedValue(undefined),
    checkoutNewBranch: vi.fn().mockResolvedValue(undefined),
    add: vi.fn().mockResolvedValue(undefined),
    commit: vi.fn().mockResolvedValue('abc1234'),
    status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
    push: vi.fn().mockResolvedValue(undefined),
    fetch: vi.fn().mockResolvedValue(undefined),
    revParse: vi.fn().mockResolvedValue('abc1234'),
    log: vi.fn().mockResolvedValue([
      { hash: 'abc1234', date: '2026-05-17', message: 'test commit' }
    ]),
    getRemoteUrl: vi.fn().mockResolvedValue('https://github.com/user/repo.git'),
    ...overrides
  }
}

describe('Git credential injection', () => {
  let onStatusChanged: ReturnType<typeof vi.fn>

  beforeEach(() => {
    onStatusChanged = vi.fn()
  })

  it('passes token provider to push via authed remote URL', async () => {
    const pushFn = vi.fn().mockResolvedValue(undefined)
    const ops = createMockGitOps({
      push: pushFn,
      getRemoteUrl: vi.fn().mockResolvedValue('https://github.com/user/repo.git')
    })
    const tokenProvider = vi.fn().mockResolvedValue('gho_testtoken123')

    const wf = new GitWorkflow(DEFAULT_GIT_CONFIG, ops, onStatusChanged, 500, tokenProvider)
    await wf.init()
    await wf.save()

    expect(pushFn).toHaveBeenCalledWith(
      'https://x-access-token:gho_testtoken123@github.com/user/repo.git',
      'astro-cms-work'
    )
  })

  it('falls back to remote name when no token available', async () => {
    const pushFn = vi.fn().mockResolvedValue(undefined)
    const ops = createMockGitOps({ push: pushFn })
    const tokenProvider = vi.fn().mockResolvedValue(null)

    const wf = new GitWorkflow(DEFAULT_GIT_CONFIG, ops, onStatusChanged, 500, tokenProvider)
    await wf.init()
    await wf.save()

    expect(pushFn).toHaveBeenCalledWith('origin', 'astro-cms-work')
  })

  it('falls back to remote name when no token provider', async () => {
    const pushFn = vi.fn().mockResolvedValue(undefined)
    const ops = createMockGitOps({ push: pushFn })

    const wf = new GitWorkflow(DEFAULT_GIT_CONFIG, ops, onStatusChanged)
    await wf.init()
    await wf.save()

    expect(pushFn).toHaveBeenCalledWith('origin', 'astro-cms-work')
  })

  it('uses token for fetch during divergence check', async () => {
    const fetchFn = vi.fn().mockResolvedValue(undefined)
    const ops = createMockGitOps({
      fetch: fetchFn,
      getRemoteUrl: vi.fn().mockResolvedValue('https://github.com/user/repo.git')
    })
    const tokenProvider = vi.fn().mockResolvedValue('gho_fetchtoken')

    const wf = new GitWorkflow(DEFAULT_GIT_CONFIG, ops, onStatusChanged, 500, tokenProvider)
    await wf.init()

    expect(fetchFn).toHaveBeenCalledWith(
      'https://x-access-token:gho_fetchtoken@github.com/user/repo.git'
    )
  })

  it('handles non-HTTPS remote URLs without injecting token', async () => {
    const pushFn = vi.fn().mockResolvedValue(undefined)
    const ops = createMockGitOps({
      push: pushFn,
      getRemoteUrl: vi.fn().mockResolvedValue('git@github.com:user/repo.git')
    })
    const tokenProvider = vi.fn().mockResolvedValue('gho_token')

    const wf = new GitWorkflow(DEFAULT_GIT_CONFIG, ops, onStatusChanged, 500, tokenProvider)
    await wf.init()
    await wf.save()

    expect(pushFn).toHaveBeenCalledWith('origin', 'astro-cms-work')
  })
})
