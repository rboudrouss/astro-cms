import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GitWorkflow } from '../src/main/git-workflow'
import type { GitOps } from '../src/main/git-ops'
import type { GitConfig, GitWorkflowStatus } from '../src/shared/git-types'
import { DEFAULT_GIT_CONFIG } from '../src/shared/git-types'

function createMockGitOps(overrides: Partial<GitOps> = {}): GitOps {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    branchLocal: vi.fn().mockResolvedValue(['main']),
    currentBranch: vi.fn().mockResolvedValue('main'),
    checkout: vi.fn().mockResolvedValue(undefined),
    checkoutNewBranch: vi.fn().mockResolvedValue(undefined),
    add: vi.fn().mockResolvedValue(undefined),
    commit: vi.fn().mockResolvedValue('abc1234'),
    status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
    push: vi.fn().mockResolvedValue(undefined),
    fetch: vi.fn().mockResolvedValue(undefined),
    revParse: vi.fn().mockImplementation(async (ref: string) => {
      if (ref === 'HEAD') return 'abc1234'
      if (ref === 'origin/astro-cms-work') return 'abc1234'
      return 'abc1234'
    }),
    log: vi.fn().mockResolvedValue([
      { hash: 'abc1234', date: '2026-05-17', message: 'test commit' }
    ]),
    getRemoteUrl: vi.fn().mockResolvedValue('https://github.com/user/repo.git'),
    pullRebase: vi.fn().mockResolvedValue(undefined),
    merge: vi.fn().mockResolvedValue(undefined),
    diffNameStatus: vi.fn().mockResolvedValue([]),
    ...overrides
  }
}

const TEST_CONFIG: GitConfig = { ...DEFAULT_GIT_CONFIG }

