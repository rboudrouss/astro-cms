import type { GitOps } from './git-ops'
import type { GitConfig, GitWorkflowStatus, DivergenceInfo, PublishResult, PrePublishReport, FileChange, PublishValidationIssue } from '../shared/git-types'
import { DEFAULT_GIT_STATUS } from '../shared/git-types'

const AUTO_SAVE_MESSAGE = 'astro-cms: auto-save'

export class GitWorkflow {
  private _status: GitWorkflowStatus = { ...DEFAULT_GIT_STATUS }

  private debounceTimer: ReturnType<typeof setTimeout> | null = null
  private readonly config: GitConfig
  private readonly ops: GitOps
  private readonly onStatusChanged: (status: GitWorkflowStatus) => void
  private readonly debounceMs: number
  private readonly tokenProvider: (() => Promise<string | null>) | null

  constructor(
    config: GitConfig,
    ops: GitOps,
    onStatusChanged: (status: GitWorkflowStatus) => void,
    debounceMs = 500,
    tokenProvider: (() => Promise<string | null>) | null = null
  ) {
    this.config = config
    this.ops = ops
    this.onStatusChanged = onStatusChanged
    this.debounceMs = debounceMs
    this.tokenProvider = tokenProvider
  }

  get status(): GitWorkflowStatus {
    return this._status
  }

