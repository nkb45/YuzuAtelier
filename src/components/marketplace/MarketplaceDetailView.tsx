import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Blocks,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileArchive,
  Flag,
  GitCompare,
  Heart,
  Link2,
  Maximize2,
  Palette,
  Play,
  Power,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { getDefaultPortsForWidgetType } from '../../data/connectionCatalog';
import { BUILTIN_COMMUNITY_THEMES } from '../../data/themes';
import { getPermissionDescriptor } from '../../extensions/permissions';
import { compareSemver } from '../../extensions/semver';
import type {
  ExtensionPermissionId,
  ExtensionPermissionRecord,
  ExtensionVersionRecord,
  InstalledExtensionRecord,
} from '../../extensions/types';
import {
  hasUserLikedPublishedExtension,
  type PublishedExtensionVersionSnapshot,
} from '../../services/extensionStoreService';
import { hasUserLikedPublishedTheme } from '../../services/themeStoreService';
import {
  deleteMarketplaceReview,
  fetchReviewsForTarget,
  MarketplaceReviewDoc,
  submitMarketplaceReview,
} from '../../services/marketplaceService';
import type { ThemeDefinition } from '../../types';
import { serializeThemeExportJson } from '../../utils/themeUtils';
import { ExtensionIcon } from '../IconResolver';
import { CustomWidgetPanelReplica, WidgetPanelReplica } from '../WidgetPanelPreview';
import { AnimatedModal } from '../ui/AnimatedOverlay';
import {
  buildCustomWidgetExtensionFromDef,
  getRelatedMarketplaceItems,
  inspectExtensionPreflight,
  MarketplaceItem,
} from './marketplaceModel';
import {
  AuthorInline,
  CodePreviewBlock,
  formatKindLabel,
  formatTrustLabel,
  MiniIdePreview,
  SafeExtensionSandboxPreview,
  StarRatingInline,
  UnifiedItemCard,
} from './marketplaceShared';

interface MarketplaceDetailViewProps {
  item: MarketplaceItem;
  catalog: MarketplaceItem[];
  installedExtensions: InstalledExtensionRecord[];
  localPermissions: ExtensionPermissionRecord | null;
  localVersions: ExtensionVersionRecord[];
  remoteVersions: PublishedExtensionVersionSnapshot[];
  activeThemeDef: ThemeDefinition;
  currentUser: User | null;
  currentUserHandle?: string;
  isAdmin: boolean;
  verifiedAdminUids?: ReadonlySet<string>;
  isBusy: boolean;
  isComparing: boolean;
  compareFull: boolean;
  backLabel: string;
  onBack: () => void;
  onSelectItem: (item: MarketplaceItem) => void;
  onPrimaryAction: (item: MarketplaceItem) => void;
  onUninstallItem: (item: MarketplaceItem) => void;
  onToggleEnableExtension: (ext: InstalledExtensionRecord, nextEnabled: boolean) => void;
  onUpdateExtensionPermissions: (extensionId: string, nextGranted: ExtensionPermissionId[]) => void;
  onRollbackExtension: (extensionId: string, targetVersion: string) => void;
  onDownloadZip: (item: MarketplaceItem) => void;
  onRegisterCustomWidgetAsExtension: (item: MarketplaceItem) => void;
  onForkToDeveloperHub: (item: MarketplaceItem) => void;
  onToggleFavorite: (item: MarketplaceItem) => void;
  onToggleCompare: (item: MarketplaceItem) => void;
  onToggleLikeStoreItem: (item: MarketplaceItem) => void;
  onPreviewTheme: (theme: ThemeDefinition) => void;
  onPublishCustomTheme?: (theme: ThemeDefinition) => void;
  onPublishInstalledExtension?: (item: MarketplaceItem) => void;
  onEditPublishedExtension?: (item: MarketplaceItem) => void;
  onDeleteCustomTheme?: (themeId: string) => void;
  onDeleteCommunityTheme?: (themeId: string) => void;
  onDeleteCustomWidgetDef?: (defId: string) => void;
  onDeleteDevProject?: (projectId: string, title: string) => void;
  onAdminToggleFeatured: (publishedDocId: string, nextFeatured: boolean) => void;
  onAdminDeletePublishedExtension?: (publishedDocId: string, displayName: string) => void;
  onOpenReportModal: (target: {
    targetKind: MarketplaceItem['targetKind'] | 'review';
    targetId: string;
    targetTitle: string;
  }) => void;
  onOpenCreatorProfile: (uidOrHandle: string, fallbackName?: string) => void;
  onReviewsChanged: () => void;
  onNotice: (kind: 'ok' | 'err' | 'warn', message: string) => void;
}

type DetailSectionTab = 'overview' | 'permissions' | 'versions' | 'reviews';