describe('GitWorkflow', () => {
  let ops: GitOps
  let onStatusChanged: ReturnType<typeof vi.fn>

  beforeEach(() => {
    ops = createMockGitOps()
    onStatusChanged = vi.fn()
  })

  describe('initial state', () => {
    it('starts in idle state', () => {
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      expect(wf.status.state).toBe('idle')
    })

    it('has null fields before init', () => {
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      expect(wf.status.currentBranch).toBeNull()
      expect(wf.status.lastCommitHash).toBeNull()
      expect(wf.status.divergence).toBeNull()
    })
  })

  describe('init', () => {
    it('creates working branch if it does not exist', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main']),
        currentBranch: vi.fn()
          .mockResolvedValueOnce('main')
          .mockResolvedValue('astro-cms-work')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(ops.checkoutNewBranch).toHaveBeenCalledWith('astro-cms-work')
      expect(wf.status.currentBranch).toBe('astro-cms-work')
    })

    it('checks out existing working branch without creating it', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn()
          .mockResolvedValueOnce('main')
          .mockResolvedValue('astro-cms-work')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(ops.checkout).toHaveBeenCalledWith('astro-cms-work')
      expect(ops.checkoutNewBranch).not.toHaveBeenCalled()
    })

    it('stays on working branch if already on it', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(ops.checkout).not.toHaveBeenCalled()
      expect(ops.checkoutNewBranch).not.toHaveBeenCalled()
    })

    it('broadcasts status after init', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(onStatusChanged).toHaveBeenCalled()
      const lastStatus: GitWorkflowStatus = onStatusChanged.mock.calls.at(-1)[0]
      expect(lastStatus.state).toBe('idle')
      expect(lastStatus.currentBranch).toBe('astro-cms-work')
    })

    it('sets error state if init fails', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockRejectedValue(new Error('not a git repo'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(wf.status.state).toBe('error')
      expect(wf.status.error).toBe('not a git repo')
    })
  })

  describe('divergence detection', () => {
    it('detects no divergence when local matches remote', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        revParse: vi.fn().mockResolvedValue('same-hash'),
        log: vi.fn().mockResolvedValue([])
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(wf.status.divergence).toEqual({ diverged: false, ahead: 0, behind: 0 })
    })

    it('detects divergence when remote is ahead', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        revParse: vi.fn().mockImplementation(async (ref: string) => {
          if (ref === 'HEAD') return 'local-hash'
          if (ref === 'origin/astro-cms-work') return 'remote-hash'
          return ref
        }),
        log: vi.fn().mockImplementation(async (_max: number, ref?: string) => {
          if (ref === 'origin/astro-cms-work..HEAD') return []
          if (ref === 'HEAD..origin/astro-cms-work') return [
            { hash: '1', date: '', message: '' },
            { hash: '2', date: '', message: '' }
          ]
          return []
        })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(wf.status.divergence).toEqual({ diverged: true, ahead: 0, behind: 2 })
    })

    it('reports no divergence when remote branch does not exist', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        fetch: vi.fn().mockResolvedValue(undefined),
        revParse: vi.fn().mockImplementation(async (ref: string) => {
          if (ref === 'origin/astro-cms-work') throw new Error('unknown revision')
          return 'abc1234'
        })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      expect(wf.status.divergence).toEqual({ diverged: false, ahead: 0, behind: 0 })
    })
  })

  describe('autoSave', () => {
    it('stages all changes and creates a commit', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['src/pages/index.mdx'] }),
        commit: vi.fn().mockResolvedValue('def5678')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()
      onStatusChanged.mockClear()

      await wf.autoSave()

      expect(ops.add).toHaveBeenCalledWith('.')
      expect(ops.commit).toHaveBeenCalledWith(expect.stringContaining('astro-cms'))
      expect(wf.status.lastCommitHash).toBe('def5678')
    })

    it('skips commit when working tree is clean', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()
      onStatusChanged.mockClear()

      await wf.autoSave()

      expect(ops.commit).not.toHaveBeenCalled()
    })

    it('transitions to committing and back to idle', async () => {
      const states: string[] = []
      onStatusChanged = vi.fn((s: GitWorkflowStatus) => states.push(s.state))

      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        commit: vi.fn().mockResolvedValue('hash')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()
      states.length = 0

      await wf.autoSave()

      expect(states).toContain('committing')
      expect(states.at(-1)).toBe('idle')
    })

    it('sets error state if commit fails', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        commit: vi.fn().mockRejectedValue(new Error('commit failed'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      await wf.autoSave()

      expect(wf.status.state).toBe('error')
      expect(wf.status.error).toBe('commit failed')
    })

    it('rejects autoSave when not in idle state', async () => {
      let commitResolve: (v: string) => void
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        commit: vi.fn().mockImplementation(() => new Promise<string>((r) => { commitResolve = r }))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const first = wf.autoSave()
      // Flush microtasks so autoSave reaches the committing state
      await new Promise((r) => setTimeout(r, 10))
      expect(wf.status.state).toBe('committing')
      await expect(wf.autoSave()).rejects.toThrow('already in progress')
      commitResolve!('hash')
      await first
    })
  })

  describe('save (push to remote)', () => {
    it('pushes working branch to remote', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      await wf.save()

      expect(ops.push).toHaveBeenCalledWith('origin', 'astro-cms-work')
    })

    it('auto-commits dirty changes before pushing', async () => {
      const callOrder: string[] = []
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        add: vi.fn().mockImplementation(async () => { callOrder.push('add') }),
        commit: vi.fn().mockImplementation(async () => { callOrder.push('commit'); return 'h' }),
        push: vi.fn().mockImplementation(async () => { callOrder.push('push') })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      await wf.save()

      expect(callOrder).toEqual(['add', 'commit', 'push'])
    })

    it('transitions through pushing state', async () => {
      const states: string[] = []
      onStatusChanged = vi.fn((s: GitWorkflowStatus) => states.push(s.state))

      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()
      states.length = 0

      await wf.save()

      expect(states).toContain('pushing')
      expect(states.at(-1)).toBe('idle')
    })

    it('sets error state if push fails', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        push: vi.fn().mockRejectedValue(new Error('push rejected'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      await wf.save()

      expect(wf.status.state).toBe('error')
      expect(wf.status.error).toBe('push rejected')
    })
  })

  describe('debounced file change', () => {
    it('debounces multiple file changes into a single auto-save', async () => {
      vi.useFakeTimers()
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['a.mdx'] }),
        commit: vi.fn().mockResolvedValue('hash')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged, 500)
      await wf.init()

      wf.onFileChanged()
      wf.onFileChanged()
      wf.onFileChanged()

      expect(ops.commit).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(500)

      expect(ops.commit).toHaveBeenCalledTimes(1)
      vi.useRealTimers()
    })

    it('resets debounce timer on each call', async () => {
      vi.useFakeTimers()
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['a.mdx'] }),
        commit: vi.fn().mockResolvedValue('hash')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged, 500)
      await wf.init()

      wf.onFileChanged()
      await vi.advanceTimersByTimeAsync(300)
      wf.onFileChanged()
      await vi.advanceTimersByTimeAsync(300)

      expect(ops.commit).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(200)

      expect(ops.commit).toHaveBeenCalledTimes(1)
      vi.useRealTimers()
    })
  })

  describe('custom config', () => {
    it('uses custom branch names', async () => {
      const customConfig: GitConfig = {
        workingBranch: 'cms-draft',
        productionBranch: 'production',
        remote: 'upstream'
      }
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['production']),
        currentBranch: vi.fn()
          .mockResolvedValueOnce('production')
          .mockResolvedValue('cms-draft')
      })
      const wf = new GitWorkflow(customConfig, ops, onStatusChanged)
      await wf.init()

      expect(ops.checkoutNewBranch).toHaveBeenCalledWith('cms-draft')
      expect(wf.status.currentBranch).toBe('cms-draft')
    })
  })

  describe('publish (merge working → prod + push)', () => {
    it('commits dirty changes, checks out prod, pulls --rebase, merges working, pushes, returns to working branch', async () => {
      const callOrder: string[] = []
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        add: vi.fn().mockImplementation(async () => { callOrder.push('add') }),
        commit: vi.fn().mockImplementation(async () => { callOrder.push('commit'); return 'h' }),
        checkout: vi.fn().mockImplementation(async (branch: string) => {
          callOrder.push(`checkout:${branch}`)
          currentBranch = branch
        }),
        pullRebase: vi.fn().mockImplementation(async () => { callOrder.push('pullRebase') }),
        merge: vi.fn().mockImplementation(async () => { callOrder.push('merge') }),
        push: vi.fn().mockImplementation(async () => { callOrder.push('push') })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const result = await wf.publish()

      expect(result).toEqual({ status: 'ok' })
      expect(callOrder).toEqual([
        'add', 'commit',
        'checkout:main',
        'pullRebase',
        'merge',
        'push',
        'checkout:astro-cms-work'
      ])
    })

    it('skips commit when working tree is clean', async () => {
      const callOrder: string[] = []
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => {
          callOrder.push(`checkout:${branch}`)
          currentBranch = branch
        }),
        pullRebase: vi.fn().mockImplementation(async () => { callOrder.push('pullRebase') }),
        merge: vi.fn().mockImplementation(async () => { callOrder.push('merge') }),
        push: vi.fn().mockImplementation(async () => { callOrder.push('push') })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      await wf.publish()

      expect(callOrder).toEqual([
        'checkout:main',
        'pullRebase',
        'merge',
        'push',
        'checkout:astro-cms-work'
      ])
      expect(ops.add).not.toHaveBeenCalled()
      expect(ops.commit).not.toHaveBeenCalled()
    })

    it('transitions through publishing state', async () => {
      const states: string[] = []
      onStatusChanged = vi.fn((s: GitWorkflowStatus) => states.push(s.state))
      let currentBranch = 'astro-cms-work'

      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()
      states.length = 0

      await wf.publish()

      expect(states).toContain('publishing')
      expect(states.at(-1)).toBe('idle')
    })

    it('uses authed remote URL for pull and push', async () => {
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch })
      })
      const tokenProvider = vi.fn().mockResolvedValue('ghp_test123')
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged, 500, tokenProvider)
      await wf.init()

      await wf.publish()

      const authedUrl = 'https://x-access-token:ghp_test123@github.com/user/repo.git'
      expect(ops.pullRebase).toHaveBeenCalledWith(authedUrl, 'main')
      expect(ops.push).toHaveBeenCalledWith(authedUrl, 'main')
    })

    it('uses custom production branch from config', async () => {
      const customConfig: GitConfig = {
        workingBranch: 'cms-draft',
        productionBranch: 'production',
        remote: 'upstream'
      }
      let currentBranch = 'cms-draft'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['production', 'cms-draft']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch }),
        getRemoteUrl: vi.fn().mockResolvedValue('git@github.com:user/repo.git')
      })
      const wf = new GitWorkflow(customConfig, ops, onStatusChanged)
      await wf.init()

      await wf.publish()

      expect(ops.checkout).toHaveBeenCalledWith('production')
      expect(ops.merge).toHaveBeenCalledWith('cms-draft')
      expect(ops.push).toHaveBeenCalledWith('upstream', 'production')
      expect(ops.checkout).toHaveBeenCalledWith('cms-draft')
    })

    it('returns conflict result when merge fails', async () => {
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch }),
        merge: vi.fn().mockRejectedValue(new Error('CONFLICTS: merge conflict'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const result = await wf.publish()

      expect(result).toEqual({ status: 'conflict' })
      expect(wf.status.state).toBe('idle')
      expect(ops.checkout).toHaveBeenLastCalledWith('astro-cms-work')
      expect(ops.push).not.toHaveBeenCalled()
    })

    it('returns conflict result when pull --rebase fails', async () => {
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch }),
        pullRebase: vi.fn().mockRejectedValue(new Error('CONFLICT'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const result = await wf.publish()

      expect(result).toEqual({ status: 'conflict' })
      expect(wf.status.state).toBe('idle')
      expect(ops.checkout).toHaveBeenLastCalledWith('astro-cms-work')
    })

    it('sets error state if push fails after merge', async () => {
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch }),
        push: vi.fn().mockRejectedValue(new Error('push rejected'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const result = await wf.publish()

      expect(result).toEqual({ status: 'ok' })
      expect(wf.status.state).toBe('error')
      expect(wf.status.error).toBe('push rejected')
      expect(ops.checkout).toHaveBeenLastCalledWith('astro-cms-work')
    })

    it('rejects publish when not in idle state', async () => {
      let commitResolve: (v: string) => void
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        commit: vi.fn().mockImplementation(() => new Promise<string>((r) => { commitResolve = r }))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const first = wf.autoSave()
      await new Promise((r) => setTimeout(r, 10))
      await expect(wf.publish()).rejects.toThrow('already in progress')
      commitResolve!('hash')
      await first
    })

    it('creates production branch if it does not exist', async () => {
      let currentBranch = 'astro-cms-work'
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockImplementation(async () => currentBranch),
        status: vi.fn().mockResolvedValue({ isClean: true, files: [] }),
        checkoutNewBranch: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch }),
        checkout: vi.fn().mockImplementation(async (branch: string) => { currentBranch = branch }),
        pullRebase: vi.fn().mockRejectedValue(new Error('no upstream'))
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const result = await wf.publish()

      expect(ops.checkoutNewBranch).toHaveBeenCalledWith('main')
      expect(result).toEqual({ status: 'ok' })
    })
  })

  describe('prePublish', () => {
    it('returns changed files between production and working branch', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        diffNameStatus: vi.fn().mockResolvedValue([
          { status: 'M', path: 'src/pages/index.mdx' },
          { status: 'A', path: 'src/pages/new.mdx' }
        ])
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const report = await wf.prePublish('/tmp/project', vi.fn().mockResolvedValue([]))
      expect(report.changedFiles).toEqual([
        { path: 'src/pages/index.mdx', status: 'modified' },
        { path: 'src/pages/new.mdx', status: 'added' }
      ])
    })

    it('returns empty when production branch does not exist', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const report = await wf.prePublish('/tmp/project', vi.fn().mockResolvedValue([]))
      expect(report.changedFiles).toEqual([])
      expect(report.canPublish).toBe(true)
    })

    it('sets canPublish to false when validator returns errors', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        diffNameStatus: vi.fn().mockResolvedValue([
          { status: 'M', path: 'src/pages/index.mdx' }
        ])
      })
      const validator = vi.fn().mockResolvedValue([
        { severity: 'error', code: 'invalid-mdx', message: 'parse error', filePath: 'src/pages/index.mdx' }
      ])
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const report = await wf.prePublish('/tmp/project', validator)
      expect(report.canPublish).toBe(false)
      expect(report.issues).toHaveLength(1)
    })

    it('sets canPublish to true when validator returns only warnings', async () => {
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        diffNameStatus: vi.fn().mockResolvedValue([
          { status: 'M', path: 'src/pages/index.mdx' }
        ])
      })
      const validator = vi.fn().mockResolvedValue([
        { severity: 'warning', code: 'broken-link', message: 'broken', filePath: 'src/pages/index.mdx' }
      ])
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      const report = await wf.prePublish('/tmp/project', validator)
      expect(report.canPublish).toBe(true)
      expect(report.issues).toHaveLength(1)
    })

    it('commits dirty changes before computing diff', async () => {
      const callOrder: string[] = []
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['main', 'astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work'),
        status: vi.fn().mockResolvedValue({ isClean: false, files: ['f.mdx'] }),
        add: vi.fn().mockImplementation(async () => { callOrder.push('add') }),
        commit: vi.fn().mockImplementation(async () => { callOrder.push('commit'); return 'h' }),
        diffNameStatus: vi.fn().mockImplementation(async () => { callOrder.push('diff'); return [] })
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged)
      await wf.init()

      await wf.prePublish('/tmp/project', vi.fn().mockResolvedValue([]))
      expect(callOrder).toEqual(['add', 'commit', 'diff'])
    })
  })

  describe('dispose', () => {
    it('clears pending debounce timer', () => {
      vi.useFakeTimers()
      ops = createMockGitOps({
        branchLocal: vi.fn().mockResolvedValue(['astro-cms-work']),
        currentBranch: vi.fn().mockResolvedValue('astro-cms-work')
      })
      const wf = new GitWorkflow(TEST_CONFIG, ops, onStatusChanged, 500)

      wf.onFileChanged()
      wf.dispose()

      vi.advanceTimersByTime(1000)
      expect(ops.status).not.toHaveBeenCalled()
      vi.useRealTimers()
    })
  })
})
