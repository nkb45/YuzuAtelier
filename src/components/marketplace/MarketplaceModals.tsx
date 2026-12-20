import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  CheckCircle2,
  Flag,
  GitCompare,
  Loader2,
  Palette,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ExtensionPermissionId, InstalledExtensionRecord } from '../../extensions/types';
import {
  MarketplaceReportReason,
  MarketplaceReportTargetKind,
  submitMarketplaceReport,
} from '../../services/marketplaceService';
import type { CustomWidgetDefinition, ThemeDefinition } from '../../types';
import { validateThemeDefinition } from '../../utils/themeUtils';
import { ExtensionIcon } from '../IconResolver';
import { inspectExtensionPreflight, MarketplaceItem } from './marketplaceModel';
import { formatKindLabel, formatTrustLabel, MiniIdePreview, StarRatingInline } from './marketplaceShared';

export function MarketplaceInstallModal({
  item,
  installedExtensions,
  isInstalling,
  installError,
  onConfirmInstall,
  onClose,
}: {
  item: MarketplaceItem;
  installedExtensions: InstalledExtensionRecord[];
  isInstalling: boolean;
  installError: string | null;
  onConfirmInstall: (grantedPermissions: ExtensionPermissionId[]) => void;
  onClose: () => void;
}) {
  const preflight = inspectExtensionPreflight(item, installedExtensions);
  const [selectedPerms, setSelectedPerms] = useState<Set<ExtensionPermissionId>>(
    () => new Set(item.permissions)
  );

  useEffect(() => {
    setSelectedPerms(new Set(item.permissions));
  }, [item]);

  const togglePerm = (permId: ExtensionPermissionId) => {
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(permId)) next.delete(permId);
      else next.add(permId);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
      onClick={() => !isInstalling && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Install ${item.title}`}
    >
      <div
        className="w-full max-w-lg border overflow-hidden flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-6 h-6 shrink-0 flex items-center justify-center overflow-hidden rounded-[var(--yuzu-control-radius)]">
              <ExtensionIcon name={item.icon} iconUrl={item.iconUrl} alt={item.title} className="w-4 h-4 shrink-0" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate" style={{ color: 'var(--yuzu-text)' }}>
                {item.hasUpdate ? `Update ${item.title}` : `Install ${item.title}`}
              </h2>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                {formatKindLabel(item.targetKind)} · v{item.latestVersion} · {formatTrustLabel(item)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isInstalling}
            onClick={onClose}
            className="p-1 cursor-pointer disabled:opacity-40"
            style={{ color: 'var(--yuzu-text-muted)' }}
            aria-label="Close install dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Compatibility & Dependency Check */}
          <div
            className="border p-3 text-xs space-y-1.5"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: preflight.canInstall ? 'var(--yuzu-hairline)' : 'var(--yuzu-red)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <div className="font-semibold flex items-center gap-1.5">
              {preflight.canInstall ? (
                <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-red)' }} />
              )}
              <span style={{ color: 'var(--yuzu-text)' }}>
                {preflight.canInstall
                  ? 'Compatibility & Dependency Checks Passed'
                  : 'Pre-Install Verification Failed'}
              </span>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
              Target Host: {item.yuzuVersion} · SDK v{item.sdkVersion}
            </div>
            {preflight.errors.map((err, idx) => (
              <div key={idx} className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                • {err}
              </div>
            ))}
            {preflight.missingDependencies.map((dep) => (
              <div key={dep.id} className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                • Missing dependency: {dep.id} ({dep.requiredRange}) — install it first.
              </div>
            ))}
            {preflight.incompatibleDependencies.map((dep) => (
              <div key={dep.id} className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                • Dependency {dep.id} requires {dep.requiredRange} (installed v{dep.installedVersion}).
              </div>
            ))}
          </div>

          {/* Permissions Checklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--yuzu-text)' }}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Requested Sandbox Permissions ({preflight.permissions.length})</span>
              </span>
              {preflight.permissions.length > 0 && (
                <span className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  Uncheck optional permissions to restrict
                </span>
              )}
            </div>

            {preflight.permissions.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                No extra host permissions requested.
              </p>
            ) : (
              <div className="space-y-1.5">
                {preflight.permissions.map((perm) => {
                  const checked = selectedPerms.has(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className="border p-2.5 flex items-start gap-2.5 cursor-pointer text-xs"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isInstalling}
                        onChange={() => togglePerm(perm.id)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium flex items-center justify-between gap-2">
                          <span style={{ color: 'var(--yuzu-text)' }}>{perm.label}</span>
                          <span
                            className="text-[10px] uppercase"
                            style={{
                              color:
                                perm.risk === 'high'
                                  ? 'var(--yuzu-red)'
                                  : perm.risk === 'medium'
                                  ? 'var(--yuzu-accent-text)'
                                  : 'var(--yuzu-green)',
                            }}
                          >
                            {perm.risk}
                          </span>
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {perm.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {installError && (
            <div
              className="border p-3 text-xs space-y-1"
              style={{
                borderColor: 'var(--yuzu-red)',
                color: 'var(--yuzu-red)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <div className="font-semibold">Installation Failed</div>
              <div>{installError}</div>
              <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                Verify dependencies are installed and no manifest/sandbox conflicts exist, then retry.
              </div>
            </div>
          )}
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-end gap-2"
          style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            disabled={isInstalling}
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium border cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isInstalling || !preflight.canInstall}
            onClick={() => onConfirmInstall(Array.from(selectedPerms))}
            className="px-4 py-1.5 text-xs font-semibold border cursor-pointer disabled:opacity-45 inline-flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--yuzu-accent)',
              borderColor: 'var(--yuzu-accent)',
              color: '#111827',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            {isInstalling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isInstalling
                ? 'Installing...'
                : item.hasUpdate
                ? `Confirm Update v${item.latestVersion}`
                : 'Confirm & Install'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function MarketplaceCompareTray({
  items,
  onOpenCompare,
  onRemoveItem,
  onClearAll,
}: {
  items: MarketplaceItem[];
  onOpenCompare: () => void;
  onRemoveItem: (uid: string) => void;
  onClearAll: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
      style={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-accent)',
        borderRadius: 'var(--yuzu-card-radius)',
        boxShadow: 'var(--yuzu-shadow)',
      }}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="text-xs font-semibold inline-flex items-center gap-1.5 shrink-0" style={{ color: 'var(--yuzu-text)' }}>
          <GitCompare className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent-text)' }} />
          <span className="tabular-nums">Compare ({items.length}/4):</span>
        </span>
        {items.map((it) => (
          <span
            key={it.uid}
            className="inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] max-w-[160px]"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <span className="truncate">{it.title}</span>
            <button
              type="button"
              onClick={() => onRemoveItem(it.uid)}
              className="cursor-pointer opacity-70 hover:opacity-100"
              aria-label={`Remove ${it.title} from compare`}
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onClearAll}
          className="px-2.5 py-1 text-xs border cursor-pointer"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderColor: 'var(--yuzu-hairline)',
            color: 'var(--yuzu-text-muted)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          Clear
        </button>
        <button
          type="button"
          disabled={items.length < 2}
          onClick={onOpenCompare}
          className="px-3 py-1 text-xs font-semibold border cursor-pointer disabled:opacity-45"
          style={{
            backgroundColor: 'var(--yuzu-accent)',
            borderColor: 'var(--yuzu-accent)',
            color: '#111827',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          Compare Now
        </button>
      </div>
    </div>
  );
}

export function MarketplaceCompareModal({
  items,
  onClose,
  onSelectItem,
  onPrimaryAction,
}: {
  items: MarketplaceItem[];
  onClose: () => void;
  onSelectItem: (item: MarketplaceItem) => void;
  onPrimaryAction: (item: MarketplaceItem) => void;
}) {
  const rows: Array<{ label: string; render: (item: MarketplaceItem) => React.ReactNode }> = [
    { label: 'Type', render: (it) => formatKindLabel(it.targetKind) },
    { label: 'Provenance', render: (it) => formatTrustLabel(it) },
    { label: 'Author', render: (it) => it.author },
    { label: 'Version', render: (it) => <span className="font-mono">v{it.version}</span> },
    {
      label: 'Compatibility',
      render: (it) => (
        <span style={{ color: it.compatibility.compatible ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}>
          {it.compatibility.compatible ? `Compatible (${it.yuzuVersion})` : 'Incompatible'}
        </span>
      ),
    },
    {
      label: 'Rating',
      render: (it) => (
        <StarRatingInline averageRating={it.averageRating} reviewCount={it.reviewCount} compact />
      ),
    },
    {
      label: 'Likes / Installs',
      render: (it) => (
        <span className="tabular-nums">
          {it.likeCount > 0 || it.installCount > 0
            ? `${it.likeCount} likes · ${it.installCount} installs`
            : '—'}
        </span>
      ),
    },
    {
      label: 'Permissions',
      render: (it) =>
        it.permissions.length > 0 ? `${it.permissions.length} (${it.permissions.join(', ')})` : 'None',
    },
    {
      label: 'Dependencies',
      render: (it) =>
        Object.keys(it.dependencies).length > 0
          ? Object.entries(it.dependencies)
              .map(([k, v]) => `${k} ${v}`)
              .join(', ')
          : '—',
    },
    {
      label: 'Capabilities',
      render: (it) => (
        <ul className="space-y-0.5 text-[11px]">
          {it.capabilities.slice(0, 3).map((c, idx) => (
            <li key={idx}>• {c}</li>
          ))}
        </ul>
      ),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.68)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Compare Marketplace Items"
    >
      <div
        className="w-full max-w-5xl border overflow-hidden flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4" style={{ color: 'var(--yuzu-accent-text)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--yuzu-text)' }}>
              Side-by-Side Comparison ({items.length})
            </h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer" style={{ color: 'var(--yuzu-text-muted)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-auto flex-1">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
                <th
                  className="text-left p-3 border-b border-r w-36 font-semibold"
                  style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
                >
                  Attribute
                </th>
                {items.map((it) => (
                  <th
                    key={it.uid}
                    className="text-left p-3 border-b border-r min-w-[180px] align-top"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectItem(it);
                      }}
                      className="font-bold text-sm hover:underline text-left cursor-pointer"
                      style={{ color: 'var(--yuzu-text)' }}
                    >
                      {it.title}
                    </button>
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => onPrimaryAction(it)}
                        className="px-2.5 py-1 text-[11px] font-semibold border cursor-pointer"
                        style={{
                          backgroundColor: 'var(--yuzu-accent)',
                          borderColor: 'var(--yuzu-accent)',
                          color: '#111827',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        {it.targetKind === 'theme'
                          ? it.isActiveTheme
                            ? 'Active'
                            : 'Apply'
                          : it.isInstalled
                          ? it.targetKind === 'plugin'
                            ? 'Run'
                            : 'Add to IDE'
                          : 'Install'}
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td
                    className="p-3 border-b border-r font-medium align-top"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text-subtle)',
                    }}
                  >
                    {row.label}
                  </td>
                  {items.map((it) => (
                    <td
                      key={it.uid}
                      className="p-3 border-b border-r align-top"
                      style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text)' }}
                    >
                      {row.render(it)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function MarketplaceReportModal({
  target,
  currentUser,
  onClose,
  onNotice,
}: {
  target: {
    targetKind: MarketplaceReportTargetKind;
    targetId: string;
    targetTitle: string;
  };
  currentUser: User | null;
  onClose: () => void;
  onNotice: (kind: 'ok' | 'err' | 'warn', message: string) => void;
}) {
  const [reason, setReason] = useState<MarketplaceReportReason>('broken');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onNotice('warn', 'Sign in with a verified account to submit a report.');
      return;
    }
    setSubmitting(true);
    try {
      await submitMarketplaceReport(
        {
          targetKind: target.targetKind,
          targetId: target.targetId,
          targetTitle: target.targetTitle,
          reason,
          details,
        },
        currentUser
      );
      onNotice('ok', 'Report submitted safely to Marketplace moderators.');
      onClose();
    } catch (err: unknown) {
      onNotice('err', err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Report Marketplace Listing"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md border overflow-hidden"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--yuzu-text)' }}>
            <Flag className="w-4 h-4" style={{ color: 'var(--yuzu-red)' }} />
            <span>Report Issue</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div>
            <div style={{ color: 'var(--yuzu-text-subtle)' }}>Reporting</div>
            <div className="font-semibold mt-0.5" style={{ color: 'var(--yuzu-text)' }}>
              {target.targetTitle}
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-medium block" style={{ color: 'var(--yuzu-text)' }}>
              Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as MarketplaceReportReason)}
              className="w-full px-3 py-1.5 border"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <option value="broken">Broken functionality / crashes</option>
              <option value="security">Suspicious or unsafe behavior</option>
              <option value="spam">Spam or misleading description</option>
              <option value="copyright">Copyright or attribution issue</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium block" style={{ color: 'var(--yuzu-text)' }}>
              Details
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              maxLength={600}
              required
              placeholder="Describe what happened or include reproduction steps..."
              className="w-full px-3 py-2 border resize-y"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </div>
        </div>

        <div
          className="px-4 py-3 border-t flex justify-end gap-2"
          style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !currentUser || !details.trim()}
            className="px-3.5 py-1.5 text-xs font-semibold border cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: 'var(--yuzu-red)',
              borderColor: 'var(--yuzu-red)',
              color: '#ffffff',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function MarketplaceThemeImportModal({
  onImportTheme,
  onClose,
}: {
  onImportTheme: (theme: ThemeDefinition) => void;
  onClose: () => void;
}) {
  const [rawJson, setRawJson] = useState('');
  const validation = rawJson.trim()
    ? (() => {
        try {
          return validateThemeDefinition(JSON.parse(rawJson));
        } catch (err: unknown) {
          return {
            valid: false as const,
            error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
          };
        }
      })()
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Import Theme JSON"
    >
      <div
        className="w-full max-w-lg border overflow-hidden"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--yuzu-text)' }}>
            <Palette className="w-4 h-4" />
            <span>Import YuzuCode Theme JSON</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <label
            className="border border-dashed px-3 py-2 flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Choose .json theme file or paste below</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setRawJson(String(reader.result || ''));
                reader.readAsText(file);
              }}
            />
          </label>
          <textarea
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            rows={6}
            placeholder='{"name": "My Theme", "tone": "dark", "colors": { ... }}'
            className="w-full p-2.5 border font-mono text-[11px]"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          />
          {validation && !validation.valid && (
            <div style={{ color: 'var(--yuzu-red)' }}>{validation.error}</div>
          )}
          {validation && validation.valid && (
            <MiniIdePreview colors={validation.theme.colors} height="h-24" />
          )}
        </div>

        <div
          className="px-4 py-3 border-t flex justify-end gap-2"
          style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!validation || !validation.valid}
            onClick={() => {
              if (validation?.valid) {
                onImportTheme(validation.theme);
                onClose();
              }
            }}
            className="px-3.5 py-1.5 text-xs font-semibold border cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: 'var(--yuzu-accent)',
              borderColor: 'var(--yuzu-accent)',
              color: '#111827',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            Import Theme
          </button>
        </div>
      </div>
    </div>
  );
}

export function MarketplaceQuickCustomWidgetModal({
  onCreateCustomWidget,
  onOpenWidgetStudio,
  onClose,
}: {
  onCreateCustomWidget: (
    def: Omit<CustomWidgetDefinition, 'id'>,
    alsoInstallAsExtension: boolean
  ) => Promise<void> | void;
  onOpenWidgetStudio: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<CustomWidgetDefinition['template']>('note');
  const [defaultContent, setDefaultContent] = useState('');
  const [checklistText, setChecklistText] = useState('Read constraints\nHandle edge cases\nCheck long long');
  const [alsoRegisterExtension, setAlsoRegisterExtension] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const normalizedChecklist = checklistText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((line) => (/^\[[ xX]\]/.test(line) ? line : `[ ] ${line}`))
        .join('\n');

      await onCreateCustomWidget(
        {
          name: name.trim().slice(0, 48),
          description: description.trim().slice(0, 160),
          category: 'Utilities',
          icon: template === 'checklist' ? 'CheckSquare' : template === 'snippet-pad' ? 'Code2' : 'StickyNote',
          template,
          defaultContent: template === 'checklist' ? normalizedChecklist : defaultContent,
          defaultColSpan: 1,
          defaultRowSpan: 1,
        },
        alsoRegisterExtension
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create Custom Widget"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg border overflow-hidden"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--yuzu-text)' }}>
            <Blocks className="w-4 h-4" />
            <span>Create Custom Widget</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-medium block" style={{ color: 'var(--yuzu-text)' }}>
                Widget Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g., Contest Checklist"
                className="w-full px-3 py-1.5 border"
                style={{
                  backgroundColor: 'var(--yuzu-surface-alt)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium block" style={{ color: 'var(--yuzu-text)' }}>
                Template
              </label>
              <select
                value={template}
                onChange={(e) => setTemplate(e.target.value as CustomWidgetDefinition['template'])}
                className="w-full px-3 py-1.5 border"
                style={{
                  backgroundColor: 'var(--yuzu-surface-alt)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <option value="note">Scratchpad Note</option>
                <option value="checklist">Interactive Checklist</option>
                <option value="snippet-pad">Code Snippet Pad</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-medium block" style={{ color: 'var(--yuzu-text)' }}>
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary shown in Marketplace and Widget Store"
              className="w-full px-3 py-1.5 border"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium block" style={{ color: 'var(--yuzu-text)' }}>
              {template === 'checklist' ? 'Initial Checklist Lines (one per line)' : 'Initial Content'}
            </label>
            <textarea
              value={template === 'checklist' ? checklistText : defaultContent}
              onChange={(e) =>
                template === 'checklist'
                  ? setChecklistText(e.target.value)
                  : setDefaultContent(e.target.value)
              }
              rows={3}
              className="w-full px-3 py-2 border font-mono text-[11px]"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </div>

          <label className="flex items-start gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={alsoRegisterExtension}
              onChange={(e) => setAlsoRegisterExtension(e.target.checked)}
              className="mt-0.5"
            />
            <span style={{ color: 'var(--yuzu-text-muted)' }}>
              Also validate &amp; install into Extension Library (enables Sandbox Preview, `.zip` export, and full permissions controls).
            </span>
          </label>
        </div>

        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenWidgetStudio();
            }}
            className="text-xs underline cursor-pointer"
            style={{ color: 'var(--yuzu-accent-text)' }}
          >
            Need full Visual/Code builder? Open Widget Studio
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs border cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="px-3.5 py-1.5 text-xs font-semibold border cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: 'var(--yuzu-accent)',
                borderColor: 'var(--yuzu-accent)',
                color: '#111827',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              {saving ? 'Creating...' : 'Create Widget'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
