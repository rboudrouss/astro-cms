import simpleGit from 'simple-git'
import { join } from 'path'

const HTTPS_GIT_URL_RE = /^https:\/\/[^\s/]+\/[^\s/]+\/[^\s/]+(\/[^\s/]+)*(\.git)?\/?$/

export function isValidGitHttpsUrl(url: string): boolean {
  if (!url || url.includes(' ')) return false
  const match = HTTPS_GIT_URL_RE.test(url)
  if (!match) return false
  const pathParts = new URL(url).pathname.replace(/\/$/, '').split('/').filter(Boolean)
  return pathParts.length >= 2
}

export function extractRepoName(url: string): string {
  const cleaned = url.replace(/\/+$/, '')
  const lastSegment = cleaned.split('/').pop() ?? 'project'
  return lastSegment.replace(/\.git$/, '')
}

export async function cloneRepository(
  url: string,
  destDir: string,
  token?: string | null
): Promise<{ path: string }> {
  const cloneUrl =
    token ? url.replace('https://', `https://x-access-token:${token}@`) : url

  const repoName = extractRepoName(url)
  const targetPath = join(destDir, repoName)

  const git = simpleGit()
  await git.clone(cloneUrl, targetPath)

  return { path: targetPath }
}
