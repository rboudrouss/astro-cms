export type DeviceCodeResponse = {
  device_code: string
  user_code: string
  verification_uri: string
  expires_in: number
  interval: number
}

export type GitHubAuthState =
  | 'idle'
  | 'awaiting_code'
  | 'polling'
  | 'success'
  | 'error'
  | 'expired'

export type GitHubAuthStatus = {
  state: GitHubAuthState
  userCode: string | null
  verificationUri: string | null
  error: string | null
}

export const DEFAULT_GITHUB_AUTH_STATUS: GitHubAuthStatus = {
  state: 'idle',
  userCode: null,
  verificationUri: null,
  error: null
}

export const GITHUB_CLIENT_ID = 'Ov23li0000placeholder'
