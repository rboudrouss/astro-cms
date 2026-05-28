import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { IpcChannels } from '../shared/ipc'
import type { OpenProjectResult, NewProjectOptions, NewProjectResult } from '../shared/types'
import { validateProject as validateProjectOpen } from './project-validator'
import { validateProject as validateProjectReport } from './modules/project-validator'
import { RecentProjectsStore } from './recent-projects'
import { setupAutoUpdater, installAndRestart } from './updater'
import { getTemplates } from './templates'
import { generateProject } from './project-generator'
import { needsInstall, detectPackageManager, installDependencies } from './dependency-installer'
import { ThemeHotReloader } from './theme-hot-reloader'
import { readPageContent, writePageContent } from './page-file'
import { updateBlockProps, extractBlockProps } from './mdx-block-updater'
import { extractBlocks, insertBlockMdx, deleteBlockMdx, reorderBlockMdx } from './mdx-block-tree'
import { extractTextNodes, updateTextContent } from './mdx-content-updater'
import { htmlToMarkdown } from './tiptap-serializer'
import { extractFrontmatter, updateFrontmatter } from './frontmatter-updater'
import { scanProjectTree } from './project-scanner'
import { ProjectWatcher } from './project-watcher'
import { AstroDevServer } from './astro-dev-server'
import { readVariableOverrides, writeVariableOverrides } from './config-file-updater'
import {
  readPageVariableOverrides,
  writePageVariableOverrides
} from './page-variable-overrides'
import { GitWorkflow } from './git-workflow'
import { createSimpleGitOps } from './simple-git-ops'
import { DEFAULT_GIT_CONFIG, type GitWorkflowStatus } from '../shared/git-types'
import { GitHubDeviceFlow } from './github-device-flow'
import { createKeytarTokenStore } from './token-store'
import type { GitHubAuthStatus } from '../shared/github-auth-types'
import { DEFAULT_GITHUB_AUTH_STATUS } from '../shared/github-auth-types'
import { scanAssets, uploadAsset, IMAGE_EXTENSIONS } from './asset-manager'
import { loadCollectionSchema } from './collection-schema-parser'
import { createEntry, deleteEntry, updateEntryFrontmatter } from './entry-manager'
import { createPage, renamePage, deletePage, findInternalLinks, listPageDirectories } from './page-manager'
import { buildSearchIndex, searchIndex, type SearchEntry } from './content-search'
import { isValidGitHttpsUrl, cloneRepository } from './git-clone'
import { validateContentFiles } from './content-validator'
import type { CloneProjectResult } from '../shared/types'

let recentProjectsStore: RecentProjectsStore
let activeReloader: ThemeHotReloader | null = null
let activeWatcher: ProjectWatcher | null = null
let activeDevServer: AstroDevServer | null = null
let activeGitWorkflow: GitWorkflow | null = null
let cachedSearchIndex: SearchEntry[] | null = null
let searchIndexProjectPath: string | null = null
let activeGithubAuth: GitHubDeviceFlow | null = null

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

