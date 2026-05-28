import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { GitHubDeviceFlow } from '../src/main/github-device-flow'
import type { GitHubAuthStatus } from '../src/shared/github-auth-types'
import type { TokenStore } from '../src/main/token-store'

function createMockFetch(responses: Array<{ status: number; body: Record<string, unknown> }>): typeof globalThis.fetch {
  let callIndex = 0
  return vi.fn().mockImplementation(async () => {
    const response = responses[callIndex] ?? responses[responses.length - 1]
    callIndex++
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      json: async () => response.body
    }
  })
}

function createMockTokenStore(overrides: Partial<TokenStore> = {}): TokenStore {
  return {
    getToken: vi.fn().mockResolvedValue(null),
    setToken: vi.fn().mockResolvedValue(undefined),
    deleteToken: vi.fn().mockResolvedValue(undefined),
    ...overrides
  }
}

describe('GitHubDeviceFlow', () => {
  let onStatusChanged: ReturnType<typeof vi.fn>
  let tokenStore: TokenStore

  beforeEach(() => {
    onStatusChanged = vi.fn()
    tokenStore = createMockTokenStore()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('startLogin', () => {
    it('requests a device code and transitions to polling state', async () => {
      const mockFetch = createMockFetch([
        {
          status: 200,
          body: {
            device_code: 'dev123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5
          }
        },
        { status: 200, body: { error: 'authorization_pending' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      expect(mockFetch).toHaveBeenCalledWith(
        'https://github.com/login/device/code',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Accept: 'application/json'
          })
        })
      )

      const statuses: GitHubAuthStatus[] = onStatusChanged.mock.calls.map(
        (c: [GitHubAuthStatus]) => c[0]
      )
      expect(statuses).toContainEqual(
        expect.objectContaining({
          state: 'polling',
          userCode: 'ABCD-1234',
          verificationUri: 'https://github.com/login/device'
        })
      )
    })

    it('sets error state when device code request fails', async () => {
      const mockFetch = createMockFetch([
        { status: 500, body: { error: 'server_error' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      const lastStatus: GitHubAuthStatus = onStatusChanged.mock.calls.at(-1)[0]
      expect(lastStatus.state).toBe('error')
      expect(lastStatus.error).toBeTruthy()
    })
  })

  describe('polling', () => {
    it('polls until access token is granted and stores it', async () => {
      const mockFetch = createMockFetch([
        {
          status: 200,
          body: {
            device_code: 'dev123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5
          }
        },
        { status: 200, body: { error: 'authorization_pending' } },
        { status: 200, body: { error: 'authorization_pending' } },
        { status: 200, body: { access_token: 'gho_token123', token_type: 'bearer' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      // Poll 1: authorization_pending
      await vi.advanceTimersByTimeAsync(5000)
      // Poll 2: authorization_pending
      await vi.advanceTimersByTimeAsync(5000)
      // Poll 3: access_token granted
      await vi.advanceTimersByTimeAsync(5000)

      const lastStatus: GitHubAuthStatus = onStatusChanged.mock.calls.at(-1)[0]
      expect(lastStatus.state).toBe('success')
      expect(tokenStore.setToken).toHaveBeenCalledWith('gho_token123')
    })

    it('respects slow_down by increasing interval', async () => {
      const mockFetch = createMockFetch([
        {
          status: 200,
          body: {
            device_code: 'dev123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5
          }
        },
        { status: 200, body: { error: 'slow_down' } },
        { status: 200, body: { access_token: 'gho_token123', token_type: 'bearer' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      // First poll at 5s
      await vi.advanceTimersByTimeAsync(5000)
      // slow_down → interval increases by 5s, so next poll at 10s
      await vi.advanceTimersByTimeAsync(5000)
      expect(onStatusChanged.mock.calls.at(-1)[0].state).not.toBe('success')

      await vi.advanceTimersByTimeAsync(5000)
      expect(onStatusChanged.mock.calls.at(-1)[0].state).toBe('success')
    })

    it('sets error state on access_denied', async () => {
      const mockFetch = createMockFetch([
        {
          status: 200,
          body: {
            device_code: 'dev123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5
          }
        },
        { status: 200, body: { error: 'access_denied' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      await vi.advanceTimersByTimeAsync(5000)

      const lastStatus: GitHubAuthStatus = onStatusChanged.mock.calls.at(-1)[0]
      expect(lastStatus.state).toBe('error')
      expect(lastStatus.error).toContain('denied')
    })

    it('sets expired state on expired_token', async () => {
      const mockFetch = createMockFetch([
        {
          status: 200,
          body: {
            device_code: 'dev123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5
          }
        },
        { status: 200, body: { error: 'expired_token' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      await vi.advanceTimersByTimeAsync(5000)

      const lastStatus: GitHubAuthStatus = onStatusChanged.mock.calls.at(-1)[0]
      expect(lastStatus.state).toBe('expired')
    })
  })

  describe('cancel', () => {
    it('stops polling when cancelled', async () => {
      const mockFetch = createMockFetch([
        {
          status: 200,
          body: {
            device_code: 'dev123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5
          }
        },
        { status: 200, body: { error: 'authorization_pending' } }
      ])

      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged, mockFetch)
      await flow.startLogin()

      flow.cancel()

      const callCountBefore = (mockFetch as ReturnType<typeof vi.fn>).mock.calls.length
      await vi.advanceTimersByTimeAsync(10000)
      const callCountAfter = (mockFetch as ReturnType<typeof vi.fn>).mock.calls.length

      expect(callCountAfter).toBe(callCountBefore)
    })
  })

  describe('getToken', () => {
    it('delegates to token store', async () => {
      const store = createMockTokenStore({
        getToken: vi.fn().mockResolvedValue('stored-token')
      })
      const flow = new GitHubDeviceFlow(store, onStatusChanged)

      const token = await flow.getToken()

      expect(token).toBe('stored-token')
      expect(store.getToken).toHaveBeenCalled()
    })
  })

  describe('logout', () => {
    it('deletes token and resets state', async () => {
      const flow = new GitHubDeviceFlow(tokenStore, onStatusChanged)
      await flow.logout()

      expect(tokenStore.deleteToken).toHaveBeenCalled()
      const lastStatus: GitHubAuthStatus = onStatusChanged.mock.calls.at(-1)[0]
      expect(lastStatus.state).toBe('idle')
    })
  })

  describe('checkAuth', () => {
    it('returns true when token exists', async () => {
      const store = createMockTokenStore({
        getToken: vi.fn().mockResolvedValue('token')
      })
      const flow = new GitHubDeviceFlow(store, onStatusChanged)

      const result = await flow.checkAuth()

      expect(result).toBe(true)
    })

    it('returns false when no token', async () => {
      const store = createMockTokenStore({
        getToken: vi.fn().mockResolvedValue(null)
      })
      const flow = new GitHubDeviceFlow(store, onStatusChanged)

      const result = await flow.checkAuth()

      expect(result).toBe(false)
    })
  })
})
