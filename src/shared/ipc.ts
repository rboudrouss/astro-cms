import type { OpenProjectResult, NewProjectOptions, NewProjectResult, TemplateInfo, DepsCheckResult, DepsInstallResult, ThemeManifest, ProjectTree, BlockInstance, TextNodeInfo, AssetInfo, CollectionSchema, CreateEntryResult, EntryNode, CreatePageOptions, CreatePageResult, InternalLinkReference, SearchResult, CloneProjectResult } from './types'
import type { GitWorkflowStatus, PublishResult, PrePublishReport } from './git-types'
import type { GitHubAuthStatus } from './github-auth-types'
import type { ValidationReport } from './validation'

export const IpcChannels = {
  OPEN_PROJECT: 'project:open',
  CLONE_PROJECT: 'project:clone',
  NEW_PROJECT: 'project:new',
  GET_TEMPLATES: 'project:get-templates',
  SELECT_DIRECTORY: 'dialog:select-directory',
  GET_RECENT_PROJECTS: 'project:get-recent',
  GET_LOCALE: 'app:get-locale',
  VALIDATE_PROJECT: 'project:validate',
  SCAN_PROJECT: 'project:scan',
  WATCH_PROJECT: 'project:watch',
  UNWATCH_PROJECT: 'project:unwatch',
  PROJECT_TREE_CHANGED: 'project:tree-changed',
  UPDATE_AVAILABLE: 'update:available',
  UPDATE_DOWNLOADED: 'update:downloaded',
  UPDATE_ERROR: 'update:error',
  UPDATE_INSTALL_AND_RESTART: 'update:install-and-restart',
  DEPS_CHECK_NEEDED: 'deps:check-needed',
  DEPS_INSTALL: 'deps:install',
  DEPS_INSTALL_OUTPUT: 'deps:install-output',
  GET_THEME_MANIFEST: 'theme:get-manifest',
  THEME_MANIFEST_UPDATED: 'theme:manifest-updated',
  READ_PAGE_CONTENT: 'page:read-content',
  WRITE_PAGE_CONTENT: 'page:write-content',
  UPDATE_BLOCK_PROPS: 'page:update-block-props',
  GET_BLOCK_PROPS: 'page:get-block-props',
  GET_TEXT_NODES: 'page:get-text-nodes',
  UPDATE_TEXT_CONTENT: 'page:update-text-content',
  SAVE_INLINE_EDIT: 'page:save-inline-edit',
  GET_PAGE_FRONTMATTER: 'page:get-frontmatter',
  UPDATE_PAGE_FRONTMATTER: 'page:update-frontmatter',
  DEV_SERVER_START: 'dev-server:start',
  DEV_SERVER_STOP: 'dev-server:stop',
  DEV_SERVER_RESTART: 'dev-server:restart',
  DEV_SERVER_STATUS_CHANGED: 'dev-server:status-changed',
  DEV_SERVER_OUTPUT: 'dev-server:output',
  GET_VARIABLE_OVERRIDES: 'theme:get-variable-overrides',
  SET_VARIABLE_OVERRIDES: 'theme:set-variable-overrides',
  GET_PAGE_VARIABLE_OVERRIDES: 'page:get-variable-overrides',
  SET_PAGE_VARIABLE_OVERRIDES: 'page:set-variable-overrides',
  GET_PAGE_BLOCKS: 'page:get-blocks',
  INSERT_BLOCK: 'page:insert-block',
  DELETE_BLOCK: 'page:delete-block',
  REORDER_BLOCKS: 'page:reorder-blocks',
  GIT_INIT_WORKFLOW: 'git:init-workflow',
  GIT_AUTO_SAVE: 'git:auto-save',
  GIT_SAVE: 'git:save',
  GIT_PRE_PUBLISH: 'git:pre-publish',
  GIT_PUBLISH: 'git:publish',
  GIT_GET_STATUS: 'git:get-status',
  GIT_STATUS_CHANGED: 'git:status-changed',
  SCAN_ASSETS: 'assets:scan',
  UPLOAD_ASSET: 'assets:upload',
  SELECT_IMAGE_FILE: 'dialog:select-image-file',
  GET_COLLECTION_SCHEMA: 'collection:get-schema',
  CREATE_ENTRY: 'entry:create',
  DELETE_ENTRY: 'entry:delete',
  UPDATE_ENTRY_FRONTMATTER: 'entry:update-frontmatter',
  CREATE_PAGE: 'page:create',
  RENAME_PAGE: 'page:rename',
  DELETE_PAGE: 'page:delete',
  FIND_INTERNAL_LINKS: 'page:find-internal-links',
  LIST_PAGE_DIRECTORIES: 'page:list-directories',
  SEARCH_CONTENT: 'search:content',
  GITHUB_AUTH_START: 'github:auth-start',
  GITHUB_AUTH_CANCEL: 'github:auth-cancel',
  GITHUB_AUTH_STATUS: 'github:auth-status',
  GITHUB_AUTH_STATUS_CHANGED: 'github:auth-status-changed',
  GITHUB_AUTH_CHECK: 'github:auth-check',
  GITHUB_AUTH_LOGOUT: 'github:auth-logout',
  GITHUB_AUTH_GET_TOKEN: 'github:auth-get-token'
} as const

