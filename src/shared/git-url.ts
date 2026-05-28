export const HTTPS_GIT_URL_RE = /^https:\/\/[^\s/]+\/[^\s/]+\/[^\s/]+(\/[^\s/]+)*(\.git)?\/?$/

export function isValidGitHttpsUrl(url: string): boolean {
  return HTTPS_GIT_URL_RE.test(url)
}
