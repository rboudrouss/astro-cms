export type GitConfig = {
  workingBranch: string
  productionBranch: string
  remote: string
}

export const DEFAULT_GIT_CONFIG: GitConfig = {
  workingBranch: 'astro-cms-work',
  productionBranch: 'main',
  remote: 'origin'
}

export type GitWorkflowState = 'idle' | 'committing' | 'pushing' | 'publishing' | 'error'

export type PublishResult = {
  status: 'ok' | 'conflict'
}

export type FileChangeStatus = 'added' | 'modified' | 'deleted'

export type FileChange = {
  path: string
  status: FileChangeStatus
}

export type PublishValidationIssue = {
  severity: 'error' | 'warning'
  code: 'broken-link' | 'missing-image' | 'invalid-mdx'
  message: string
  filePath: string
  line?: number
}

export type PrePublishReport = {
  changedFiles: FileChange[]
  issues: PublishValidationIssue[]
  canPublish: boolean
}

export type DivergenceInfo = {
  diverged: boolean
  ahead: number
  behind: number
}

export type GitWorkflowStatus = {
  state: GitWorkflowState
  currentBranch: string | null
  lastCommitHash: string | null
  lastCommitTime: string | null
  divergence: DivergenceInfo | null
  error: string | null
}

export const DEFAULT_GIT_STATUS: GitWorkflowStatus = {
  state: 'idle',
  currentBranch: null,
  lastCommitHash: null,
  lastCommitTime: null,
  divergence: null,
  error: null
}
