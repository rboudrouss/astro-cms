import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isValidGitHttpsUrl, cloneRepository, extractRepoName } from '../src/main/git-clone'

vi.mock('simple-git', () => {
  const mockClone = vi.fn().mockResolvedValue(undefined)
  return {
    default: () => ({ clone: mockClone }),
    __mockClone: mockClone
  }
})

async function getMockClone() {
  const mod = await import('simple-git')
  return (mod as unknown as { __mockClone: ReturnType<typeof vi.fn> }).__mockClone
}

describe('isValidGitHttpsUrl', () => {
  it('accepts a standard GitHub HTTPS URL', () => {
    expect(isValidGitHttpsUrl('https://github.com/user/repo.git')).toBe(true)
  })

  it('accepts GitHub URL without .git suffix', () => {
    expect(isValidGitHttpsUrl('https://github.com/user/repo')).toBe(true)
  })

  it('accepts GitLab HTTPS URL', () => {
    expect(isValidGitHttpsUrl('https://gitlab.com/group/project.git')).toBe(true)
  })

  it('accepts URL with nested path', () => {
    expect(isValidGitHttpsUrl('https://gitlab.com/group/subgroup/project.git')).toBe(true)
  })

  it('rejects SSH URLs', () => {
    expect(isValidGitHttpsUrl('git@github.com:user/repo.git')).toBe(false)
  })

  it('rejects HTTP (non-HTTPS) URLs', () => {
    expect(isValidGitHttpsUrl('http://github.com/user/repo.git')).toBe(false)
  })

  it('rejects empty string', () => {
    expect(isValidGitHttpsUrl('')).toBe(false)
  })

  it('rejects plain text', () => {
    expect(isValidGitHttpsUrl('not a url')).toBe(false)
  })

  it('rejects URL with only host', () => {
    expect(isValidGitHttpsUrl('https://github.com')).toBe(false)
  })

  it('rejects URL with only one path segment', () => {
    expect(isValidGitHttpsUrl('https://github.com/user')).toBe(false)
  })

  it('rejects URL with spaces', () => {
    expect(isValidGitHttpsUrl('https://github.com/user/repo name.git')).toBe(false)
  })
})

describe('extractRepoName', () => {
  it('extracts name from URL with .git suffix', () => {
    expect(extractRepoName('https://github.com/user/my-repo.git')).toBe('my-repo')
  })

  it('extracts name from URL without .git suffix', () => {
    expect(extractRepoName('https://github.com/user/my-repo')).toBe('my-repo')
  })

  it('extracts name from nested path URL', () => {
    expect(extractRepoName('https://gitlab.com/group/sub/project.git')).toBe('project')
  })

  it('handles trailing slash', () => {
    expect(extractRepoName('https://github.com/user/repo/')).toBe('repo')
  })
})

describe('cloneRepository', () => {
  beforeEach(async () => {
    const mockClone = await getMockClone()
    mockClone.mockClear()
  })

  it('clones to destDir/repoName', async () => {
    const mockClone = await getMockClone()
    mockClone.mockResolvedValue(undefined)

    const result = await cloneRepository('https://github.com/user/my-repo.git', '/tmp/dest')

    expect(mockClone).toHaveBeenCalledWith(
      'https://github.com/user/my-repo.git',
      '/tmp/dest/my-repo'
    )
    expect(result.path).toBe('/tmp/dest/my-repo')
  })

  it('injects token into URL when provided', async () => {
    const mockClone = await getMockClone()
    mockClone.mockResolvedValue(undefined)

    await cloneRepository('https://github.com/user/repo.git', '/tmp/dest', 'my-token')

    expect(mockClone).toHaveBeenCalledWith(
      'https://x-access-token:my-token@github.com/user/repo.git',
      '/tmp/dest/repo'
    )
  })

  it('does not inject token when null', async () => {
    const mockClone = await getMockClone()
    mockClone.mockResolvedValue(undefined)

    await cloneRepository('https://github.com/user/repo.git', '/tmp/dest', null)

    expect(mockClone).toHaveBeenCalledWith(
      'https://github.com/user/repo.git',
      '/tmp/dest/repo'
    )
  })

  it('propagates clone errors', async () => {
    const mockClone = await getMockClone()
    mockClone.mockRejectedValue(new Error('Authentication failed'))

    await expect(
      cloneRepository('https://github.com/user/repo.git', '/tmp/dest')
    ).rejects.toThrow('Authentication failed')
  })
})
