import simpleGit from 'simple-git'
import { join } from 'path'

export { isValidGitHttpsUrl } from '../shared/git-url'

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
