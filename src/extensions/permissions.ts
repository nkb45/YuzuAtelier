import type { ExtensionPermissionId } from './types';

export interface PermissionDescriptor {
  id: ExtensionPermissionId;
  label: string;
  description: string;
  risk: 'low' | 'medium' | 'high';
  apiMethods: string[];
}

export const EXTENSION_PERMISSIONS_CATALOG: PermissionDescriptor[] = [
  {
    id: 'theme.read',
    label: 'Read Active Theme Tokens',
    description: 'Read current IDE color, typography, and surface tokens to match workspace styling.',
    risk: 'low',
    apiMethods: ['theme.getCurrentTokens', 'theme.onThemeChange'],
  },
  {
    id: 'storage.read',
    label: 'Read Extension Storage',
    description: 'Read private key-value data stored for this extension in IndexedDB.',
    risk: 'low',
    apiMethods: ['storage.get', 'storage.keys'],
  },
  {
    id: 'storage.write',
    label: 'Write Extension Storage',
    description: 'Save and delete private key-value data scoped only to this extension.',
    risk: 'low',
    apiMethods: ['storage.set', 'storage.remove'],
  },
  {
    id: 'notification.show',
    label: 'Show IDE Notifications',
    description: 'Display non-blocking status notifications in the IDE workspace.',
    risk: 'low',
    apiMethods: ['notification.show'],
  },
  {
    id: 'widget.register',
    label: 'Manage Own Widget State',
    description: 'Update this widget title, state, and metadata inside the workspace.',
    risk: 'low',
    apiMethods: ['widget.setTitle', 'widget.setState', 'widget.getState'],
  },
  {
    id: 'widget.connect',
    label: 'Widget Connection Ports',
    description: 'Send and receive typed events across Connection Studio widget ports.',
    risk: 'medium',
    apiMethods: ['widget.emitPort', 'widget.onPortInput'],
  },
  {
    id: 'command.register',
    label: 'Register Commands',
    description: 'Add actions into the YuzuCode Command Palette.',
    risk: 'medium',
    apiMethods: ['command.register', 'command.execute'],
  },
  {
    id: 'editor.read',
    label: 'Read Active Editor Code',
    description: 'Inspect source code and text selection inside the active C++ editor.',
    risk: 'medium',
    apiMethods: ['editor.getCode', 'editor.getSelection', 'editor.onChange'],
  },
  {
    id: 'editor.write',
    label: 'Modify Active Editor Code',
    description: 'Insert text or replace code in the currently open editor file.',
    risk: 'high',
    apiMethods: ['editor.setCode', 'editor.insertText'],
  },
  {
    id: 'file.read',
    label: 'Read Project Files',
    description: 'List project files and read source file contents.',
    risk: 'medium',
    apiMethods: ['file.listFiles', 'file.readFile', 'file.getActiveFile'],
  },
  {
    id: 'file.write',
    label: 'Modify or Create Project Files',
    description: 'Create new files or overwrite file contents in the active project.',
    risk: 'high',
    apiMethods: ['file.writeFile', 'file.createFile'],
  },
  {
    id: 'execution.run',
    label: 'Run Compiler & Test Suite',
    description: 'Trigger C++ compilation, execution, or test suite runs and read results.',
    risk: 'high',
    apiMethods: ['execution.run', 'execution.compile', 'execution.runTests', 'execution.getLastResult'],
  },
  {
    id: 'network.request',
    label: 'External HTTPS Requests',
    description: 'Make outbound HTTPS requests via the IDE sandboxed network proxy (localhost/private IPs blocked).',
    risk: 'high',
    apiMethods: ['network.fetch'],
  },
];

export const ALL_EXTENSION_PERMISSION_IDS: ExtensionPermissionId[] =
  EXTENSION_PERMISSIONS_CATALOG.map((p) => p.id);

export function isValidPermissionId(id: string): id is ExtensionPermissionId {
  return ALL_EXTENSION_PERMISSION_IDS.includes(id as ExtensionPermissionId);
}

export function getPermissionDescriptor(id: ExtensionPermissionId): PermissionDescriptor {
  return (
    EXTENSION_PERMISSIONS_CATALOG.find((p) => p.id === id) || {
      id,
      label: id,
      description: 'Extension permission.',
      risk: 'medium',
      apiMethods: [],
    }
  );
}

const METHOD_PERMISSION_MAP: Record<string, ExtensionPermissionId> = {
  'editor.getCode': 'editor.read',
  'editor.getSelection': 'editor.read',
  'editor.onChange': 'editor.read',
  'editor.setCode': 'editor.write',
  'editor.insertText': 'editor.write',
  'file.listFiles': 'file.read',
  'file.readFile': 'file.read',
  'file.getActiveFile': 'file.read',
  'file.writeFile': 'file.write',
  'file.createFile': 'file.write',
  'execution.run': 'execution.run',
  'execution.compile': 'execution.run',
  'execution.runTests': 'execution.run',
  'execution.getLastResult': 'execution.run',
  'storage.get': 'storage.read',
  'storage.keys': 'storage.read',
  'storage.set': 'storage.write',
  'storage.remove': 'storage.write',
  'network.fetch': 'network.request',
  'widget.setTitle': 'widget.register',
  'widget.setState': 'widget.register',
  'widget.getState': 'widget.register',
  'widget.emitPort': 'widget.connect',
  'widget.onPortInput': 'widget.connect',
  'notification.show': 'notification.show',
  'command.register': 'command.register',
  'command.execute': 'command.register',
  'theme.getCurrentTokens': 'theme.read',
  'theme.onThemeChange': 'theme.read',
};

export function getApiRequiredPermission(methodName: string): ExtensionPermissionId | null {
  return METHOD_PERMISSION_MAP[methodName] ?? null;
}

export function hasPermission(
  granted: ReadonlyArray<ExtensionPermissionId>,
  required: ExtensionPermissionId
): boolean {
  return granted.includes(required);
}

export function scanSourceForImpliedPermissions(source: string): ExtensionPermissionId[] {
  const found = new Set<ExtensionPermissionId>();
  for (const [apiMethod, perm] of Object.entries(METHOD_PERMISSION_MAP)) {
    const escaped = apiMethod.replace('.', '\\s*\\.\\s*');
    const re = new RegExp(`(?:yuzu|sdk|api)\\s*\\.\\s*${escaped}\\b`, 'g');
    if (re.test(source)) {
      found.add(perm);
    }
  }
  return Array.from(found);
}
