import { isValidColorString } from '../utils/themeUtils';
import { isValidPermissionId, scanSourceForImpliedPermissions } from './permissions';
import { isValidSemver, resolveExtensionDependencies, satisfiesSemverRange } from './semver';
import {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionManifest,
  ExtensionPermissionId,
  ValidationIssue,
  ValidationReport,
  ValidationSeverity,
  YUZU_ATELIER_VERSION,
  YUZU_SDK_VERSION,
} from './types';

const EXTENSION_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const UNSAFE_PATTERNS: Array<{ re: RegExp; severity: ValidationSeverity; code: string; message: string }> = [
  {
    re: /\b(window\.parent|window\.top|parent\.document|top\.document)\b/,
    severity: 'critical',
    code: 'SEC_HOST_ESCAPE',
    message: 'Direct access to parent/top window or host DOM is forbidden inside extensions.',
  },
  {
    re: /\bdocument\.cookie\b/,
    severity: 'critical',
    code: 'SEC_COOKIE_ACCESS',
    message: 'Reading or writing document.cookie is prohibited.',
  },
  {
    re: /\b(localStorage|sessionStorage|indexedDB)\b/,
    severity: 'error',
    code: 'SEC_RAW_STORAGE',
    message: 'Use yuzu.storage.* API instead of raw browser localStorage/indexedDB.',
  },
  {
    re: /\b(eval\s*\(|new\s+Function\s*\()/,
    severity: 'critical',
    code: 'SEC_DYNAMIC_EVAL',
    message: 'Dynamic eval() or new Function() execution is blocked by sandbox security policy.',
  },
  {
    re: /<\s*script\b/i,
    severity: 'error',
    code: 'SEC_INLINE_SCRIPT_TAG',
    message: 'Inline <script> tags are disallowed inside extension assets.',
  },
  {
    re: /\bfetch\s*\(\s*['"`]http:\/\//i,
    severity: 'error',
    code: 'SEC_INSECURE_HTTP',
    message: 'Plaintext http:// requests are disallowed; use https:// via yuzu.network.fetch().',
  },
];

export function validateExtensionManifest(manifest: Partial<ExtensionManifest> | null | undefined): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!manifest || typeof manifest !== 'object') {
    issues.push({
      id: 'manifest-missing',
      code: 'MANIFEST_MISSING',
      severity: 'critical',
      file: 'manifest.json',
      message: 'Manifest object is missing or malformed.',
    });
    return issues;
  }

  if (!manifest.id || !EXTENSION_ID_RE.test(manifest.id)) {
    issues.push({
      id: 'manifest-id',
      code: 'MANIFEST_INVALID_ID',
      severity: 'error',
      file: 'manifest.json',
      message: 'Extension ID must be 3–64 lowercase chars (a-z, 0-9, ., _, -), starting with a-z0-9.',
    });
  }

  if (!manifest.name || typeof manifest.name !== 'string' || manifest.name.trim().length < 2) {
    issues.push({
      id: 'manifest-name',
      code: 'MANIFEST_INVALID_NAME',
      severity: 'error',
      file: 'manifest.json',
      message: 'Extension name must be at least 2 characters.',
    });
  }

  if (!manifest.kind || !['widget', 'plugin', 'theme'].includes(manifest.kind)) {
    issues.push({
      id: 'manifest-kind',
      code: 'MANIFEST_INVALID_KIND',
      severity: 'error',
      file: 'manifest.json',
      message: 'Extension kind must be "widget", "plugin", or "theme".',
    });
  }

  if (!manifest.version || !isValidSemver(manifest.version)) {
    issues.push({
      id: 'manifest-version',
      code: 'MANIFEST_INVALID_SEMVER',
      severity: 'error',
      file: 'manifest.json',
      message: 'Version must follow Semantic Versioning (e.g. 1.0.0).',
    });
  }

  if (!manifest.sdkVersion || !satisfiesSemverRange(YUZU_SDK_VERSION, `^${manifest.sdkVersion.replace(/^[\^~>=<]+/, '')}`)) {
    if (!manifest.sdkVersion || !isValidSemver(manifest.sdkVersion.replace(/^[\^~>=<]+/, ''))) {
      issues.push({
        id: 'manifest-sdk',
        code: 'MANIFEST_INVALID_SDK_VERSION',
        severity: 'warning',
        file: 'manifest.json',
        message: `Specify a valid sdkVersion (current SDK is ${YUZU_SDK_VERSION}).`,
      });
    }
  }

  if (manifest.yuzuVersion && !satisfiesSemverRange(YUZU_ATELIER_VERSION, manifest.yuzuVersion)) {
    issues.push({
      id: 'manifest-yuzu-version',
      code: 'MANIFEST_INCOMPATIBLE_HOST',
      severity: 'error',
      file: 'manifest.json',
      message: `Extension targets YuzuCode ${manifest.yuzuVersion}, current host is ${YUZU_ATELIER_VERSION}.`,
    });
  }

  if (!manifest.author || typeof manifest.author !== 'string' || !manifest.author.trim()) {
    issues.push({
      id: 'manifest-author',
      code: 'MANIFEST_MISSING_AUTHOR',
      severity: 'warning',
      file: 'manifest.json',
      message: 'Author will be set automatically from your username when publishing.',
    });
  }

  if (manifest.iconUrl !== undefined && manifest.iconUrl !== '') {
    if (typeof manifest.iconUrl !== 'string') {
      issues.push({
        id: 'manifest-icon-url-type',
        code: 'MANIFEST_INVALID_ICON_URL',
        severity: 'error',
        file: 'manifest.json',
        message: 'Icon URL must be a valid https:// URL string.',
      });
    } else {
      const trimmedUrl = manifest.iconUrl.trim();
      if (trimmedUrl.length > 500 || !/^https:\/\/[^\s]+$/i.test(trimmedUrl)) {
        issues.push({
          id: 'manifest-icon-url-format',
          code: 'MANIFEST_INVALID_ICON_URL',
          severity: 'error',
          file: 'manifest.json',
          message: 'Icon URL must start with https:// and be 500 characters or fewer (no spaces).',
        });
      }
    }
  }

  if (!manifest.entry || typeof manifest.entry !== 'string' || manifest.entry.includes('..') || manifest.entry.startsWith('/')) {
    issues.push({
      id: 'manifest-entry',
      code: 'MANIFEST_INVALID_ENTRY',
      severity: 'error',
      file: 'manifest.json',
      message: 'Manifest entry must be a safe relative path (e.g. widget.js, plugin.js, or theme.json).',
    });
  }

  if (!Array.isArray(manifest.permissions)) {
    issues.push({
      id: 'manifest-perms-type',
      code: 'MANIFEST_INVALID_PERMISSIONS',
      severity: 'error',
      file: 'manifest.json',
      message: 'permissions must be an array of permission IDs.',
    });
  } else {
    for (const perm of manifest.permissions) {
      if (!isValidPermissionId(String(perm))) {
        issues.push({
          id: `perm-${perm}`,
          code: 'MANIFEST_UNKNOWN_PERMISSION',
          severity: 'error',
          file: 'manifest.json',
          message: `Unknown permission declared: "${String(perm)}".`,
        });
      }
    }
  }

  if (manifest.kind === 'widget' && manifest.widget) {
    const w = manifest.widget;
    if (w.defaultColSpan < 2 || w.defaultColSpan > 24 || w.defaultRowSpan < 2 || w.defaultRowSpan > 24) {
      issues.push({
        id: 'widget-size',
        code: 'WIDGET_INVALID_SIZE',
        severity: 'warning',
        file: 'manifest.json',
        message: 'Recommended widget defaultColSpan/defaultRowSpan is between 2 and 24.',
      });
    }
  }

  if (manifest.kind === 'theme') {
    const colors = manifest.theme?.colors;
    if (!colors) {
      issues.push({
        id: 'theme-colors-missing',
        code: 'THEME_COLORS_MISSING',
        severity: 'error',
        file: 'manifest.json',
        message: 'Theme manifest must define theme.colors palette tokens.',
      });
    } else {
      for (const [key, val] of Object.entries(colors)) {
        if (typeof val !== 'string' || !isValidColorString(val)) {
          issues.push({
            id: `theme-color-${key}`,
            code: 'THEME_INVALID_COLOR',
            severity: 'error',
            file: 'theme-tokens.json',
            message: `Invalid CSS color value for token "${key}": "${String(val)}".`,
          });
        }
      }
    }
  }

  return issues;
}

export function validateExtensionProject(
  project: Pick<ExtensionDevProject, 'manifest' | 'files' | 'visualWidget' | 'pluginWorkflow' | 'themeDoc'>,
  installedMap?: Map<string, { version: string; enabled: boolean; dependencies?: Record<string, string> }>
): ValidationReport {
  const issues: ValidationIssue[] = [...validateExtensionManifest(project.manifest)];
  const files = project.files || {};
  const declaredPerms = new Set<ExtensionPermissionId>(project.manifest.permissions || []);
  const detectedPermsSet = new Set<ExtensionPermissionId>();

  // Entry existence check
  if (project.manifest.entry && !files[project.manifest.entry]) {
    issues.push({
      id: 'missing-entry-file',
      code: 'FILES_MISSING_ENTRY',
      severity: 'error',
      file: project.manifest.entry,
      message: `Entry file "${project.manifest.entry}" is missing from project files.`,
    });
  }

  // Package size check
  let totalBytes = 0;
  for (const [path, file] of Object.entries(files)) {
    if (path.includes('..') || path.startsWith('/') || path.includes('\\')) {
      issues.push({
        id: `unsafe-path-${path}`,
        code: 'FILES_UNSAFE_PATH',
        severity: 'critical',
        file: path,
        message: `Unsafe relative file path "${path}" rejected.`,
      });
    }
    const byteLen = new TextEncoder().encode(file.content || '').length;
    totalBytes += byteLen;

    if (file.language === 'json') {
      try {
        JSON.parse(file.content);
      } catch (err) {
        issues.push({
          id: `json-syntax-${path}`,
          code: 'SYNTAX_INVALID_JSON',
          severity: 'error',
          file: path,
          message: `JSON syntax error in ${path}: ${err instanceof Error ? err.message : 'Invalid JSON'}`,
        });
      }
    }

    if (file.language === 'javascript' || file.language === 'typescript') {
      // Static security scan
      for (const pattern of UNSAFE_PATTERNS) {
        if (pattern.re.test(file.content)) {
          issues.push({
            id: `${pattern.code}-${path}`,
            code: pattern.code,
            severity: pattern.severity,
            file: path,
            message: pattern.message,
          });
        }
      }

      // Scan implied SDK permissions
      const implied = scanSourceForImpliedPermissions(file.content);
      for (const p of implied) {
        detectedPermsSet.add(p);
        if (!declaredPerms.has(p)) {
          issues.push({
            id: `undeclared-perm-${p}-${path}`,
            code: 'PERM_UNDECLARED_API',
            severity: 'error',
            file: path,
            message: `Code calls API requiring permission "${p}", which is not declared in manifest.permissions.`,
          });
        }
      }

      // Detect external https:// media/CSS resource loading without network.request permission
      if (!declaredPerms.has('network.request')) {
        if (
          /<(?:img|video|audio|source|iframe|link)\b[^>]*\b(?:src|href)\s*=\s*['"](?:https:|\/\/)/i.test(file.content) ||
          /\burl\s*\(\s*['"]?(?:https:|\/\/)/i.test(file.content)
        ) {
          issues.push({
            id: `undeclared-network-media-${path}`,
            code: 'PERM_UNDECLARED_NETWORK_RESOURCE',
            severity: 'error',
            file: path,
            message:
              'External https:// image, media, or CSS url() resource detected without "network.request" permission in manifest.permissions.',
          });
        }
      }
    }

    if (file.language === 'css' && !declaredPerms.has('network.request')) {
      if (
        /\burl\s*\(\s*['"]?(?:https:|\/\/)/i.test(file.content) ||
        /@import\s+(?:url\s*\(\s*)?['"]?(?:https:|\/\/)/i.test(file.content)
      ) {
        issues.push({
          id: `undeclared-network-css-${path}`,
          code: 'PERM_UNDECLARED_NETWORK_RESOURCE',
          severity: 'error',
          file: path,
          message:
            'External https:// CSS url() or @import detected without "network.request" permission in manifest.permissions.',
        });
      }
    }
  }

  // Check widget behavior nodes and data sources for undeclared permissions
  if (project.manifest.kind === 'widget' && project.visualWidget) {
    const behaviorPermMap: Partial<Record<string, ExtensionPermissionId>> = {
      'action.apiRequest': 'network.request',
      'action.emitEvent': 'widget.connect',
      'event.onWidgetEvent': 'widget.connect',
      'action.showNotification': 'notification.show',
    };
    for (const bn of project.visualWidget.behavior?.nodes || []) {
      const req = behaviorPermMap[bn.kind];
      if (req) {
        detectedPermsSet.add(req);
        if (!declaredPerms.has(req)) {
          issues.push({
            id: `behavior-perm-${bn.id}-${req}`,
            code: 'PERM_UNDECLARED_BEHAVIOR',
            severity: 'error',
            file: 'visual-widget.json',
            message: `Behavior node "${bn.title}" requires permission "${req}" in manifest.permissions.`,
          });
        }
      }
    }
    for (const ds of project.visualWidget.dataSources || []) {
      if (ds.kind === 'http') {
        detectedPermsSet.add('network.request');
        if (!declaredPerms.has('network.request')) {
          issues.push({
            id: `ds-perm-${ds.id}`,
            code: 'PERM_UNDECLARED_DATASOURCE',
            severity: 'error',
            file: 'visual-widget.json',
            message: `HTTP Data Source "${ds.name}" requires permission "network.request" in manifest.permissions.`,
          });
        }
      }
    }
    if ((project.visualWidget.states || []).some((s) => s.persisted)) {
      detectedPermsSet.add('storage.read');
      detectedPermsSet.add('storage.write');
    }
    if (!declaredPerms.has('network.request')) {
      const scanNodesForRemoteMedia = (nodes: typeof project.visualWidget.nodes) => {
        for (const n of nodes || []) {
          if (
            (n.type === 'image' || n.type === 'video') &&
            typeof n.props?.src === 'string' &&
            /^(?:https:|\/\/)/i.test(n.props.src.trim())
          ) {
            detectedPermsSet.add('network.request');
            issues.push({
              id: `media-perm-${n.id}`,
              code: 'PERM_UNDECLARED_NETWORK_RESOURCE',
              severity: 'error',
              file: 'visual-widget.json',
              message: `Component "${n.label}" loads an external https:// URL without "network.request" permission in manifest.permissions.`,
            });
          }
          if (n.children?.length) scanNodesForRemoteMedia(n.children);
        }
      };
      scanNodesForRemoteMedia(project.visualWidget.nodes);
    }
  }

  // Also check workflow nodes for undeclared permissions
  if (project.manifest.kind === 'plugin' && project.pluginWorkflow) {
    const nodePermMap: Partial<Record<string, ExtensionPermissionId>> = {
      'api.get-editor-content': 'editor.read',
      'api.get-active-file': 'file.read',
      'api.get-project-info': 'file.read',
      'api.read-file': 'file.read',
      'api.write-file': 'file.write',
      'api.execute-code': 'execution.run',
      'api.show-notification': 'notification.show',
      'network.http-request': 'network.request',
      'output.notification': 'notification.show',
      'output.widget-update': 'widget.connect',
    };
    for (const node of project.pluginWorkflow.nodes) {
      const req = nodePermMap[node.kind];
      if (req) {
        detectedPermsSet.add(req);
        if (!declaredPerms.has(req)) {
          issues.push({
            id: `workflow-perm-${node.id}-${req}`,
            code: 'PERM_UNDECLARED_NODE',
            severity: 'error',
            file: 'plugin-workflow.json',
            message: `Workflow node "${node.title}" requires permission "${req}" in manifest.permissions.`,
          });
        }
      }
    }
  }

  if (totalBytes > 4 * 1024 * 1024) {
    issues.push({
      id: 'pkg-size-limit',
      code: 'PACKAGE_OVERSIZE',
      severity: 'error',
      message: `Package size (${Math.round(totalBytes / 1024)} KB) exceeds 4 MB limit.`,
    });
  }

  // Dependency verification
  if (installedMap) {
    const depCheck = resolveExtensionDependencies(project.manifest, installedMap);
    for (const m of depCheck.missing) {
      issues.push({
        id: `dep-missing-${m.id}`,
        code: 'DEP_MISSING',
        severity: 'error',
        file: 'manifest.json',
        message: `Missing required dependency "${m.id}" (${m.requiredRange}).`,
      });
    }
    for (const inc of depCheck.incompatible) {
      issues.push({
        id: `dep-incompat-${inc.id}`,
        code: 'DEP_INCOMPATIBLE',
        severity: 'error',
        file: 'manifest.json',
        message: `Dependency "${inc.id}" version ${inc.installedVersion} does not satisfy ${inc.requiredRange}.`,
      });
    }
    for (const cycle of depCheck.cycles) {
      issues.push({
        id: `dep-cycle-${cycle.join('-')}`,
        code: 'DEP_CYCLE',
        severity: 'critical',
        file: 'manifest.json',
        message: `Circular dependency detected: ${cycle.join(' -> ')}.`,
      });
    }
  }

  // Unused declared permissions warning
  for (const decl of declaredPerms) {
    if (project.manifest.kind !== 'theme' && !detectedPermsSet.has(decl) && decl !== 'widget.register') {
      issues.push({
        id: `unused-perm-${decl}`,
        code: 'PERM_UNUSED',
        severity: 'warning',
        file: 'manifest.json',
        message: `Permission "${decl}" is declared in manifest but not detected in entry code (least-privilege recommendation).`,
      });
    }
  }

  if (issues.length === 0) {
    issues.push({
      id: 'all-passed',
      code: 'VALIDATION_PASSED',
      severity: 'passed',
      message: 'All manifest, file structure, permission, and sandbox security checks passed.',
    });
  }

  let overallStatus: ValidationSeverity = 'passed';
  for (const issue of issues) {
    if (issue.severity === 'critical') {
      overallStatus = 'critical';
      break;
    }
    if (issue.severity === 'error') {
      overallStatus = 'error';
    } else if (issue.severity === 'warning' && overallStatus === 'passed') {
      overallStatus = 'warning';
    }
  }

  const hasBlocking = overallStatus === 'critical' || overallStatus === 'error';

  return {
    extensionId: project.manifest.id || 'unknown',
    checkedAt: Date.now(),
    overallStatus,
    canInstall: !hasBlocking,
    canPublish: !hasBlocking && Boolean(project.manifest.description?.trim()),
    packageSizeBytes: totalBytes,
    issues,
    detectedPermissions: Array.from(detectedPermsSet),
  };
}

export function validateSingleEntryFileSyntax(file: ExtensionFileEntry): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (file.language === 'json') {
    try {
      JSON.parse(file.content);
    } catch (err) {
      issues.push({
        id: `json-${file.path}`,
        code: 'SYNTAX_JSON',
        severity: 'error',
        file: file.path,
        message: err instanceof Error ? err.message : 'Invalid JSON',
      });
    }
  } else if (file.language === 'javascript' || file.language === 'typescript') {
    for (const pattern of UNSAFE_PATTERNS) {
      if (pattern.re.test(file.content)) {
        issues.push({
          id: `${pattern.code}-${file.path}`,
          code: pattern.code,
          severity: pattern.severity,
          file: file.path,
          message: pattern.message,
        });
      }
    }
  }
  return issues;
}