  async init(): Promise<void> {
    try {
      const branches = await this.ops.branchLocal()
      const current = await this.ops.currentBranch()

      if (current !== this.config.workingBranch) {
        if (branches.includes(this.config.workingBranch)) {
          await this.ops.checkout(this.config.workingBranch)
        } else {
          await this.ops.checkoutNewBranch(this.config.workingBranch)
        }
      }

      const branch = await this.ops.currentBranch()
      const divergence = await this.checkDivergence()
      const lastLog = await this.ops.log(1)
      const lastEntry = lastLog[0] ?? null

      this.setStatus({
        state: 'idle',
        currentBranch: branch,
        lastCommitHash: lastEntry?.hash ?? null,
        lastCommitTime: lastEntry?.date ?? null,
        divergence,
        error: null
      })
    } catch (err) {
      this.setStatus({
        ...this._status,
        state: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }

  async autoSave(): Promise<void> {
    if (this._status.state !== 'idle') {
      throw new Error('already in progress')
    }

    const st = await this.ops.status()
    if (st.isClean) return

    this.setStatus({ ...this._status, state: 'committing' })
    try {
      await this.ops.add('.')
      const hash = await this.ops.commit(AUTO_SAVE_MESSAGE)
      this.setStatus({
        ...this._status,
        state: 'idle',
        lastCommitHash: hash,
        lastCommitTime: new Date().toISOString(),
        error: null
      })
    } catch (err) {
      this.setStatus({
        ...this._status,
        state: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }

  async save(): Promise<void> {
    if (this._status.state !== 'idle') {
      throw new Error('already in progress')
    }

    const st = await this.ops.status()
    if (!st.isClean) {
      await this.ops.add('.')
      await this.ops.commit(AUTO_SAVE_MESSAGE)
    }

    this.setStatus({ ...this._status, state: 'pushing' })
    try {
      const remote = await this.resolveAuthedRemote()
      await this.ops.push(remote, this.config.workingBranch)
      this.setStatus({
        ...this._status,
        state: 'idle',
        error: null
      })
    } catch (err) {
      this.setStatus({
        ...this._status,
        state: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }

  async publish(): Promise<PublishResult> {
    if (this._status.state !== 'idle') {
      throw new Error('already in progress')
    }

    const st = await this.ops.status()
    if (!st.isClean) {
      await this.ops.add('.')
      await this.ops.commit(AUTO_SAVE_MESSAGE)
    }

    this.setStatus({ ...this._status, state: 'publishing' })

    const branches = await this.ops.branchLocal()
    const prodBranchExists = branches.includes(this.config.productionBranch)

    try {
      if (prodBranchExists) {
        await this.ops.checkout(this.config.productionBranch)
      } else {
        await this.ops.checkoutNewBranch(this.config.productionBranch)
      }

      if (prodBranchExists) {
        try {
          const remote = await this.resolveAuthedRemote()
          await this.ops.pullRebase(remote, this.config.productionBranch)
        } catch {
          await this.ops.checkout(this.config.workingBranch)
          this.setStatus({ ...this._status, state: 'idle', error: null })
          return { status: 'conflict' }
        }
      }

      try {
        await this.ops.merge(this.config.workingBranch)
      } catch {
        await this.ops.checkout(this.config.workingBranch)
        this.setStatus({ ...this._status, state: 'idle', error: null })
        return { status: 'conflict' }
      }

      const remote = await this.resolveAuthedRemote()
      await this.ops.push(remote, this.config.productionBranch)
      await this.ops.checkout(this.config.workingBranch)
      this.setStatus({ ...this._status, state: 'idle', error: null })
      return { status: 'ok' }
    } catch (err) {
      try {
        await this.ops.checkout(this.config.workingBranch)
      } catch {
        // Best effort to return to working branch
      }
      this.setStatus({
        ...this._status,
        state: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
      return { status: 'ok' }
    }
  }

  async prePublish(
    projectPath: string,
    validate: (projectPath: string, files: FileChange[]) => Promise<PublishValidationIssue[]>
  ): Promise<PrePublishReport> {
    const st = await this.ops.status()
    if (!st.isClean) {
      await this.ops.add('.')
      await this.ops.commit(AUTO_SAVE_MESSAGE)
    }

    const branches = await this.ops.branchLocal()
    if (!branches.includes(this.config.productionBranch)) {
      return { changedFiles: [], issues: [], canPublish: true }
    }

    const GIT_STATUS_MAP: Record<string, FileChange['status']> = {
      A: 'added',
      M: 'modified',
      D: 'deleted'
    }

    const rawDiff = await this.ops.diffNameStatus(
      this.config.productionBranch,
      this.config.workingBranch
    )

    const changedFiles: FileChange[] = rawDiff.map((d) => ({
      path: d.path,
      status: GIT_STATUS_MAP[d.status] ?? 'modified'
    }))

    const issues = await validate(projectPath, changedFiles)
    const hasErrors = issues.some((i) => i.severity === 'error')

    return { changedFiles, issues, canPublish: !hasErrors }
  }

  onFileChanged(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      this.autoSave().catch(() => {})
    }, this.debounceMs)
  }

  dispose(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
  }

  private async resolveAuthedRemote(): Promise<string> {
    if (!this.tokenProvider) return this.config.remote
    const token = await this.tokenProvider()
    if (!token) return this.config.remote
    const url = await this.ops.getRemoteUrl(this.config.remote)
    if (!url.startsWith('https://')) return this.config.remote
    return url.replace('https://', `https://x-access-token:${token}@`)
  }

  private async checkDivergence(): Promise<DivergenceInfo> {
    try {
      const remote = await this.resolveAuthedRemote()
      await this.ops.fetch(remote)
    } catch {
      return { diverged: false, ahead: 0, behind: 0 }
    }

    try {
      const remoteRef = `${this.config.remote}/${this.config.workingBranch}`
      const localHash = await this.ops.revParse('HEAD')
      const remoteHash = await this.ops.revParse(remoteRef)

      if (localHash === remoteHash) {
        return { diverged: false, ahead: 0, behind: 0 }
      }

      const aheadLog = await this.ops.log(100, `${remoteRef}..HEAD`)
      const behindLog = await this.ops.log(100, `HEAD..${remoteRef}`)

      const ahead = aheadLog.length
      const behind = behindLog.length

      return { diverged: behind > 0, ahead, behind }
    } catch {
      return { diverged: false, ahead: 0, behind: 0 }
    }
  }

  private setStatus(status: GitWorkflowStatus): void {
    this._status = status
    this.onStatusChanged(status)
  }
}