export type RecentProject = {
  path: string
  name: string
  lastOpened: string
}

export type UpdateInfo = {
  version: string
  releaseDate: string
}

export type UpdateError = {
  message: string
}

export type IpcHandlerMap = {
  [IpcChannels.OPEN_PROJECT]: { args: []; return: OpenProjectResult }
  [IpcChannels.CLONE_PROJECT]: { args: [url: string, destDir: string]; return: CloneProjectResult }
  [IpcChannels.NEW_PROJECT]: { args: [options: NewProjectOptions]; return: NewProjectResult }
  [IpcChannels.GET_TEMPLATES]: { args: []; return: TemplateInfo[] }
  [IpcChannels.SELECT_DIRECTORY]: { args: []; return: string | null }
  [IpcChannels.GET_RECENT_PROJECTS]: { args: []; return: RecentProject[] }
  [IpcChannels.GET_LOCALE]: { args: []; return: string }
  [IpcChannels.VALIDATE_PROJECT]: { args: [path: string]; return: ValidationReport }
  [IpcChannels.SCAN_PROJECT]: { args: [path: string]; return: ProjectTree }
  [IpcChannels.WATCH_PROJECT]: { args: [path: string]; return: void }
  [IpcChannels.UNWATCH_PROJECT]: { args: []; return: void }
  [IpcChannels.UPDATE_INSTALL_AND_RESTART]: { args: []; return: void }
  [IpcChannels.DEPS_CHECK_NEEDED]: { args: [path: string]; return: DepsCheckResult }
  [IpcChannels.DEPS_INSTALL]: { args: [path: string]; return: DepsInstallResult }
  [IpcChannels.GET_THEME_MANIFEST]: {
    args: [projectPath: string]
    return: ThemeManifest | null
  }
  [IpcChannels.READ_PAGE_CONTENT]: { args: [filePath: string]; return: string }
  [IpcChannels.WRITE_PAGE_CONTENT]: { args: [filePath: string, content: string]; return: void }
  [IpcChannels.UPDATE_BLOCK_PROPS]: {
    args: [filePath: string, blockName: string, props: Record<string, unknown>]
    return: string
  }
  [IpcChannels.GET_BLOCK_PROPS]: {
    args: [filePath: string, blockName: string]
    return: Record<string, unknown> | null
  }
  [IpcChannels.GET_TEXT_NODES]: {
    args: [filePath: string]
    return: TextNodeInfo[]
  }
  [IpcChannels.UPDATE_TEXT_CONTENT]: {
    args: [filePath: string, nodeIndex: number, newMarkdown: string]
    return: string
  }
  [IpcChannels.SAVE_INLINE_EDIT]: {
    args: [filePath: string, nodeIndex: number, html: string]
    return: string
  }
  [IpcChannels.GET_PAGE_FRONTMATTER]: {
    args: [filePath: string]
    return: Record<string, unknown>
  }
  [IpcChannels.UPDATE_PAGE_FRONTMATTER]: {
    args: [filePath: string, fields: Record<string, unknown>]
    return: string
  }
  [IpcChannels.DEV_SERVER_START]: { args: [projectPath: string]; return: void }
  [IpcChannels.DEV_SERVER_STOP]: { args: []; return: void }
  [IpcChannels.DEV_SERVER_RESTART]: { args: []; return: void }
  [IpcChannels.GET_VARIABLE_OVERRIDES]: {
    args: [projectPath: string]
    return: Record<string, unknown>
  }
  [IpcChannels.SET_VARIABLE_OVERRIDES]: {
    args: [projectPath: string, overrides: Record<string, unknown>]
    return: void
  }
  [IpcChannels.GET_PAGE_VARIABLE_OVERRIDES]: {
    args: [filePath: string]
    return: Record<string, unknown>
  }
  [IpcChannels.SET_PAGE_VARIABLE_OVERRIDES]: {
    args: [filePath: string, overrides: Record<string, unknown>]
    return: void
  }
  [IpcChannels.GET_PAGE_BLOCKS]: {
    args: [filePath: string]
    return: BlockInstance[]
  }
  [IpcChannels.INSERT_BLOCK]: {
    args: [filePath: string, blockName: string, props: Record<string, unknown>, position: number]
    return: string
  }
  [IpcChannels.DELETE_BLOCK]: {
    args: [filePath: string, blockIndex: number]
    return: string
  }
  [IpcChannels.REORDER_BLOCKS]: {
    args: [filePath: string, fromIndex: number, toIndex: number]
    return: string
  }
  [IpcChannels.GIT_INIT_WORKFLOW]: { args: [projectPath: string]; return: GitWorkflowStatus }
  [IpcChannels.GIT_AUTO_SAVE]: { args: []; return: void }
  [IpcChannels.GIT_SAVE]: { args: []; return: void }
  [IpcChannels.GIT_PRE_PUBLISH]: { args: [projectPath: string]; return: PrePublishReport }
  [IpcChannels.GIT_PUBLISH]: { args: []; return: PublishResult }
  [IpcChannels.GIT_GET_STATUS]: { args: []; return: GitWorkflowStatus | null }
  [IpcChannels.SCAN_ASSETS]: { args: [uploadsDir: string]; return: AssetInfo[] }
  [IpcChannels.UPLOAD_ASSET]: {
    args: [sourcePath: string, uploadsDir: string]
    return: string
  }
  [IpcChannels.SELECT_IMAGE_FILE]: { args: []; return: string | null }
  [IpcChannels.GET_COLLECTION_SCHEMA]: {
    args: [projectPath: string, collectionName: string]
    return: CollectionSchema | null
  }
  [IpcChannels.CREATE_ENTRY]: {
    args: [projectPath: string, collectionName: string, slug: string, frontmatter: Record<string, unknown>]
    return: CreateEntryResult
  }
  [IpcChannels.DELETE_ENTRY]: {
    args: [filePath: string]
    return: void
  }
  [IpcChannels.UPDATE_ENTRY_FRONTMATTER]: {
    args: [filePath: string, frontmatter: Record<string, unknown>]
    return: void
  }
  [IpcChannels.CREATE_PAGE]: { args: [options: CreatePageOptions]; return: CreatePageResult }
  [IpcChannels.RENAME_PAGE]: { args: [filePath: string, newSlug: string]; return: string }
  [IpcChannels.DELETE_PAGE]: { args: [filePath: string]; return: void }
  [IpcChannels.FIND_INTERNAL_LINKS]: {
    args: [projectPath: string, slug: string]
    return: InternalLinkReference[]
  }
  [IpcChannels.LIST_PAGE_DIRECTORIES]: { args: [projectPath: string]; return: string[] }
  [IpcChannels.SEARCH_CONTENT]: { args: [projectPath: string, query: string]; return: SearchResult[] }
  [IpcChannels.GITHUB_AUTH_START]: { args: []; return: void }
  [IpcChannels.GITHUB_AUTH_CANCEL]: { args: []; return: void }
  [IpcChannels.GITHUB_AUTH_STATUS]: { args: []; return: GitHubAuthStatus }
  [IpcChannels.GITHUB_AUTH_CHECK]: { args: []; return: boolean }
  [IpcChannels.GITHUB_AUTH_LOGOUT]: { args: []; return: void }
  [IpcChannels.GITHUB_AUTH_GET_TOKEN]: { args: []; return: string | null }
}
