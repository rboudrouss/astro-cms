import type { GitHubAuthStatus, DeviceCodeResponse } from '../shared/github-auth-types'
import { DEFAULT_GITHUB_AUTH_STATUS, GITHUB_CLIENT_ID } from '../shared/github-auth-types'
import type { TokenStore } from './token-store'

const DEVICE_CODE_URL = 'https://github.com/login/device/code'
const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token'
const SCOPE = 'repo'

export class GitHubDeviceFlow {
  private _status: GitHubAuthStatus = { ...DEFAULT_GITHUB_AUTH_STATUS }
  private pollTimer: ReturnType<typeof setTimeout> | null = null
  private cancelled = false

  private readonly tokenStore: TokenStore
  private readonly onStatusChanged: (status: GitHubAuthStatus) => void
  private readonly fetchFn: typeof globalThis.fetch

  constructor(
    tokenStore: TokenStore,
    onStatusChanged: (status: GitHubAuthStatus) => void,
    fetchFn: typeof globalThis.fetch = globalThis.fetch
  ) {
    this.tokenStore = tokenStore
    this.onStatusChanged = onStatusChanged
    this.fetchFn = fetchFn
  }

  get status(): GitHubAuthStatus {
    return this._status
  }

  async startLogin(): Promise<void> {
    this.cancelled = false
    this.setStatus({ ...DEFAULT_GITHUB_AUTH_STATUS, state: 'awaiting_code' })

    try {
      const response = await this.fetchFn(DEVICE_CODE_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          client_id: GITHUB_CLIENT_ID,
          scope: SCOPE
        })
      })

      if (!response.ok) {
        this.setStatus({
          ...this._status,
          state: 'error',
          error: `Device code request failed (HTTP ${response.status})`
        })
        return
      }

      const data = (await response.json()) as DeviceCodeResponse

      this.setStatus({
        state: 'polling',
        userCode: data.user_code,
        verificationUri: data.verification_uri,
        error: null
      })

      this.startPolling(data.device_code, data.interval)
    } catch (err) {
      this.setStatus({
        ...this._status,
        state: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }

  cancel(): void {
    this.cancelled = true
    if (this.pollTimer) {
      clearTimeout(this.pollTimer)
      this.pollTimer = null
    }
    this.setStatus({ ...DEFAULT_GITHUB_AUTH_STATUS })
  }

  async getToken(): Promise<string | null> {
    return this.tokenStore.getToken()
  }

  async logout(): Promise<void> {
    this.cancel()
    await this.tokenStore.deleteToken()
    this.setStatus({ ...DEFAULT_GITHUB_AUTH_STATUS })
  }

  async checkAuth(): Promise<boolean> {
    const token = await this.tokenStore.getToken()
    return token !== null
  }

  private startPolling(deviceCode: string, interval: number): void {
    let currentInterval = interval

    const poll = async (): Promise<void> => {
      if (this.cancelled) return

      try {
        const response = await this.fetchFn(ACCESS_TOKEN_URL, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            client_id: GITHUB_CLIENT_ID,
            device_code: deviceCode,
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
          })
        })

        const data = (await response.json()) as Record<string, unknown>

        if (data.access_token) {
          await this.tokenStore.setToken(data.access_token as string)
          this.setStatus({
            ...this._status,
            state: 'success',
            error: null
          })
          return
        }

        switch (data.error) {
          case 'authorization_pending':
            break

          case 'slow_down':
            currentInterval += 5
            break

          case 'expired_token':
            this.setStatus({
              ...this._status,
              state: 'expired',
              error: null
            })
            return

          case 'access_denied':
            this.setStatus({
              ...this._status,
              state: 'error',
              error: 'Access denied by user'
            })
            return

          default:
            this.setStatus({
              ...this._status,
              state: 'error',
              error: `Unexpected error: ${String(data.error)}`
            })
            return
        }
      } catch (err) {
        this.setStatus({
          ...this._status,
          state: 'error',
          error: err instanceof Error ? err.message : String(err)
        })
        return
      }

      if (!this.cancelled) {
        this.pollTimer = setTimeout(poll, currentInterval * 1000)
      }
    }

    this.pollTimer = setTimeout(poll, currentInterval * 1000)
  }

  private setStatus(status: GitHubAuthStatus): void {
    this._status = status
    this.onStatusChanged(status)
  }
}