export function MarketplaceDetailView({
  item,
  catalog,
  installedExtensions,
  localPermissions,
  localVersions,
  remoteVersions,
  activeThemeDef,
  currentUser,
  currentUserHandle,
  isAdmin,
  verifiedAdminUids,
  isBusy,
  isComparing,
  compareFull,
  backLabel,
  onBack,
  onSelectItem,
  onPrimaryAction,
  onUninstallItem,
  onToggleEnableExtension,
  onUpdateExtensionPermissions,
  onRollbackExtension,
  onDownloadZip,
  onRegisterCustomWidgetAsExtension,
  onForkToDeveloperHub,
  onToggleFavorite,
  onToggleCompare,
  onToggleLikeStoreItem,
  onPreviewTheme,
  onPublishCustomTheme,
  onPublishInstalledExtension,
  onEditPublishedExtension,
  onDeleteCustomTheme,
  onDeleteCommunityTheme,
  onDeleteCustomWidgetDef,
  onDeleteDevProject,
  onAdminToggleFeatured,
  onAdminDeletePublishedExtension,
  onOpenReportModal,
  onOpenCreatorProfile,
  onReviewsChanged,
  onNotice,
}: MarketplaceDetailViewProps) {
  const [section, setSection] = useState<DetailSectionTab>('overview');
  const [reviews, setReviews] = useState<MarketplaceReviewDoc[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewSort, setReviewSort] = useState<'newest' | 'highest' | 'lowest'>('newest');
  const [draftRating, setDraftRating] = useState<number>(5);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftComment, setDraftComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const lastLightboxImageRef = useRef<string | null>(null);
  if (lightboxImage) lastLightboxImageRef.current = lightboxImage;
  const displayLightboxImage = lightboxImage ?? lastLightboxImageRef.current;
  const [customPreviewMode, setCustomPreviewMode] = useState<'replica' | 'sandbox'>('replica');
  const [hasLiked, setHasLiked] = useState(false);
  const [confirmAdminDelete, setConfirmAdminDelete] = useState(false);
  const [confirmLocalDelete, setConfirmLocalDelete] = useState<'community-theme' | 'dev-project' | null>(null);

  const isBuiltinCommunityTheme = useMemo(
    () => Boolean(item.themeDef && BUILTIN_COMMUNITY_THEMES.some((b) => b.id === item.themeDef!.id)),
    [item.themeDef]
  );

  const isLikeable = Boolean(
    item.publishedExtension || (item.themeDef?.origin === 'community' && item.themeDef.authorUid)
  );

  useEffect(() => {
    setSection('overview');
    setConfirmAdminDelete(false);
    setConfirmLocalDelete(null);
  }, [item.uid]);

  useEffect(() => {
    let active = true;
    if (!currentUser || !isLikeable) {
      setHasLiked(false);
      return;
    }
    const checkPromise = item.publishedExtension
      ? hasUserLikedPublishedExtension(item.publishedExtension.id, currentUser.uid)
      : item.themeDef
      ? hasUserLikedPublishedTheme(item.themeDef.id, currentUser.uid).catch(() => false)
      : Promise.resolve(false);
    void checkPromise.then((liked) => {
      if (active) setHasLiked(liked);
    });
    return () => {
      active = false;
    };
  }, [currentUser, isLikeable, item.publishedExtension?.id, item.themeDef?.id]);

  useEffect(() => {
    let active = true;
    setLoadingReviews(true);
    void fetchReviewsForTarget(item.targetKind, item.targetId)
      .then((list) => {
        if (!active) return;
        setReviews(list);
        const mine = currentUser ? list.find((r) => r.authorUid === currentUser.uid) : null;
        if (mine) {
          setDraftRating(mine.rating);
          setDraftTitle(mine.title);
          setDraftComment(mine.comment);
        } else {
          setDraftRating(5);
          setDraftTitle('');
          setDraftComment('');
        }
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [item.targetKind, item.targetId, currentUser]);

  const preflight = useMemo(
    () => inspectExtensionPreflight(item, installedExtensions),
    [item, installedExtensions]
  );

  const relatedItems = useMemo(
    () => getRelatedMarketplaceItems(item, catalog, 4),
    [item, catalog]
  );

  const syntheticSandboxExt = useMemo<InstalledExtensionRecord | null>(() => {
    if (item.installedExtension) return item.installedExtension;
    if (item.publishedExtension && item.publishedExtension.kind === 'widget') {
      const p = item.publishedExtension;
      return {
        id: p.extensionId,
        kind: 'widget',
        manifest: p.manifest,
        files: p.filesMap,
        visualWidget: p.visualWidget,
        enabled: true,
        source: 'marketplace',
        installedVersion: p.version,
        installedAt: Date.now(),
        updatedAt: Date.now(),
      };
    }
    if (item.officialPackage && item.officialPackage.kind === 'widget') {
      const o = item.officialPackage;
      return {
        id: o.extensionId,
        kind: 'widget',
        manifest: o.manifest,
        files: o.files,
        visualWidget: o.visualWidget,
        enabled: true,
        source: 'local-dev',
        installedVersion: o.manifest.version,
        installedAt: Date.now(),
        updatedAt: Date.now(),
      };
    }
    if (item.devProject && item.devProject.kind === 'widget') {
      const d = item.devProject;
      return {
        id: d.manifest.id,
        kind: 'widget',
        manifest: d.manifest,
        files: d.files,
        visualWidget: d.visualWidget,
        enabled: true,
        source: 'local-dev',
        installedVersion: d.manifest.version,
        installedAt: d.createdAt,
        updatedAt: d.updatedAt,
      };
    }
    if (item.customWidgetDef) {
      const built = buildCustomWidgetExtensionFromDef(item.customWidgetDef);
      return {
        id: built.manifest.id,
        kind: 'widget',
        manifest: built.manifest,
        files: built.files,
        visualWidget: built.visualWidget,
        enabled: true,
        source: 'local-dev',
        installedVersion: '1.0.0',
        installedAt: Date.now(),
        updatedAt: Date.now(),
      };
    }
    return null;
  }, [item]);

  const builtinPorts = useMemo(
    () => (item.builtinWidget ? getDefaultPortsForWidgetType(item.builtinWidget.type) : []),
    [item.builtinWidget]
  );

  const screenshots = useMemo(() => {
    const raw =
      item.publishedExtension?.manifest.screenshots ||
      item.installedExtension?.manifest.screenshots ||
      item.devProject?.manifest.screenshots ||
      [];
    return raw.filter((url) => typeof url === 'string' && /^https:\/\/.+$/i.test(url.trim()));
  }, [item]);

  const sortedReviews = useMemo(() => {
    const list = [...reviews];
    if (reviewSort === 'highest') {
      list.sort((a, b) => b.rating - a.rating || b.updatedAt.localeCompare(a.updatedAt));
    } else if (reviewSort === 'lowest') {
      list.sort((a, b) => a.rating - b.rating || b.updatedAt.localeCompare(a.updatedAt));
    } else {
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return list;
  }, [reviews, reviewSort]);

  const liveAvgRating = useMemo(() => {
    if (reviews.length === 0) return item.averageRating;
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return Math.round((sum / reviews.length) * 10) / 10;
  }, [reviews, item.averageRating]);

  const liveReviewCount = reviews.length > 0 ? reviews.length : item.reviewCount;

  const grantedPermSet = useMemo(() => {
    if (localPermissions) return new Set(localPermissions.granted);
    return new Set(item.permissions);
  }, [localPermissions, item.permissions]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onNotice('warn', 'Sign in first to post a review.');
      return;
    }
    setSubmittingReview(true);
    try {
      const saved = await submitMarketplaceReview(
        {
          targetKind: item.targetKind,
          targetId: item.targetId,
          rating: draftRating,
          title: draftTitle,
          comment: draftComment,
          targetVersion: item.version,
          authorHandle: currentUserHandle,
        },
        currentUser
      );
      setReviews((prev) => {
        const exists = prev.some((r) => r.id === saved.id);
        return exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
      });
      onReviewsChanged();
      onNotice('ok', 'Review saved.');
    } catch (err: unknown) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to save review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await deleteMarketplaceReview(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setDraftTitle('');
      setDraftComment('');
      onReviewsChanged();
      onNotice('ok', 'Review deleted.');
    } catch (err: unknown) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to delete review.');
    }
  };

  const handleCopyDeepLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'marketplace');
      url.searchParams.set('ext', item.targetId);
      await navigator.clipboard.writeText(url.toString());
      onNotice('ok', 'Shareable Marketplace link copied to clipboard.');
    } catch {
      onNotice('warn', 'Could not copy link automatically.');
    }
  };

  const primaryBtnLabel = (() => {
    if (isBusy) return 'Working...';
    if (item.targetKind === 'theme') return item.isActiveTheme ? 'Active Theme' : 'Apply Theme';
    if (item.targetKind === 'widget' && item.isOfficial) return 'Add Widget to Workspace';
    if (item.customWidgetDef) return 'Add Widget to Workspace';
    if (item.hasUpdate) return `Update to v${item.latestVersion}`;
    if (item.isInstalled) {
      return item.targetKind === 'plugin' ? 'Run Plugin Command' : 'Add Widget to Workspace';
    }
    return 'Install Package';
  })();

  const isExtensionPackage = Boolean(
    item.publishedExtension ||
      item.officialPackage ||
      item.installedExtension ||
      item.devProject
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline cursor-pointer"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {item.publishedExtension &&
            currentUser &&
            item.publishedExtension.authorUid === currentUser.uid &&
            onEditPublishedExtension && (
              <button
                type="button"
                onClick={() => onEditPublishedExtension(item)}
                className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Listing</span>
              </button>
            )}
          {isAdmin && item.publishedExtension && (
            <>
              <button
                type="button"
                onClick={() =>
                  onAdminToggleFeatured(item.publishedExtension!.id, !item.publishedExtension!.featured)
                }
                title="Highlight this item in Discover Hero and recommendation rankings (Admin only)"
                className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: item.featured ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                  borderColor: item.featured ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: item.featured ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{item.featured ? 'Unfeature (Admin)' : 'Feature (Admin)'}</span>
              </button>
              {onAdminDeletePublishedExtension && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmAdminDelete) {
                      setConfirmAdminDelete(true);
                      return;
                    }
                    setConfirmAdminDelete(false);
                    onAdminDeletePublishedExtension(
                      item.publishedExtension!.id,
                      item.publishedExtension!.displayName
                    );
                  }}
                  className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: confirmAdminDelete ? 'var(--yuzu-red)' : 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-red)',
                    color: confirmAdminDelete ? '#ffffff' : 'var(--yuzu-red)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmAdminDelete ? 'Confirm Delete' : 'Delete (Admin)'}</span>
                </button>
              )}
              {confirmAdminDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmAdminDelete(false)}
                  className="px-1.5 py-1 text-[11px] underline cursor-pointer"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  Cancel
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => onToggleCompare(item)}
            disabled={!isComparing && compareFull}
            className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: isComparing ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
              borderColor: isComparing ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              color: isComparing ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>{isComparing ? 'Comparing' : 'Compare'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite(item)}
            className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: item.isFavorited ? 'var(--yuzu-red)' : 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <Heart
              className="w-3.5 h-3.5"
              style={item.isFavorited ? { fill: 'var(--yuzu-red)' } : undefined}
            />
            <span>{item.isFavorited ? 'Favorited' : 'Favorite'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyDeepLink()}
            className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
          {!item.isOfficial && (
            <button
              type="button"
              onClick={() =>
                onOpenReportModal({
                  targetKind: item.targetKind,
                  targetId: item.targetId,
                  targetTitle: item.title,
                })
              }
              className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          )}
        </div>
      </div>

      {/* Product Header Card */}
      <section
        className="yuzu-atelier-hero border p-7 sm:p-8"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          backgroundImage: `radial-gradient(ellipse 65% 110% at 92% 0%, color-mix(in srgb, ${item.themeDef?.colors.accent || 'var(--yuzu-accent)'} 10%, transparent) 0%, transparent 65%)`,
          borderColor: 'var(--yuzu-hairline)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="flex items-start gap-4.5 min-w-0">
            <div
              className="w-15 h-15 border flex items-center justify-center shrink-0 overflow-hidden"
              style={{
                backgroundColor:
                  item.isOfficial || item.featured
                    ? 'var(--yuzu-accent-soft)'
                    : 'var(--yuzu-surface-alt)',
                borderColor:
                  item.isOfficial || item.featured
                    ? 'color-mix(in srgb, var(--yuzu-accent) 30%, var(--yuzu-hairline))'
                    : 'var(--yuzu-hairline)',
                color:
                  item.isOfficial || item.featured
                    ? 'var(--yuzu-accent)'
                    : 'var(--yuzu-text)',
                boxShadow: '0 10px 22px -16px rgba(0, 0, 0, 0.3)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              {item.themeDef ? (
                <Palette className="w-7 h-7" style={{ color: item.themeDef.colors.accent }} />
              ) : (
                <ExtensionIcon name={item.icon} iconUrl={item.iconUrl} alt={item.title} className="w-7 h-7" />
              )}
            </div>

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.02em]" style={{ color: 'var(--yuzu-text)' }}>
                  {item.title}
                </h1>
                <span className="text-xs font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  {formatKindLabel(item.targetKind)} · v{item.version}
                </span>
              </div>

              <p className="text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--yuzu-text-muted)' }}>
                {item.description}
              </p>

              <div
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-1 tabular-nums"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                <AuthorInline
                  author={item.author}
                  authorUid={item.authorUid}
                  authorHandle={item.authorHandle}
                  authorPhotoUrl={item.authorPhotoUrl}
                  isVerifiedAdmin={item.trustTier === 'verified-admin'}
                  onOpenCreatorProfile={onOpenCreatorProfile}
                />
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} />
                  <span>{formatTrustLabel(item)}</span>
                </span>
                <StarRatingInline averageRating={liveAvgRating} reviewCount={liveReviewCount} />
                {item.installCount > 0 && <span>{item.installCount} installs</span>}
                {item.likeCount > 0 && <span>{item.likeCount} likes</span>}
                <span>Updated {item.updatedAt}</span>
              </div>
            </div>
          </div>

          {/* Primary & Secondary Action Column */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy || item.isActiveTheme || !preflight.compatible}
                onClick={() => onPrimaryAction(item)}
                className="px-4 py-2 text-xs font-semibold border cursor-pointer disabled:opacity-55 inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: item.isActiveTheme ? 'var(--yuzu-surface-alt)' : 'var(--yuzu-accent)',
                  borderColor: item.isActiveTheme ? 'var(--yuzu-hairline)' : 'var(--yuzu-accent)',
                  color: item.isActiveTheme ? 'var(--yuzu-text)' : 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                {item.isActiveTheme ? (
                  <Check className="w-3.5 h-3.5" />
                ) : item.targetKind === 'plugin' && item.isInstalled ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{primaryBtnLabel}</span>
              </button>

              {item.themeDef && !item.isActiveTheme && (
                <button
                  type="button"
                  onClick={() => onPreviewTheme(item.themeDef!)}
                  className="px-3 py-2 text-xs font-medium border cursor-pointer inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Live Preview</span>
                </button>
              )}

              {isLikeable && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleLikeStoreItem(item);
                    if (currentUser && currentUser.emailVerified) {
                      setHasLiked((prev) => !prev);
                    }
                  }}
                  title={hasLiked ? 'Remove public like' : 'Like this item (public counter)'}
                  aria-pressed={hasLiked}
                  className="px-3.5 py-2 text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5 tabular-nums transition-colors"
                  style={{
                    backgroundColor: hasLiked ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface-alt)',
                    borderColor: hasLiked ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    color: hasLiked ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <ThumbsUp
                    className="w-3.5 h-3.5"
                    style={hasLiked ? { fill: 'var(--yuzu-accent)' } : undefined}
                    aria-hidden="true"
                  />
                  <span>{hasLiked ? 'Liked' : 'Like'} ({item.likeCount})</span>
                </button>
              )}
            </div>

            {/* Management Secondary Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              {item.customWidgetDef && !item.installedExtension && (
                <button
                  type="button"
                  onClick={() => onRegisterCustomWidgetAsExtension(item)}
                  className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <Blocks className="w-3.5 h-3.5" />
                  <span>Register as Extension</span>
                </button>
              )}
              {item.installedExtension && (
                <>
                  {onPublishInstalledExtension &&
                    (item.installedExtension.source === 'zip-import' ||
                      item.installedExtension.source === 'local-dev') &&
                    (!item.publishedExtension ||
                      (currentUser && item.publishedExtension.authorUid === currentUser.uid)) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onPublishInstalledExtension(item)}
                        className="px-2.5 py-1.5 text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                        style={{
                          backgroundColor: 'var(--yuzu-accent-soft)',
                          borderColor: 'var(--yuzu-accent)',
                          color: 'var(--yuzu-accent-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{item.publishedExtension ? 'Publish Update' : 'Publish to Marketplace'}</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() =>
                      onToggleEnableExtension(item.installedExtension!, !item.installedExtension!.enabled)
                    }
                    className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: item.installedExtension.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-text-muted)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{item.installedExtension.enabled ? 'Enabled' : 'Disabled'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUninstallItem(item)}
                    className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-red)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Uninstall</span>
                  </button>
                </>
              )}
              {isExtensionPackage && (
                <>
                  <button
                    type="button"
                    onClick={() => onDownloadZip(item)}
                    className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <FileArchive className="w-3.5 h-3.5" />
                    <span>.zip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onForkToDeveloperHub(item)}
                    className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Remix in Studio</span>
                  </button>
                </>
              )}
              {item.themeDef && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const json = serializeThemeExportJson(item.themeDef!);
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${item.themeDef!.id}.yuzu-theme.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  {item.themeDef.origin === 'custom' && !isExtensionPackage && onPublishCustomTheme && currentUser && (
                    <button
                      type="button"
                      onClick={() => onPublishCustomTheme(item.themeDef!)}
                      className="px-2.5 py-1.5 text-xs border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        color: 'var(--yuzu-accent-text)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      Publish to Store
                    </button>
                  )}
                  {item.themeDef.origin === 'custom' && !isExtensionPackage && onDeleteCustomTheme && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomTheme(item.themeDef!.id)}
                      className="px-2.5 py-1.5 text-xs border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        color: 'var(--yuzu-red)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      Delete Theme
                    </button>
                  )}
                  {item.themeDef.origin === 'community' &&
                    !isBuiltinCommunityTheme &&
                    !item.publishedExtension &&
                    !item.installedExtension &&
                    onDeleteCommunityTheme &&
                    (confirmLocalDelete === 'community-theme' ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmLocalDelete(null);
                            onDeleteCommunityTheme(item.themeDef!.id);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--yuzu-red)',
                            borderColor: 'var(--yuzu-red)',
                            color: '#FFFFFF',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLocalDelete(null)}
                          className="px-2 py-1.5 text-xs border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--yuzu-surface-alt)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text-muted)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmLocalDelete('community-theme')}
                        className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--yuzu-surface-alt)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-red)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Local Theme</span>
                      </button>
                    ))}
                </>
              )}
              {item.devProject &&
                onDeleteDevProject &&
                (confirmLocalDelete === 'dev-project' ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmLocalDelete(null);
                        onDeleteDevProject(item.devProject!.id, item.title);
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--yuzu-red)',
                        borderColor: 'var(--yuzu-red)',
                        color: '#FFFFFF',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLocalDelete(null)}
                      className="px-2 py-1.5 text-xs border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        color: 'var(--yuzu-text-muted)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLocalDelete('dev-project')}
                    className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-red)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Draft</span>
                  </button>
                ))}
              {item.customWidgetDef && onDeleteCustomWidgetDef && (
                <button
                  type="button"
                  onClick={() => onDeleteCustomWidgetDef(item.customWidgetDef!.id)}
                  className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-red)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Custom Widget</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Preview Stage */}
      {item.themeDef ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <MiniIdePreview colors={item.themeDef.colors} height="h-52" />
          </div>
          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            <CodePreviewBlock colors={item.themeDef.colors} />
            <div className="grid grid-cols-7 gap-1.5" aria-label="Theme color palette">
              {[
                ['BG', item.themeDef.colors.background],
                ['Surface', item.themeDef.colors.surface],
                ['Border', item.themeDef.colors.border],
                ['Accent', item.themeDef.colors.accent],
                ['Keyword', item.themeDef.colors.syntaxKeyword],
                ['String', item.themeDef.colors.syntaxString],
                ['Green', item.themeDef.colors.green],
              ].map(([label, hex]) => (
                <div
                  key={label}
                  className="border p-1 text-center"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                  title={`${label}: ${hex}`}
                >
                  <div className="h-5 w-full border mb-1" style={{ backgroundColor: hex, borderColor: 'var(--yuzu-hairline)' }} />
                  <div className="text-[9px] truncate" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    {label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : item.builtinWidget ? (
        <section
          className="border p-4 space-y-3"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
              Workspace Panel Preview
            </span>
            <span className="tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
              Default Grid: {item.builtinWidget.defaultColSpan}×{item.builtinWidget.defaultRowSpan}
            </span>
          </div>
          <div className="max-w-lg">
            <WidgetPanelReplica item={item.builtinWidget} height={190} />
          </div>
        </section>
      ) : item.customWidgetDef && syntheticSandboxExt ? (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
              Custom Widget Interactive Preview
            </span>
            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setCustomPreviewMode('replica')}
                className="px-2.5 py-1 border cursor-pointer"
                style={{
                  backgroundColor:
                    customPreviewMode === 'replica' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                  borderColor:
                    customPreviewMode === 'replica' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                Workspace Replica
              </button>
              <button
                type="button"
                onClick={() => setCustomPreviewMode('sandbox')}
                className="px-2.5 py-1 border cursor-pointer"
                style={{
                  backgroundColor:
                    customPreviewMode === 'sandbox' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                  borderColor:
                    customPreviewMode === 'sandbox' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                Sandbox Preview
              </button>
            </div>
          </div>
          {customPreviewMode === 'replica' ? (
            <div className="max-w-lg">
              <CustomWidgetPanelReplica def={item.customWidgetDef} height={190} />
            </div>
          ) : (
            <SafeExtensionSandboxPreview
              extension={syntheticSandboxExt}
              themeDef={activeThemeDef}
              onNotice={onNotice}
            />
          )}
        </section>
      ) : syntheticSandboxExt && (item.targetKind === 'widget' || item.targetKind === 'custom-widget') ? (
        <SafeExtensionSandboxPreview
          extension={syntheticSandboxExt}
          themeDef={activeThemeDef}
          onNotice={onNotice}
        />
      ) : null}

      {/* Screenshot Gallery if provided */}
      {screenshots.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
            Screenshots
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {screenshots.map((url, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setLightboxImage(url)}
                className="relative border overflow-hidden group cursor-pointer"
                style={{
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <img
                  src={url}
                  alt={`${item.title} screenshot ${idx + 1}`}
                  className="w-full h-28 object-cover"
                  referrerPolicy="no-referrer"
                />
                <span
                  className="absolute bottom-1.5 right-1.5 p-1 border opacity-85 group-hover:opacity-100"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <Maximize2 className="w-3 h-3" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Detail Tabs */}
      <div
        className="flex items-center gap-1 border-b overflow-x-auto"
        style={{ borderColor: 'var(--yuzu-hairline)' }}
        role="tablist"
      >
        {([
          { id: 'overview' as const, label: 'Overview & Specs' },
          {
            id: 'permissions' as const,
            label: `Permissions & Security (${item.permissions.length})`,
          },
          { id: 'versions' as const, label: 'Versions & Compatibility' },
          { id: 'reviews' as const, label: `Reviews (${liveReviewCount})` },
        ] as const).map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className="px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 cursor-pointer"
              style={{
                borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                color: active ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Section Content */}
      {section === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div
            className="lg:col-span-8 border p-5 space-y-4"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              borderRadius: 'var(--yuzu-card-radius)',
            }}
          >
            <h2 className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
              About {item.title}
            </h2>
            <div
              className="text-xs leading-relaxed whitespace-pre-wrap"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              {item.longDescription || item.description}
            </div>

            {item.builtinWidget && builtinPorts.length > 0 && (
              <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <h3 className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                  Connection Ports
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {builtinPorts.map((port) => (
                    <div
                      key={port.portId}
                      className="border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <div className="font-semibold flex items-center justify-between">
                        <span style={{ color: 'var(--yuzu-text)' }}>{port.name}</span>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          {port.direction} · {port.dataType}
                        </span>
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {port.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside
            className="lg:col-span-4 border p-5 space-y-4 h-fit"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              borderRadius: 'var(--yuzu-card-radius)',
            }}
          >
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                Key Capabilities
              </h3>
              <ul className="space-y-1.5 text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                {item.capabilities.map((cap, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--yuzu-green)' }} />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t space-y-1.5 text-xs tabular-nums" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <div className="flex justify-between">
                <span style={{ color: 'var(--yuzu-text-subtle)' }}>Category</span>
                <span style={{ color: 'var(--yuzu-text)' }}>{item.category}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--yuzu-text-subtle)' }}>Version</span>
                <span style={{ color: 'var(--yuzu-text)' }}>v{item.version}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--yuzu-text-subtle)' }}>Host Range</span>
                <span style={{ color: 'var(--yuzu-text)' }}>{item.yuzuVersion}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--yuzu-text-subtle)' }}>SDK</span>
                <span style={{ color: 'var(--yuzu-text)' }}>v{item.sdkVersion}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--yuzu-text-subtle)' }}>Updated</span>
                <span style={{ color: 'var(--yuzu-text)' }}>{item.updatedAt}</span>
              </div>
            </div>

            {item.tags.length > 0 && (
              <div className="pt-3 border-t space-y-1.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  Tags
                </div>
                <div className="text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {item.tags.map((t) => `#${t}`).join(' · ')}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {section === 'permissions' && (
        <div
          className="border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Sandbox Permissions &amp; Dependency Security
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                All Marketplace packages run inside capability-restricted sandboxes. Permissions are strictly enforced by the host bridge.
              </p>
            </div>
            <span
              className="text-xs font-semibold shrink-0"
              style={{ color: preflight.canInstall ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}
            >
              {preflight.canInstall ? 'Checks Passed' : 'Attention Needed'}
            </span>
          </div>

          {preflight.permissions.length === 0 ? (
            <p className="text-xs py-2" style={{ color: 'var(--yuzu-text-muted)' }}>
              No special sandbox permissions required.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {preflight.permissions.map((perm) => {
                const granted = grantedPermSet.has(perm.id);
                return (
                  <div
                    key={perm.id}
                    className="border p-3 flex items-start justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-semibold flex items-center gap-2">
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
                          {perm.risk} risk
                        </span>
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {perm.description}
                      </p>
                    </div>
                    {item.installedExtension && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = new Set(grantedPermSet);
                          if (granted) next.delete(perm.id);
                          else next.add(perm.id);
                          onUpdateExtensionPermissions(item.installedExtension!.id, Array.from(next));
                        }}
                        className="px-2 py-1 text-[11px] font-medium border cursor-pointer shrink-0"
                        style={{
                          backgroundColor: granted ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                          borderColor: granted ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                          color: granted ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text-muted)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        {granted ? 'Granted' : 'Denied'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {Object.keys(item.dependencies).length > 0 && (
            <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <h3 className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Required Extension Dependencies
              </h3>
              <div className="space-y-1 text-xs">
                {Object.entries(item.dependencies).map(([depId, range]) => {
                  const missing = preflight.missingDependencies.some((d) => d.id === depId);
                  const incompat = preflight.incompatibleDependencies.find((d) => d.id === depId);
                  return (
                    <div
                      key={depId}
                      className="flex items-center justify-between border px-3 py-1.5"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <span className="font-mono">{depId} ({range})</span>
                      <span
                        style={{
                          color: missing || incompat ? 'var(--yuzu-red)' : 'var(--yuzu-green)',
                        }}
                      >
                        {missing
                          ? 'Missing'
                          : incompat
                          ? `Incompatible (installed v${incompat.installedVersion})`
                          : 'Satisfied'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'versions' && (
        <div
          className="border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
              Compatibility &amp; Release History
            </h2>
            <p className="text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
              Target Host: {item.yuzuVersion} · Extension SDK: v{item.sdkVersion}
            </p>
          </div>

          {!preflight.compatible && (
            <div
              className="border p-3 text-xs flex items-start gap-2"
              style={{
                borderColor: 'var(--yuzu-red)',
                color: 'var(--yuzu-red)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{preflight.errors.join(' ')}</div>
            </div>
          )}

          {item.changelog && (
            <div
              className="border p-3 text-xs space-y-1"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <div className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Latest Release Notes (v{item.latestVersion})
              </div>
              <p className="whitespace-pre-wrap" style={{ color: 'var(--yuzu-text-muted)' }}>
                {item.changelog}
              </p>
            </div>
          )}

          {(remoteVersions.length > 0 || localVersions.length > 0) && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Version Snapshots
              </h3>
              <div className="space-y-1.5">
                {(remoteVersions.length > 0 ? remoteVersions : localVersions).map((ver) => {
                  const isCurrent = item.installedVersion === ver.version;
                  const canRollback =
                    Boolean(item.installedExtension) &&
                    !isCurrent &&
                    localVersions.some((lv) => lv.version === ver.version) &&
                    compareSemver(ver.version, item.installedVersion || '0.0.0') !== 0;
                  return (
                    <div
                      key={ver.id}
                      className="border px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                          v{ver.version} {isCurrent ? '· Installed' : ''}
                        </div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {ver.changelog || 'Release snapshot'}
                        </div>
                      </div>
                      {canRollback && item.installedExtension && (
                        <button
                          type="button"
                          onClick={() => onRollbackExtension(item.installedExtension!.id, ver.version)}
                          className="px-2.5 py-1 border inline-flex items-center gap-1 cursor-pointer shrink-0"
                          style={{
                            backgroundColor: 'var(--yuzu-surface)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Review Summary + Write Form */}
          <div className="lg:col-span-5 space-y-4">
            <div
              className="border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-card-radius)',
              }}
            >
              <div className="flex items-baseline justify-between">
                <div className="text-3xl font-bold tabular-nums" style={{ color: 'var(--yuzu-text)' }}>
                  {liveReviewCount > 0 ? liveAvgRating.toFixed(1) : '—'}
                </div>
                <div className="text-xs tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {liveReviewCount} {liveReviewCount === 1 ? 'review' : 'reviews'}
                </div>
              </div>
              <div className="space-y-1">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const cnt = reviews.filter((r) => r.rating === star).length;
                  const pct = reviews.length > 0 ? Math.round((cnt / reviews.length) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-2 text-[11px] tabular-nums">
                      <span className="w-5 text-right" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {star}★
                      </span>
                      <div className="flex-1 h-2 border overflow-hidden" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface-alt)' }}>
                        <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--yuzu-accent)' }} />
                      </div>
                      <span className="w-6 text-right" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        {cnt}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={(e) => void handleSubmitReview(e)}
              className="border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-card-radius)',
              }}
            >
              <h3 className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                {currentUser ? 'Write or Update Your Review' : 'Sign in to Leave a Review'}
              </h3>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!currentUser}
                    onClick={() => setDraftRating(s)}
                    className="p-1 cursor-pointer disabled:opacity-40"
                    aria-label={`Rate ${s} stars`}
                  >
                    <Star
                      className="w-5 h-5"
                      style={{
                        color: s <= draftRating ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)',
                        fill: s <= draftRating ? 'var(--yuzu-accent)' : 'transparent',
                      }}
                    />
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                disabled={!currentUser}
                maxLength={100}
                placeholder="Review headline (optional)"
                className="w-full px-3 py-1.5 text-xs border"
                style={{
                  backgroundColor: 'var(--yuzu-surface-alt)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              />
              <textarea
                value={draftComment}
                onChange={(e) => setDraftComment(e.target.value)}
                disabled={!currentUser}
                maxLength={1500}
                rows={3}
                placeholder={
                  currentUser
                    ? 'Share how this item helps your C++ workflow...'
                    : 'Verify your account email and sign in to post reviews.'
                }
                className="w-full px-3 py-2 text-xs border resize-y"
                style={{
                  backgroundColor: 'var(--yuzu-surface-alt)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              />
              <button
                type="submit"
                disabled={!currentUser || submittingReview || !draftComment.trim()}
                className="px-3.5 py-1.5 text-xs font-semibold border cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--yuzu-accent)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                {submittingReview ? 'Saving...' : 'Submit Review'}
              </button>
            </form>
          </div>

          {/* Review Feed */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Community Reviews
              </h3>
              <select
                aria-label="Sort reviews"
                value={reviewSort}
                onChange={(e) => setReviewSort(e.target.value as 'newest' | 'highest' | 'lowest')}
                className="px-2.5 py-1 text-xs border"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <option value="newest">Most Recent</option>
                <option value="highest">Highest Rated</option>
                <option value="lowest">Lowest Rated</option>
              </select>
            </div>

            {loadingReviews ? (
              <div className="border p-6 text-xs text-center" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                Loading reviews...
              </div>
            ) : sortedReviews.length === 0 ? (
              <div
                className="border p-6 text-xs text-center"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                  borderRadius: 'var(--yuzu-card-radius)',
                }}
              >
                No reviews yet for {item.title}. Be the first to review it!
              </div>
            ) : (
              sortedReviews.map((rev) => {
                const isMine = Boolean(currentUser && currentUser.uid === rev.authorUid);
                return (
                  <article
                    key={rev.id}
                    className="border p-4 space-y-2"
                    style={{
                      backgroundColor: 'var(--yuzu-surface)',
                      borderColor: 'var(--yuzu-hairline)',
                      borderRadius: 'var(--yuzu-card-radius)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--yuzu-accent-text)' }}>
                            {'★'.repeat(rev.rating)}
                            <span style={{ opacity: 0.3 }}>{'★'.repeat(5 - rev.rating)}</span>
                          </span>
                          {rev.title && (
                            <span className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                              {rev.title}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          <AuthorInline
                            author={rev.authorName}
                            authorUid={rev.authorUid}
                            authorHandle={rev.authorHandle}
                            authorPhotoUrl={rev.authorPhotoUrl}
                            isVerifiedAdmin={Boolean(verifiedAdminUids?.has(rev.authorUid))}
                            onOpenCreatorProfile={onOpenCreatorProfile}
                          />
                          <span>· {rev.updatedAt.slice(0, 10)}</span>
                          {rev.targetVersion && <span>· v{rev.targetVersion}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(rev.id)}
                            className="p-1 border cursor-pointer"
                            style={{
                              borderColor: 'var(--yuzu-hairline)',
                              color: 'var(--yuzu-red)',
                              borderRadius: 'var(--yuzu-control-radius)',
                            }}
                            title="Delete your review"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenReportModal({
                              targetKind: 'review',
                              targetId: rev.id,
                              targetTitle: `Review by ${rev.authorName}`,
                            })
                          }
                          className="p-1 border cursor-pointer"
                          style={{
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text-subtle)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                          title="Report review"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {rev.comment}
                    </p>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Related Extensions Shelf */}
      {relatedItems.length > 0 && (
        <section className="space-y-3 pt-4 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
            Related &amp; Similar
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {relatedItems.map((rel) => (
              <UnifiedItemCard
                key={rel.uid}
                item={rel}
                isBusy={isBusy}
                isComparing={false}
                compareFull={compareFull}
                onSelect={onSelectItem}
                onPrimaryAction={onPrimaryAction}
                onToggleFavorite={onToggleFavorite}
                onToggleLikeStoreItem={onToggleLikeStoreItem}
                onToggleCompare={onToggleCompare}
                onPreviewTheme={onPreviewTheme}
                onOpenCreatorProfile={onOpenCreatorProfile}
              />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal for Screenshot Zoom */}
      <AnimatedModal
        open={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        ariaLabel="Screenshot preview"
        backdropClassName="backdrop-blur-xs"
        backdropStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.8)' }}
        panelClassName="relative max-w-4xl w-full"
      >
        <button
          type="button"
          onClick={() => setLightboxImage(null)}
          className="absolute -top-10 right-0 p-1.5 border text-white cursor-pointer"
          style={{ borderColor: 'rgba(255,255,255,0.25)', borderRadius: 'var(--yuzu-control-radius)' }}
          aria-label="Close screenshot preview"
        >
          <X className="w-4 h-4" />
        </button>
        {displayLightboxImage && (
          <img
            src={displayLightboxImage}
            alt="Screenshot preview"
            className="w-full max-h-[82vh] object-contain border"
            style={{ borderColor: 'var(--yuzu-hairline)' }}
            referrerPolicy="no-referrer"
          />
        )}
      </AnimatedModal>
    </div>
  );
}
