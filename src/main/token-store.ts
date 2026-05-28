export type TokenStore = {
  getToken(): Promise<string | null>
  setToken(token: string): Promise<void>
  deleteToken(): Promise<void>
}

const SERVICE_NAME = 'astro-cms'
const ACCOUNT_NAME = 'github-oauth'

export function createKeytarTokenStore(): TokenStore {
  let keytar: typeof import('keytar') | null = null

  async function getKeytar(): Promise<typeof import('keytar')> {
    if (!keytar) {
      keytar = await import('keytar')
    }
    return keytar
  }

  return {
    async getToken(): Promise<string | null> {
      const kt = await getKeytar()
      return kt.getPassword(SERVICE_NAME, ACCOUNT_NAME)
    },

    async setToken(token: string): Promise<void> {
      const kt = await getKeytar()
      await kt.setPassword(SERVICE_NAME, ACCOUNT_NAME, token)
    },

    async deleteToken(): Promise<void> {
      const kt = await getKeytar()
      await kt.deletePassword(SERVICE_NAME, ACCOUNT_NAME)
    }
  }
}