function registerIpcHandlers(): void {
  ipcMain.handle(IpcChannels.OPEN_PROJECT, async (): Promise<OpenProjectResult> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return { status: 'cancelled' }

    const dirPath = result.filePaths[0]
    const validation = await validateProjectOpen(dirPath)

    if (!validation.valid) {
      return { status: 'invalid', errors: validation.errors }
    }

    await recentProjectsStore.add({
      path: validation.project.path,
      name: validation.project.name
    })

    return { status: 'valid', project: validation.project }
  })

  ipcMain.handle(
    IpcChannels.CLONE_PROJECT,
    async (_event, url: string, destDir: string): Promise<CloneProjectResult> => {
      if (!isValidGitHttpsUrl(url)) {
        return { status: 'error', message: 'Invalid HTTPS git URL' }
      }

      const tryClone = async (token?: string | null): Promise<CloneProjectResult> => {
        const { path: clonedPath } = await cloneRepository(url, destDir, token)
        const validation = await validateProjectOpen(clonedPath)

        if (validation.valid) {
          await recentProjectsStore.add({
            path: validation.project.path,
            name: validation.project.name
          })
          return { status: 'success', project: validation.project }
        }

        return { status: 'invalid_project', projectPath: clonedPath }
      }

      try {
        return await tryClone()
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const isAuthError =
          message.includes('Authentication') ||
          message.includes('could not read') ||
          message.includes('terminal prompts disabled') ||
          message.includes('401') ||
          message.includes('403')

        if (!isAuthError) {
          return { status: 'error', message }
        }

        const auth = getOrCreateGithubAuth()
        const token = await auth.getToken()
        if (!token) {
          return { status: 'auth_required' }
        }

        try {
          return await tryClone(token)
        } catch (retryErr) {
          return {
            status: 'error',
            message: retryErr instanceof Error ? retryErr.message : String(retryErr)
          }
        }
      }
    }
  )

  ipcMain.handle(IpcChannels.GET_TEMPLATES, () => {
    return getTemplates()
  })

  ipcMain.handle(IpcChannels.SELECT_DIRECTORY, async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle(
    IpcChannels.NEW_PROJECT,
    async (_event, options: NewProjectOptions): Promise<NewProjectResult> => {
      const result = await generateProject(options)
      if (result.status === 'success') {
        await recentProjectsStore.add({
          path: result.project.path,
          name: result.project.name
        })
      }
      return result
    }
  )

  ipcMain.handle(IpcChannels.GET_RECENT_PROJECTS, async () => {
    return recentProjectsStore.load()
  })

  ipcMain.handle(IpcChannels.GET_LOCALE, () => {
    return app.getLocale()
  })

  ipcMain.handle(IpcChannels.UPDATE_INSTALL_AND_RESTART, () => {
    installAndRestart()
  })

  ipcMain.handle(IpcChannels.VALIDATE_PROJECT, async (_event, path: string) => {
    return validateProjectReport(path)
  })

  ipcMain.handle(IpcChannels.DEPS_CHECK_NEEDED, async (_event, path: string) => {
    const needed = await needsInstall(path)
    if (!needed) return { needed: false }
    const pm = await detectPackageManager(path)
    return { needed: true, packageManager: pm }
  })

  ipcMain.handle(IpcChannels.DEPS_INSTALL, async (event, path: string) => {
    const pm = await detectPackageManager(path)
    return installDependencies(path, pm, event.sender)
  })

  ipcMain.handle(IpcChannels.GET_THEME_MANIFEST, async (_event, projectPath: string) => {
    try {
      if (activeReloader) await activeReloader.stop()
      activeReloader = new ThemeHotReloader(projectPath, (updatedManifest) => {
        const windows = BrowserWindow.getAllWindows()
        for (const win of windows) {
          win.webContents.send(IpcChannels.THEME_MANIFEST_UPDATED, updatedManifest)
        }
      })
      return await activeReloader.start()
    } catch {
      return null
    }
  })

  ipcMain.handle(IpcChannels.READ_PAGE_CONTENT, async (_event, filePath: string) => {
    return readPageContent(filePath)
  })

  ipcMain.handle(
    IpcChannels.WRITE_PAGE_CONTENT,
    async (_event, filePath: string, content: string) => {
      await writePageContent(filePath, content)
    }
  )

  ipcMain.handle(
    IpcChannels.UPDATE_BLOCK_PROPS,
    async (_event, filePath: string, blockName: string, props: Record<string, unknown>) => {
      const source = await readPageContent(filePath)
      const updated = await updateBlockProps(source, blockName, props)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(
    IpcChannels.GET_BLOCK_PROPS,
    async (_event, filePath: string, blockName: string) => {
      const source = await readPageContent(filePath)
      return extractBlockProps(source, blockName)
    }
  )

  ipcMain.handle(IpcChannels.GET_PAGE_BLOCKS, async (_event, filePath: string) => {
    const source = await readPageContent(filePath)
    return extractBlocks(source)
  })

  ipcMain.handle(
    IpcChannels.INSERT_BLOCK,
    async (_event, filePath: string, blockName: string, props: Record<string, unknown>, position: number) => {
      const source = await readPageContent(filePath)
      const updated = await insertBlockMdx(source, blockName, props, position)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(IpcChannels.GET_TEXT_NODES, async (_event, filePath: string) => {
    const source = await readPageContent(filePath)
    return extractTextNodes(source)
  })

  ipcMain.handle(
    IpcChannels.UPDATE_TEXT_CONTENT,
    async (_event, filePath: string, nodeIndex: number, newMarkdown: string) => {
      const source = await readPageContent(filePath)
      const updated = await updateTextContent(source, nodeIndex, newMarkdown)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(
    IpcChannels.DELETE_BLOCK,
    async (_event, filePath: string, blockIndex: number) => {
      const source = await readPageContent(filePath)
      const updated = await deleteBlockMdx(source, blockIndex)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(
    IpcChannels.REORDER_BLOCKS,
    async (_event, filePath: string, fromIndex: number, toIndex: number) => {
      const source = await readPageContent(filePath)
      const updated = await reorderBlockMdx(source, fromIndex, toIndex)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(
    IpcChannels.SAVE_INLINE_EDIT,
    async (_event, filePath: string, nodeIndex: number, html: string) => {
      const newMarkdown = (await htmlToMarkdown(html)).trimEnd()
      const source = await readPageContent(filePath)
      const updated = await updateTextContent(source, nodeIndex, newMarkdown)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(IpcChannels.GET_PAGE_FRONTMATTER, async (_event, filePath: string) => {
    const source = await readPageContent(filePath)
    return extractFrontmatter(source)
  })

  ipcMain.handle(
    IpcChannels.UPDATE_PAGE_FRONTMATTER,
    async (_event, filePath: string, fields: Record<string, unknown>) => {
      const source = await readPageContent(filePath)
      const updated = await updateFrontmatter(source, fields)
      await writePageContent(filePath, updated)
      return updated
    }
  )

  ipcMain.handle(IpcChannels.SCAN_PROJECT, async (_event, path: string) => {
    return scanProjectTree(path)
  })

  ipcMain.handle(IpcChannels.WATCH_PROJECT, async (_event, projectPath: string) => {
    if (activeWatcher) {
      activeWatcher.stop()
    }
    activeWatcher = new ProjectWatcher(projectPath, async () => {
      cachedSearchIndex = null
      const tree = await scanProjectTree(projectPath)
      const windows = BrowserWindow.getAllWindows()
      for (const win of windows) {
        win.webContents.send(IpcChannels.PROJECT_TREE_CHANGED, tree)
      }
    })
    activeWatcher.start()
  })

  ipcMain.handle(IpcChannels.UNWATCH_PROJECT, () => {
    if (activeWatcher) {
      activeWatcher.stop()
      activeWatcher = null
    }
  })

  ipcMain.handle(IpcChannels.DEV_SERVER_START, (_event, projectPath: string) => {
    if (activeDevServer) activeDevServer.stop()
    const broadcast = (channel: string, data: unknown): void => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(channel, data)
      }
    }
    activeDevServer = new AstroDevServer(projectPath, {
      sendStatus: (status) => broadcast(IpcChannels.DEV_SERVER_STATUS_CHANGED, status),
      sendOutput: (line) => broadcast(IpcChannels.DEV_SERVER_OUTPUT, { line })
    })
    activeDevServer.start()
  })

  ipcMain.handle(IpcChannels.DEV_SERVER_STOP, () => {
    if (activeDevServer) {
      activeDevServer.stop()
      activeDevServer = null
    }
  })

  ipcMain.handle(IpcChannels.DEV_SERVER_RESTART, () => {
    if (activeDevServer) {
      activeDevServer.restart()
    }
  })

  ipcMain.handle(
    IpcChannels.GET_VARIABLE_OVERRIDES,
    async (_event, projectPath: string) => {
      const configPath = join(projectPath, 'astro-cms.config.ts')
      const content = await readPageContent(configPath)
      return readVariableOverrides(content)
    }
  )

  ipcMain.handle(
    IpcChannels.GET_COLLECTION_SCHEMA,
    async (_event, projectPath: string, collectionName: string) => {
      return loadCollectionSchema(projectPath, collectionName)
    }
  )

  ipcMain.handle(
    IpcChannels.SET_VARIABLE_OVERRIDES,
    async (_event, projectPath: string, overrides: Record<string, unknown>) => {
      const configPath = join(projectPath, 'astro-cms.config.ts')
      const content = await readPageContent(configPath)
      const updated = writeVariableOverrides(content, overrides)
      await writePageContent(configPath, updated)
    }
  )

  ipcMain.handle(
    IpcChannels.GET_PAGE_VARIABLE_OVERRIDES,
    async (_event, filePath: string) => {
      const content = await readPageContent(filePath)
      return readPageVariableOverrides(content)
    }
  )

  ipcMain.handle(
    IpcChannels.SET_PAGE_VARIABLE_OVERRIDES,
    async (_event, filePath: string, overrides: Record<string, unknown>) => {
      const content = await readPageContent(filePath)
      const updated = writePageVariableOverrides(content, overrides)
      await writePageContent(filePath, updated)
    }
  )

  ipcMain.handle(IpcChannels.GIT_INIT_WORKFLOW, async (_event, projectPath: string) => {
    if (activeGitWorkflow) {
      activeGitWorkflow.dispose()
    }
    const ops = createSimpleGitOps(projectPath)
    const broadcast = (status: GitWorkflowStatus): void => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IpcChannels.GIT_STATUS_CHANGED, status)
      }
    }
    const tokenProvider = async (): Promise<string | null> => {
      const auth = getOrCreateGithubAuth()
      return auth.getToken()
    }
    activeGitWorkflow = new GitWorkflow(DEFAULT_GIT_CONFIG, ops, broadcast, 500, tokenProvider)
    await activeGitWorkflow.init()
    return activeGitWorkflow.status
  })

  ipcMain.handle(IpcChannels.GIT_AUTO_SAVE, async () => {
    if (activeGitWorkflow) {
      await activeGitWorkflow.autoSave()
    }
  })

  ipcMain.handle(IpcChannels.GIT_SAVE, async () => {
    if (activeGitWorkflow) {
      await activeGitWorkflow.save()
    }
  })

  ipcMain.handle(IpcChannels.GIT_PRE_PUBLISH, async (_event, projectPath: string) => {
    if (activeGitWorkflow) {
      return activeGitWorkflow.prePublish(projectPath, validateContentFiles)
    }
    return { changedFiles: [], issues: [], canPublish: true }
  })

  ipcMain.handle(IpcChannels.GIT_PUBLISH, async () => {
    if (activeGitWorkflow) {
      return activeGitWorkflow.publish()
    }
    return { status: 'ok' }
  })

  ipcMain.handle(IpcChannels.GIT_GET_STATUS, () => {
    return activeGitWorkflow?.status ?? null
  })

  ipcMain.handle(IpcChannels.SCAN_ASSETS, async (_event, uploadsDir: string) => {
    return scanAssets(uploadsDir)
  })

  ipcMain.handle(
    IpcChannels.UPLOAD_ASSET,
    async (_event, sourcePath: string, uploadsDir: string) => {
      return uploadAsset(sourcePath, uploadsDir)
    }
  )

  ipcMain.handle(IpcChannels.SELECT_IMAGE_FILE, async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: [...IMAGE_EXTENSIONS] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle(
    IpcChannels.CREATE_ENTRY,
    async (_event, projectPath: string, collectionName: string, slug: string, frontmatter: Record<string, unknown>) => {
      return createEntry(projectPath, collectionName, slug, frontmatter)
    }
  )

  ipcMain.handle(IpcChannels.DELETE_ENTRY, async (_event, filePath: string) => {
    await deleteEntry(filePath)
  })

  ipcMain.handle(
    IpcChannels.UPDATE_ENTRY_FRONTMATTER,
    async (_event, filePath: string, frontmatter: Record<string, unknown>) => {
      await updateEntryFrontmatter(filePath, frontmatter)
    }
  )

  ipcMain.handle(IpcChannels.CREATE_PAGE, async (_event, options) => {
    return createPage(options)
  })

  ipcMain.handle(IpcChannels.RENAME_PAGE, async (_event, filePath: string, newSlug: string) => {
    return renamePage(filePath, newSlug)
  })

  ipcMain.handle(IpcChannels.DELETE_PAGE, async (_event, filePath: string) => {
    await deletePage(filePath)
  })

  ipcMain.handle(
    IpcChannels.FIND_INTERNAL_LINKS,
    async (_event, projectPath: string, slug: string) => {
      return findInternalLinks(projectPath, slug)
    }
  )

  ipcMain.handle(IpcChannels.LIST_PAGE_DIRECTORIES, async (_event, projectPath: string) => {
    return listPageDirectories(projectPath)
  })

  ipcMain.handle(
    IpcChannels.SEARCH_CONTENT,
    async (_event, projectPath: string, query: string) => {
      if (!cachedSearchIndex || searchIndexProjectPath !== projectPath) {
        cachedSearchIndex = await buildSearchIndex(projectPath)
        searchIndexProjectPath = projectPath
      }
      return searchIndex(cachedSearchIndex, query)
    }
  )

  function getOrCreateGithubAuth(): GitHubDeviceFlow {
    if (!activeGithubAuth) {
      const tokenStore = createKeytarTokenStore()
      const broadcast = (status: GitHubAuthStatus): void => {
        for (const win of BrowserWindow.getAllWindows()) {
          win.webContents.send(IpcChannels.GITHUB_AUTH_STATUS_CHANGED, status)
        }
      }
      activeGithubAuth = new GitHubDeviceFlow(tokenStore, broadcast)
    }
    return activeGithubAuth
  }

  ipcMain.handle(IpcChannels.GITHUB_AUTH_START, async () => {
    const auth = getOrCreateGithubAuth()
    await auth.startLogin()
  })

  ipcMain.handle(IpcChannels.GITHUB_AUTH_CANCEL, async () => {
    if (activeGithubAuth) {
      activeGithubAuth.cancel()
    }
  })

  ipcMain.handle(IpcChannels.GITHUB_AUTH_STATUS, () => {
    return activeGithubAuth?.status ?? DEFAULT_GITHUB_AUTH_STATUS
  })

  ipcMain.handle(IpcChannels.GITHUB_AUTH_CHECK, async () => {
    const auth = getOrCreateGithubAuth()
    return auth.checkAuth()
  })

  ipcMain.handle(IpcChannels.GITHUB_AUTH_LOGOUT, async () => {
    const auth = getOrCreateGithubAuth()
    await auth.logout()
  })

  ipcMain.handle(IpcChannels.GITHUB_AUTH_GET_TOKEN, async () => {
    const auth = getOrCreateGithubAuth()
    return auth.getToken()
  })
}

app.whenReady().then(() => {
  recentProjectsStore = new RecentProjectsStore(
    join(app.getPath('userData'), 'recent-projects.json')
  )
  registerIpcHandlers()
  setupAutoUpdater()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (activeDevServer) {
    activeDevServer.stop()
    activeDevServer = null
  }
  if (activeGitWorkflow) {
    activeGitWorkflow.dispose()
    activeGitWorkflow = null
  }
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
