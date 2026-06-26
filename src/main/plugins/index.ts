/**
 * 插件系统导出
 */

export { PluginManager } from './plugin-manager';
export { PermissionManager } from './permissions/permission-manager';
export { createPluginContext } from './api/plugin-context';

export type {
  PluginManifest,
  PluginInstance,
  PluginModule,
  PluginContext,
  PluginCommand,
  PluginCompletion,
  PluginTheme,
  PluginPermission,
  CommandRegistry,
  CommandHandler,
  CompletionRegistry,
  CompletionProvider,
  CompletionItem,
  EventEmitter,
  ConfigurationManager,
  StorageManager,
  Logger,
  Disposable,
} from './types';

export { PluginStatus } from './types';
export { PermissionStatus } from './permissions/permission-manager';
