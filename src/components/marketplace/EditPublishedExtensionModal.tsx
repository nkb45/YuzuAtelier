import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Save, Trash2, X } from 'lucide-react';
import {
  deletePublishedExtension,
  formatPublishedExtensionError,
  type HydratedPublishedExtension,
  setPublishedExtensionStatus,
  updatePublishedExtensionMetadata,
} from '../../services/extensionStoreService';
import { ExtensionIcon, normalizeSafeIconUrl, SELECTABLE_ICONS } from '../IconResolver';
import { AnimatedModal } from '../ui/AnimatedOverlay';

interface EditPublishedExtensionModalProps {
  open: boolean;
  extension: HydratedPublishedExtension | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onDeleted: (extensionId: string, message: string) => void;
  onNotice: (kind: 'ok' | 'err', message: string) => void;
}

export function EditPublishedExtensionModal({
  open,
  extension,
  onClose,
  onSaved,
  onDeleted,
  onNotice,
}: EditPublishedExtensionModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [longDescription, setLongDescription] = useState('');
  const [icon, setIcon] = useState('Boxes');
  const [iconUrl, setIconUrl] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [tagsText, setTagsText] = useState('');
  const [changelog, setChangelog] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!extension || !open) return;
    setDisplayName(extension.displayName || extension.name || '');
    setDescription(extension.description || '');
    setLongDescription(extension.longDescription || '');
    setIcon(extension.icon || 'Boxes');
    setIconUrl(extension.iconUrl || '');
    setCategory(extension.category || 'Utilities');
    setTagsText((extension.tags || []).join(', '));
    setChangelog(extension.changelog || '');
    setConfirmDelete(false);
  }, [extension, open]);

  if (!extension) return null;

  const trimmedIconUrl = iconUrl.trim();
  const iconUrlInvalid = Boolean(trimmedIconUrl) && !normalizeSafeIconUrl(trimmedIconUrl);
  const isBusy = isSaving || isToggling || isDeleting;
  const isPublished = extension.status === 'published';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (iconUrlInvalid) {
      onNotice('err', 'Icon URLは https:// から始まる500文字以下のURL（空白なし）にしてください。');
      return;
    }
    if (!displayName.trim()) {
      onNotice('err', '表示名を入力してください。');
      return;
    }
    setIsSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);
      await updatePublishedExtensionMetadata(extension, {
        displayName,
        description,
        longDescription,
        icon,
        iconUrl: trimmedIconUrl,
        category,
        tags,
        changelog,
      });
      onSaved(`「${displayName.trim()}」の公開情報を更新しました。`);
      onClose();
    } catch (err) {
      onNotice('err', formatPublishedExtensionError(err, '公開情報の更新に失敗しました。'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    setIsToggling(true);
    const nextStatus = isPublished ? 'unpublished' : 'published';
    try {
      await setPublishedExtensionStatus(extension.id, nextStatus);
      onSaved(
        nextStatus === 'published'
          ? `「${extension.displayName}」を再公開しました。`
          : `「${extension.displayName}」の公開を取り消しました（非公開）。`
      );
      onClose();
    } catch (err) {
      onNotice('err', formatPublishedExtensionError(err, '公開状態の更新に失敗しました。'));
    } finally {
      setIsToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setIsDeleting(true);
    try {
      await deletePublishedExtension(extension.id);
      onDeleted(extension.id, `「${extension.displayName}」をマーケットプレイスから削除しました。`);
      onClose();
    } catch (err) {
      onNotice('err', formatPublishedExtensionError(err, '削除に失敗しました。'));
      setConfirmDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AnimatedModal
      open={open}
      onClose={() => {
        if (!isBusy) onClose();
      }}
      panelClassName="w-full max-w-xl"
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        className="flex flex-col max-h-[88vh] border overflow-hidden"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface-alt)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 border flex items-center justify-center shrink-0 overflow-hidden"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <ExtensionIcon
                name={icon || 'Boxes'}
                iconUrl={trimmedIconUrl && !iconUrlInvalid ? trimmedIconUrl : undefined}
                alt={displayName || extension.displayName}
                className="w-5 h-5"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">Edit Published Listing</div>
              <div className="text-[11px] font-mono truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                {extension.extensionId} · v{extension.version} · {extension.status}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 border cursor-pointer disabled:opacity-50"
            style={{
              borderColor: 'var(--yuzu-hairline)',
              backgroundColor: 'var(--yuzu-surface)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5 text-xs flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-medium">Display Name (max 64)</span>
              <input
                type="text"
                maxLength={64}
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-2.5 py-1.5 border"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Category (max 48)</span>
              <input
                type="text"
                maxLength={48}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Utilities"
                className="w-full px-2.5 py-1.5 border"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-medium">Short Description (max 240)</span>
            <input
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Marketplace card summary..."
              className="w-full px-2.5 py-1.5 border"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-medium">Fallback Icon</span>
              <select
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-full px-2.5 py-1.5 border"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                {SELECTABLE_ICONS.map((iconName) => (
                  <option key={iconName} value={iconName}>
                    {iconName}
                  </option>
                ))}
                {!SELECTABLE_ICONS.includes(icon) && icon && <option value={icon}>{icon}</option>}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Icon Image URL (https://)</span>
              <input
                type="url"
                value={iconUrl}
                onChange={(e) => setIconUrl(e.target.value)}
                placeholder="https://example.com/icon.png"
                className="w-full px-2.5 py-1.5 border"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: iconUrlInvalid ? 'var(--yuzu-red)' : 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              />
            </label>
          </div>
          {iconUrlInvalid && (
            <p className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
              https:// から始まる500文字以下のURL（空白なし）を入力してください。
            </p>
          )}

          <label className="block space-y-1">
            <span className="font-medium">Tags (comma-separated, up to 8)</span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="utility, cpp, theme"
              className="w-full px-2.5 py-1.5 border"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium">Full Description / README (max 8000)</span>
            <textarea
              rows={5}
              maxLength={8000}
              value={longDescription}
              onChange={(e) => setLongDescription(e.target.value)}
              className="w-full px-2.5 py-2 border font-mono text-[11px]"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium">Changelog (max 1000)</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
              className="w-full px-2.5 py-1.5 border"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </label>
        </div>

        <div
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface-alt)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleToggleStatus()}
              className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              {isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isToggling ? 'Updating...' : isPublished ? 'Unpublish' : 'Re-Publish'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleDelete()}
              className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: confirmDelete ? 'var(--yuzu-red)' : 'var(--yuzu-red-soft)',
                borderColor: 'var(--yuzu-red)',
                color: confirmDelete ? '#ffffff' : 'var(--yuzu-red)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDeleting ? 'Deleting...' : confirmDelete ? 'Confirm Delete' : 'Delete'}</span>
            </button>
            {confirmDelete && !isDeleting && (
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1.5 text-xs underline cursor-pointer"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                Cancel
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="px-3 py-1.5 text-xs border cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy || iconUrlInvalid || !displayName.trim()}
              className="px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--yuzu-accent)',
                color: 'var(--yuzu-accent-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </form>
    </AnimatedModal>
  );
}
