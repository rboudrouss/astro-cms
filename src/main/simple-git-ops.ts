import simpleGit from 'simple-git'
import type { GitOps } from './git-ops'

export function createSimpleGitOps(projectPath: string): GitOps {
  const git = simpleGit(projectPath)

  return {
    async init() {
      await git.init()
    },

    async branchLocal() {
      const summary = await git.branchLocal()
      return summary.all
    },

    async currentBranch() {
      const summary = await git.branchLocal()
      return summary.current
    },

    async checkout(branch) {
      await git.checkout(branch)
    },

    async checkoutNewBranch(branch) {
      await git.checkoutLocalBranch(branch)
    },

    async add(files) {
      await git.add(files)
    },

    async commit(message) {
      const result = await git.commit(message, undefined, {
        '--author': 'astro-cms <astro-cms@local>'
      })
      return result.commit
    },

    async status() {
      const st = await git.status()
      return {
        isClean: st.isClean(),
        files: st.files.map((f) => f.path)
      }
    },

    async push(remote, branch) {
      await git.push(remote, branch)
    },

    async fetch(remote) {
      await git.fetch(remote)
    },

    async revParse(ref) {
      return git.revparse([ref])
    },

    async log(maxCount, ref?) {
      const opts: Record<string, unknown> = { maxCount }
      if (ref) {
        opts[ref] = null
      }
      const result = await git.log(opts)
      return result.all.map((e) => ({
        hash: e.hash,
        date: e.date,
        message: e.message
      }))
    },

    async getRemoteUrl(remote) {
      const result = await git.remote(['get-url', remote])
      return (result ?? '').trim()
    },

    async pullRebase(remote, branch) {
      await git.pull(remote, branch, { '--rebase': null })
    },

    async merge(branch) {
      await git.merge([branch])
    },

    async diffNameStatus(from, to) {
      const raw = await git.diff(['--name-status', `${from}..${to}`])
      if (!raw.trim()) return []
      return raw
        .trim()
        .split('\n')
        .map((line) => {
          const [status, ...rest] = line.split('\t')
          return { status: status.charAt(0), path: rest.join('\t') }
        })
    }
  }
}
