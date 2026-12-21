import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  Check,
  Copy,
  Inbox,
  Lock,
  Package,
  Palette,
  PauseCircle,
  PlayCircle,
  Plus,
  Power,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AccountDeleteOptions,
  AdminAccountRecord,
  AdminContentItem,
  checkClientAdminAccess,
  deleteAccountDataAdmin,
  deleteContentAdmin,
  listAllAccountsAdmin,
  listAllModerationContentAdmin,
  ModerationContentKind,
  restoreAccountAdmin,
  setContentStatusAdmin,
  suspendAccountAdmin,
} from '../services/adminModerationService';
import {
  AiAccessConfigDoc,
  AiAccessRequestDoc,
  AiAllowedUserDoc,
  AiServerOverview,
  fetchAiAccessConfig,
  fetchServerAiOverview,
  listAiAccessRequests,
  listAiAllowedUsers,
  removeAiAllowedUser,
  reviewAiAccessRequest,
  saveAiAccessConfig,
  toggleAiAllowedUser,
  upsertAiAllowedUser,
} from '../services/aiAdminService';
import { Button, EmptyState, LoadingIndicator, Notification } from './ui';
import { AnimatedModal } from './ui/AnimatedOverlay';

export interface AiAdminModalProps {
  open: boolean;
  onClose: () => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
  onUpdated?: () => void;
}

type AdminTab = 'content' | 'accounts' | 'users' | 'requests' | 'limits';
type ContentKindFilter = 'all' | ModerationContentKind;
type ContentStatusFilter = 'all' | 'published' | 'unpublished';
type AccountStatusFilter = 'all' | 'active' | 'suspended' | 'deleted';

type ConfirmModalState =
  | { type: 'delete-content'; item: AdminContentItem }
  | { type: 'suspend-account'; account: AdminAccountRecord }
  | { type: 'delete-account'; account: AdminAccountRecord };

function formatErr(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  if (err.message.startsWith('{')) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // ignore
    }
  }
  return err.message;
}

function getKindMeta(kind: ModerationContentKind): { label: string; icon: React.ReactNode } {
  switch (kind) {
    case 'widget':
      return { label: 'ウィジェット', icon: <Package className="w-3 h-3" aria-hidden="true" /> };
    case 'plugin':
      return { label: 'プラグイン', icon: <Puzzle className="w-3 h-3" aria-hidden="true" /> };
    case 'theme':
      return { label: 'テーマ', icon: <Palette className="w-3 h-3" aria-hidden="true" /> };
    case 'legacy-theme':
      return { label: '旧テーマストア', icon: <Palette className="w-3 h-3" aria-hidden="true" /> };
  }
}

export function AiAdminModal({ open, onClose, onNotice, onUpdated }: AiAdminModalProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('content');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deniedMsg, setDeniedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [firestoreHintMsg, setFirestoreHintMsg] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const [overview, setOverview] = useState<AiServerOverview | null>(null);
  const [config, setConfig] = useState<AiAccessConfigDoc>({
    id: 'global',
    aiEnabled: true,
    flashliteDailyLimit: 100,
    gemmaDailyLimit: 500,
    globalFlashliteDailyLimit: 0,
    globalGemmaDailyLimit: 0,
    updatedByUid: '',
  });
  const [allowedUsers, setAllowedUsers] = useState<AiAllowedUserDoc[]>([]);
  const [requests, setRequests] = useState<AiAccessRequestDoc[]>([]);

  const [contentItems, setContentItems] = useState<AdminContentItem[]>([]);
  const [contentSearch, setContentSearch] = useState('');
  const [contentKindFilter, setContentKindFilter] = useState<ContentKindFilter>('all');
  const [contentStatusFilter, setContentStatusFilter] = useState<ContentStatusFilter>('all');

  const [accounts, setAccounts] = useState<AdminAccountRecord[]>([]);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountStatusFilter, setAccountStatusFilter] = useState<AccountStatusFilter>('all');

  const [matchType, setMatchType] = useState<'email' | 'uid'>('email');
  const [targetInput, setTargetInput] = useState('');
  const [labelInput, setLabelInput] = useState('');

  const [confirmState, setConfirmState] = useState<ConfirmModalState | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [deleteItemMode, setDeleteItemMode] = useState<AccountDeleteOptions['itemMode']>('unpublish');

  const copyText = (value: string, key: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopiedUid(key);
      window.setTimeout(() => setCopiedUid(null), 1800);
    });
  };

  const loadAll = useCallback(async () => {
    if (!open || !user || !user.emailVerified) return;
    setLoading(true);
    setErrorMsg('');
    setDeniedMsg('');
    setFirestoreHintMsg('');
    try {
      const clientAdmin = await checkClientAdminAccess(user).catch(() => false);
      let serverAdmin = false;

      try {
        const token = await user.getIdToken();
        const meRes = await fetch('/api/ai/me', {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null);
        if (meRes?.ok) {
          const meData = (await meRes.json().catch(() => null)) as {
            isAdmin?: boolean;
            claimsUpdated?: boolean;
          } | null;
          if (meData?.claimsUpdated) {
            await user.getIdToken(true).catch(() => undefined);
          }
          serverAdmin = Boolean(meData?.isAdmin);
        }
      } catch {
        // server check optional when Firestore admin rules authorize the user
      }

      if (!clientAdmin && !serverAdmin) {
        setDeniedMsg('この管理画面は管理者アカウント専用です。');
        return;
      }

      const srv = await fetchServerAiOverview().catch(() => null);
      setOverview(srv);

      try {
        const [cfg, usersList, reqList, itemsList] = await Promise.all([
          fetchAiAccessConfig({
            flashliteDailyLimit: srv?.limits.flashliteDailyLimit ?? 100,
            gemmaDailyLimit: srv?.limits.gemmaDailyLimit ?? 500,
          }),
          listAiAllowedUsers(),
          listAiAccessRequests(),
          listAllModerationContentAdmin(),
        ]);
        setConfig(cfg);
        setAllowedUsers(usersList);
        setRequests(reqList);
        setContentItems(itemsList);

        try {
          const accountsList = await listAllAccountsAdmin(itemsList);
          setAccounts(accountsList);
        } catch (accErr) {
          setErrorMsg(formatErr(accErr, 'アカウント一覧の読み込みに失敗しました。'));
        }
      } catch (fsErr) {
        const fsMsg = formatErr(fsErr, 'Firestore 管理データの読み込みに失敗しました。');
        if (/permission|insufficient/i.test(fsMsg)) {
          setFirestoreHintMsg(
            `Firestore の管理権限を確認できませんでした。管理者メールでサインインし、ページを再読み込みしてください（UID: ${user.uid}）。`
          );
        } else {
          setErrorMsg(fsMsg);
        }
      }
    } catch (err) {
      const msg = formatErr(err, '管理データの読み込みに失敗しました。');
      if (/administrator|admin_only|permission|403/i.test(msg)) {
        setDeniedMsg('この管理画面は管理者アカウント専用です。');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    void loadAll();
  }, [open, loadAll]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const filteredContent = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    return contentItems.filter((item) => {
      if (contentKindFilter !== 'all' && item.kind !== contentKindFilter) return false;
      if (contentStatusFilter !== 'all' && item.status !== contentStatusFilter) return false;
      if (!q) return true;
      return (
        item.displayName.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        item.authorUid.toLowerCase().includes(q) ||
        (item.authorHandle || '').toLowerCase().includes(q) ||
        item.docId.toLowerCase().includes(q)
      );
    });
  }, [contentItems, contentSearch, contentKindFilter, contentStatusFilter]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return accounts.filter((acc) => {
      const status = acc.suspension ? acc.suspension.status : 'active';
      if (accountStatusFilter !== 'all' && status !== accountStatusFilter) return false;
      if (!q) return true;
      return (
        acc.displayName.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        (acc.handle || '').toLowerCase().includes(q) ||
        acc.uid.toLowerCase().includes(q)
      );
    });
  }, [accounts, accountSearch, accountStatusFilter]);

  const activeAccountCount = useMemo(
    () => accounts.filter((a) => !a.suspension).length,
    [accounts]
  );
  const suspendedAccountCount = useMemo(
    () => accounts.filter((a) => a.suspension !== null).length,
    [accounts]
  );
  const unpublishedContentCount = useMemo(
    () => contentItems.filter((i) => i.status === 'unpublished').length,
    [contentItems]
  );

  const handleToggleContentStatus = async (item: AdminContentItem) => {
    const nextStatus = item.status === 'published' ? 'unpublished' : 'published';
    setBusyId(item.id);
    setErrorMsg('');
    try {
      await setContentStatusAdmin(item, nextStatus);
      setContentItems((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, status: nextStatus } : c))
      );
      onNotice?.(
        'ok',
        `「${item.displayName}」を${nextStatus === 'published' ? '再公開' : '停止（非公開）'}しました。`
      );
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, '公開状態の更新に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteContent = async (item: AdminContentItem) => {
    setBusyId(item.id);
    setErrorMsg('');
    try {
      await deleteContentAdmin(item);
      setContentItems((prev) => prev.filter((c) => c.id !== item.id));
      setAccounts((prev) =>
        prev.map((a) =>
          a.uid === item.authorUid
            ? { ...a, uploadedCount: Math.max(0, a.uploadedCount - 1) }
            : a
        )
      );
      setConfirmState(null);
      onNotice?.('ok', `「${item.displayName}」を削除しました。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, 'コンテンツの削除に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmSuspendAccount = async (account: AdminAccountRecord) => {
    if (!user) return;
    setBusyId(`acc-${account.uid}`);
    setErrorMsg('');
    try {
      const saved = await suspendAccountAdmin(user.uid, account.uid, actionReason, 'suspended');
      setAccounts((prev) =>
        prev.map((a) =>
          a.uid === account.uid
            ? { ...a, suspension: saved, isPublicProfileVisible: false }
            : a
        )
      );
      setConfirmState(null);
      setActionReason('');
      onNotice?.('ok', `アカウント「${account.displayName}」を停止しました。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, 'アカウントの停止に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreAccount = async (account: AdminAccountRecord) => {
    setBusyId(`acc-${account.uid}`);
    setErrorMsg('');
    try {
      await restoreAccountAdmin(account.uid);
      setAccounts((prev) =>
        prev.map((a) => (a.uid === account.uid ? { ...a, suspension: null } : a))
      );
      onNotice?.('ok', `アカウント「${account.displayName}」の停止を解除しました。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, '停止の解除に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteAccount = async (account: AdminAccountRecord) => {
    if (!user) return;
    setBusyId(`acc-${account.uid}`);
    setErrorMsg('');
    try {
      const res = await deleteAccountDataAdmin(user.uid, account.uid, {
        reason: actionReason,
        handle: account.handle,
        itemMode: deleteItemMode,
      });

      if (deleteItemMode === 'delete') {
        setContentItems((prev) => prev.filter((item) => item.authorUid !== account.uid));
      } else if (deleteItemMode === 'unpublish') {
        setContentItems((prev) =>
          prev.map((item) =>
            item.authorUid === account.uid ? { ...item, status: 'unpublished' } : item
          )
        );
      }

      setAccounts((prev) =>
        prev.map((a) =>
          a.uid === account.uid
            ? {
                ...a,
                hasUserDoc: false,
                hasPublicProfile: false,
                isPublicProfileVisible: false,
                handle: undefined,
                uploadedCount: deleteItemMode === 'delete' ? 0 : a.uploadedCount,
                suspension: {
                  uid: a.uid,
                  status: 'deleted',
                  reason: actionReason.trim() || '管理者により削除されました',
                  suspendedByUid: user.uid,
                  updatedAt: new Date().toISOString().slice(0, 10),
                },
              }
            : a
        )
      );

      setConfirmState(null);
      setActionReason('');
      setDeleteItemMode('unpublish');

      const detailParts: string[] = [];
      if (res.removedItems > 0) detailParts.push(`投稿${res.removedItems}件削除`);
      if (res.unpublishedItems > 0) detailParts.push(`投稿${res.unpublishedItems}件非公開化`);
      const suffix = detailParts.length > 0 ? `（${detailParts.join('・')}）` : '';
      onNotice?.('ok', `「${account.displayName}」のアカウントデータを削除し利用停止にしました${suffix}。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, 'アカウントの削除に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusyId('add-user');
    setErrorMsg('');
    try {
      const saved = await upsertAiAllowedUser(user.uid, {
        matchType,
        targetValue: targetInput,
        label: labelInput,
        enabled: true,
      });
      setAllowedUsers((prev) => [saved, ...prev.filter((u) => u.id !== saved.id)]);
      setTargetInput('');
      setLabelInput('');
      onNotice?.('ok', `${saved.targetValue} に AI 利用を許可しました。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, '許可ユーザーの追加に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUser = async (entry: AiAllowedUserDoc) => {
    setBusyId(entry.id);
    setErrorMsg('');
    const nextEnabled = !entry.enabled;
    try {
      await toggleAiAllowedUser(entry.id, nextEnabled);
      setAllowedUsers((prev) =>
        prev.map((u) => (u.id === entry.id ? { ...u, enabled: nextEnabled } : u))
      );
      onNotice?.('ok', `${entry.targetValue} を${nextEnabled ? '有効化' : '一時停止'}しました。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, '状態の更新に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveUser = async (entry: AiAllowedUserDoc) => {
    setBusyId(entry.id);
    setErrorMsg('');
    try {
      await removeAiAllowedUser(entry.id);
      setAllowedUsers((prev) => prev.filter((u) => u.id !== entry.id));
      onNotice?.('ok', `${entry.targetValue} の AI 許可を取り消しました。`);
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, 'ユーザーの削除に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewRequest = async (reqItem: AiAccessRequestDoc, decision: 'approved' | 'rejected') => {
    if (!user) return;
    setBusyId(`req-${reqItem.uid}`);
    setErrorMsg('');
    try {
      await reviewAiAccessRequest(user.uid, reqItem, decision);
      setRequests((prev) =>
        prev.map((r) => (r.uid === reqItem.uid ? { ...r, status: decision } : r))
      );
      if (decision === 'approved') {
        const refreshedUsers = await listAiAllowedUsers();
        setAllowedUsers(refreshedUsers);
      }
      onNotice?.(
        'ok',
        `${reqItem.email} の申請を${decision === 'approved' ? '承認' : '却下'}しました。`
      );
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, '申請の更新に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveConfig = async (e?: React.FormEvent, overrideEnabled?: boolean) => {
    if (e) e.preventDefault();
    if (!user) return;
    setBusyId('save-config');
    setErrorMsg('');
    const nextConfig = {
      ...config,
      aiEnabled: overrideEnabled !== undefined ? overrideEnabled : config.aiEnabled,
    };
    try {
      const saved = await saveAiAccessConfig(user.uid, nextConfig);
      setConfig(saved);
      const srv = await fetchServerAiOverview().catch(() => null);
      if (srv) setOverview(srv);
      onNotice?.('ok', 'AI 利用制限・設定を保存しました。');
      onUpdated?.();
    } catch (err) {
      setErrorMsg(formatErr(err, '設定の保存に失敗しました。'));
    } finally {
      setBusyId(null);
    }
  };

  const closeConfirmModal = () => {
    if (busyId) return;
    setConfirmState(null);
    setActionReason('');
    setDeleteItemMode('unpublish');
  };

  return (
    <>
      <AnimatedModal
        open={open}
        onClose={onClose}
        ariaLabel="Admin settings"
        backdropClassName="bg-black/55 backdrop-blur-xs"
        panelClassName="w-full max-w-4xl max-h-[90vh] flex flex-col border shadow-2xl overflow-hidden text-xs rounded-[var(--yuzu-card-radius)]"
        panelStyle={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
          boxShadow: 'var(--yuzu-shadow-elevated)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-7 h-7 flex items-center justify-center border shrink-0 rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
            >
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm flex items-center gap-2">
                <span>Admin settings</span>
                <span
                  className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: config.aiEnabled ? 'var(--yuzu-green-soft)' : 'var(--yuzu-red-soft)',
                    borderColor: config.aiEnabled ? 'var(--yuzu-green)' : 'var(--yuzu-red)',
                    color: config.aiEnabled ? 'var(--yuzu-green)' : 'var(--yuzu-red)',
                  }}
                >
                  {config.aiEnabled ? 'AI 稼働中' : 'AI 停止中'}
                </span>
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                投稿コンテンツ・アカウント管理・AI アクセス制御（管理者専用）
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="xs" variant="secondary" onClick={() => void loadAll()} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              更新
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Admin settings を閉じる"
              className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading && !overview && !deniedMsg ? (
          <div className="p-10 flex items-center justify-center">
            <LoadingIndicator label="管理データを読み込み中..." />
          </div>
        ) : deniedMsg ? (
          <div className="p-6">
            <EmptyState
              icon={<Lock className="w-6 h-6" />}
              title="管理者専用メニュー"
              description={deniedMsg}
            />
          </div>
        ) : (
          <>
            {/* Summary Strip */}
            {overview && (
              <div
                className="px-4 py-2.5 border-b grid grid-cols-2 sm:grid-cols-5 gap-2 shrink-0"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>投稿アイテム</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {contentItems.length}
                    {unpublishedContentCount > 0 ? (
                      <span className="text-[10px] font-normal ml-1" style={{ color: 'var(--yuzu-warning)' }}>
                        (停止{unpublishedContentCount})
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>登録アカウント</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {activeAccountCount}
                    {suspendedAccountCount > 0 ? (
                      <span className="text-[10px] font-normal ml-1" style={{ color: 'var(--yuzu-red)' }}>
                        (制限{suspendedAccountCount})
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>本日 Flash-Lite</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {overview.globalUsed.flashlite}
                    {config.globalFlashliteDailyLimit > 0 ? ` / ${config.globalFlashliteDailyLimit}` : ' req'}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>本日 Gemma</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {overview.globalUsed.gemma}
                    {config.globalGemmaDailyLimit > 0 ? ` / ${config.globalGemmaDailyLimit}` : ' req'}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)] col-span-2 sm:col-span-1" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>本日 AI 利用人数</div>
                  <div className="font-mono font-bold text-sm tabular-nums flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    {overview.activeUsersToday}
                  </div>
                </div>
              </div>
            )}

            {/* Tabs */}
            <div
              className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'content'}
                  onClick={() => setActiveTab('content')}
                >
                  <Package className="w-3.5 h-3.5" />
                  コンテンツ管理 ({contentItems.length})
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'accounts'}
                  onClick={() => setActiveTab('accounts')}
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  アカウント管理 ({accounts.length})
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'users'}
                  onClick={() => setActiveTab('users')}
                >
                  <Users className="w-3.5 h-3.5" />
                  AI 許可ユーザー ({allowedUsers.length})
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'requests'}
                  onClick={() => setActiveTab('requests')}
                >
                  <Inbox className="w-3.5 h-3.5" />
                  AI 利用申請 {pendingCount > 0 ? `(${pendingCount}件待ち)` : ''}
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'limits'}
                  onClick={() => setActiveTab('limits')}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  AI 制限設定
                </Button>
              </div>

              <Button
                size="xs"
                variant={config.aiEnabled ? 'danger' : 'success'}
                disabled={busyId === 'save-config'}
                onClick={() => void handleSaveConfig(undefined, !config.aiEnabled)}
              >
                <Power className="w-3.5 h-3.5" />
                {config.aiEnabled ? 'AI を一時停止' : 'AI を再開'}
              </Button>
            </div>

            {firestoreHintMsg && user && (
              <div
                className="mx-4 mt-3 p-3 border text-xs space-y-2 rounded-[var(--yuzu-control-radius)] shrink-0"
                style={{
                  backgroundColor: 'var(--yuzu-warning-soft)',
                  borderColor: 'var(--yuzu-warning)',
                  color: 'var(--yuzu-text)',
                }}
              >
                <div className="leading-relaxed">{firestoreHintMsg}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    className="px-2 py-0.5 font-mono text-[11px] border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    UID: {user.uid}
                  </code>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => copyText(user.uid, 'self-uid')}
                  >
                    {copiedUid === 'self-uid' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedUid === 'self-uid' ? 'コピー済み' : 'UID をコピー'}
                  </Button>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="px-4 pt-3 shrink-0">
                <Notification kind="err" title="エラー" message={errorMsg} />
              </div>
            )}

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* --- CONTENT MODERATION TAB --- */}
              {activeTab === 'content' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search
                        className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={contentSearch}
                        onChange={(e) => setContentSearch(e.target.value)}
                        placeholder="名前・作成者・ハンドル・ID で検索..."
                        className="w-full pl-8 pr-3 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </div>
                    <select
                      aria-label="コンテンツ種別"
                      value={contentKindFilter}
                      onChange={(e) => setContentKindFilter(e.target.value as ContentKindFilter)}
                      className="px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <option value="all">すべての種別</option>
                      <option value="widget">ウィジェット</option>
                      <option value="plugin">プラグイン</option>
                      <option value="theme">テーマ</option>
                      <option value="legacy-theme">旧テーマストア</option>
                    </select>
                    <select
                      aria-label="公開状態"
                      value={contentStatusFilter}
                      onChange={(e) => setContentStatusFilter(e.target.value as ContentStatusFilter)}
                      className="px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <option value="all">すべての状態</option>
                      <option value="published">公開中</option>
                      <option value="unpublished">停止中（非公開）</option>
                    </select>
                  </div>

                  {filteredContent.length === 0 ? (
                    <EmptyState
                      icon={<Package className="w-5 h-5" />}
                      title="該当するコンテンツはありません"
                      description="検索条件または種別・状態のフィルターを変更してください。"
                    />
                  ) : (
                    <div className="space-y-2">
                      {filteredContent.map((item) => {
                        const kindMeta = getKindMeta(item.kind);
                        const isBusy = busyId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="p-3 border flex flex-wrap items-center justify-between gap-3 rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  {kindMeta.icon}
                                  {kindMeta.label}
                                </span>
                                <span className="font-semibold text-xs truncate">{item.displayName}</span>
                                <span className="text-[10px] font-mono" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  v{item.version}
                                </span>
                                <span
                                  className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                  style={{
                                    borderColor: item.status === 'published' ? 'var(--yuzu-green)' : 'var(--yuzu-warning)',
                                    color: item.status === 'published' ? 'var(--yuzu-green)' : 'var(--yuzu-warning)',
                                    backgroundColor: item.status === 'published' ? 'var(--yuzu-green-soft)' : 'var(--yuzu-warning-soft)',
                                  }}
                                >
                                  {item.status === 'published' ? '公開中' : '停止中'}
                                </span>
                              </div>
                              {item.description && (
                                <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  {item.description}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                <span>
                                  作成者: <strong style={{ color: 'var(--yuzu-text-muted)' }}>{item.author}</strong>
                                  {item.authorHandle ? ` (@${item.authorHandle})` : ''}
                                </span>
                                <span className="font-mono">UID: {item.authorUid.slice(0, 10)}…</span>
                                <span>いいね: {item.likeCount}</span>
                                {item.collectionName === 'publishedExtensions' && (
                                  <span>導入: {item.installCount}</span>
                                )}
                                {item.updatedAt && <span>更新: {item.updatedAt}</span>}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                size="xs"
                                variant={item.status === 'published' ? 'secondary' : 'success'}
                                disabled={isBusy}
                                onClick={() => void handleToggleContentStatus(item)}
                              >
                                {item.status === 'published' ? (
                                  <>
                                    <PauseCircle className="w-3 h-3" />
                                    停止
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle className="w-3 h-3" />
                                    再公開
                                  </>
                                )}
                              </Button>
                              <Button
                                size="xs"
                                variant="danger"
                                disabled={isBusy}
                                onClick={() => setConfirmState({ type: 'delete-content', item })}
                              >
                                <Trash2 className="w-3 h-3" />
                                削除
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* --- ACCOUNTS MODERATION TAB --- */}
              {activeTab === 'accounts' && (
                <div className="space-y-3">
                  <div
                    className="p-2.5 border text-[11px] leading-relaxed rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text-muted)',
                    }}
                  >
                    アカウントを「停止」すると対象ユーザーはサインイン後に自動で弾かれ、投稿・編集・レビュー・AI 利用が即座にブロックされます。「削除」ではプロフィール・ハンドル・選択した投稿データを削除し、再登録・再利用もブロックします（Firebase Authentication 自体のログインレコードは Firebase Console から削除できます）。
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search
                        className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={accountSearch}
                        onChange={(e) => setAccountSearch(e.target.value)}
                        placeholder="表示名・メールアドレス・@handle・UID で検索..."
                        className="w-full pl-8 pr-3 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </div>
                    <select
                      aria-label="アカウント状態"
                      value={accountStatusFilter}
                      onChange={(e) => setAccountStatusFilter(e.target.value as AccountStatusFilter)}
                      className="px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <option value="all">すべての状態</option>
                      <option value="active">有効</option>
                      <option value="suspended">停止中</option>
                      <option value="deleted">削除済み</option>
                    </select>
                  </div>

                  {filteredAccounts.length === 0 ? (
                    <EmptyState
                      icon={<Users className="w-5 h-5" />}
                      title="該当するアカウントはありません"
                      description="検索条件または状態フィルターを変更してください。"
                    />
                  ) : (
                    <div className="space-y-2">
                      {filteredAccounts.map((acc) => {
                        const isSelf = user?.uid === acc.uid;
                        const isBusy = busyId === `acc-${acc.uid}`;
                        const status = acc.suspension ? acc.suspension.status : 'active';
                        return (
                          <div
                            key={acc.uid}
                            className="p-3 border flex flex-wrap items-center justify-between gap-3 rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {acc.photoURL ? (
                                <img
                                  src={acc.photoURL}
                                  alt={acc.displayName}
                                  className="w-8 h-8 object-cover border shrink-0 rounded-[var(--yuzu-control-radius)]"
                                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                                />
                              ) : (
                                <div
                                  className="w-8 h-8 flex items-center justify-center border font-bold text-xs shrink-0 rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  {(acc.displayName || 'U').slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-xs truncate">{acc.displayName}</span>
                                  {acc.handle && (
                                    <span className="font-mono text-[11px]" style={{ color: 'var(--yuzu-accent)' }}>
                                      @{acc.handle}
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span
                                      className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                      style={{
                                        borderColor: 'var(--yuzu-accent)',
                                        color: 'var(--yuzu-accent)',
                                        backgroundColor: 'var(--yuzu-accent-soft)',
                                      }}
                                    >
                                      管理者（自分）
                                    </span>
                                  )}
                                  <span
                                    className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                    style={{
                                      borderColor:
                                        status === 'active'
                                          ? 'var(--yuzu-green)'
                                          : status === 'suspended'
                                          ? 'var(--yuzu-warning)'
                                          : 'var(--yuzu-red)',
                                      color:
                                        status === 'active'
                                          ? 'var(--yuzu-green)'
                                          : status === 'suspended'
                                          ? 'var(--yuzu-warning)'
                                          : 'var(--yuzu-red)',
                                      backgroundColor:
                                        status === 'active'
                                          ? 'var(--yuzu-green-soft)'
                                          : status === 'suspended'
                                          ? 'var(--yuzu-warning-soft)'
                                          : 'var(--yuzu-red-soft)',
                                    }}
                                  >
                                    {status === 'active' ? '有効' : status === 'suspended' ? '停止中' : '削除済み'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  {acc.email && <span className="font-mono">{acc.email}</span>}
                                  <button
                                    type="button"
                                    onClick={() => copyText(acc.uid, `uid-${acc.uid}`)}
                                    className="inline-flex items-center gap-1 font-mono cursor-pointer hover:underline"
                                    title="UID をコピー"
                                  >
                                    UID: {acc.uid.slice(0, 12)}…
                                    {copiedUid === `uid-${acc.uid}` ? (
                                      <Check className="w-2.5 h-2.5" style={{ color: 'var(--yuzu-green)' }} />
                                    ) : (
                                      <Copy className="w-2.5 h-2.5 opacity-60" />
                                    )}
                                  </button>
                                  <span>投稿数: {acc.uploadedCount}</span>
                                  {acc.updatedAt && <span>最終更新: {acc.updatedAt}</span>}
                                </div>
                                {acc.suspension?.reason && (
                                  <div className="text-[10px]" style={{ color: 'var(--yuzu-red)' }}>
                                    理由: {acc.suspension.reason}
                                  </div>
                                )}
                              </div>
                            </div>

                            {!isSelf && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                {acc.suspension ? (
                                  <Button
                                    size="xs"
                                    variant="success"
                                    disabled={isBusy}
                                    onClick={() => void handleRestoreAccount(acc)}
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    停止解除
                                  </Button>
                                ) : (
                                  <Button
                                    size="xs"
                                    variant="secondary"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setActionReason('');
                                      setConfirmState({ type: 'suspend-account', account: acc });
                                    }}
                                  >
                                    <Ban className="w-3 h-3" />
                                    停止
                                  </Button>
                                )}
                                <Button
                                  size="xs"
                                  variant="danger"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setActionReason('');
                                    setDeleteItemMode('unpublish');
                                    setConfirmState({ type: 'delete-account', account: acc });
                                  }}
                                >
                                  <Trash2 className="w-3 h-3" />
                                  削除
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* --- AI ALLOWED USERS TAB --- */}
              {activeTab === 'users' && (
                <>
                  <form
                    onSubmit={(e) => void handleAddUser(e)}
                    className="p-3 border space-y-2.5 rounded-[var(--yuzu-card-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div className="font-semibold flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                      <span>AI 許可ユーザーを追加（管理者本人は常に利用可能）</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <select
                        aria-label="指定方法"
                        value={matchType}
                        onChange={(e) => setMatchType(e.target.value === 'uid' ? 'uid' : 'email')}
                        className="sm:col-span-3 px-2 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <option value="email">メールアドレス</option>
                        <option value="uid">Firebase UID</option>
                      </select>
                      <input
                        type={matchType === 'email' ? 'email' : 'text'}
                        required
                        value={targetInput}
                        onChange={(e) => setTargetInput(e.target.value)}
                        placeholder={matchType === 'email' ? 'friend@example.com' : 'Firebase UID'}
                        className="sm:col-span-5 px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        placeholder="メモ（例: 友人A）"
                        className="sm:col-span-4 px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                        追加・変更するとサーバー側の許可キャッシュも即座に更新されます。
                      </span>
                      <Button type="submit" variant="primary" size="sm" disabled={busyId === 'add-user'}>
                        <Plus className="w-3.5 h-3.5" />
                        追加して許可
                      </Button>
                    </div>
                  </form>

                  {allowedUsers.length === 0 ? (
                    <EmptyState
                      icon={<Users className="w-5 h-5" />}
                      title="追加された許可ユーザーはまだいません"
                      description="上のフォームからメールアドレスまたは UID を追加すると、そのユーザーも AI アシスタントを使えるようになります。"
                    />
                  ) : (
                    <div className="space-y-2">
                      {allowedUsers.map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2.5 border flex flex-wrap items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="px-1.5 py-0.5 text-[10px] font-mono border rounded-[var(--yuzu-control-radius)]"
                                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                              >
                                {entry.matchType.toUpperCase()}
                              </span>
                              <span className="font-mono font-semibold truncate">{entry.targetValue}</span>
                              <span
                                className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  borderColor: entry.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-warning)',
                                  color: entry.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-warning)',
                                  backgroundColor: entry.enabled ? 'var(--yuzu-green-soft)' : 'var(--yuzu-warning-soft)',
                                }}
                              >
                                {entry.enabled ? '許可中' : '停止中'}
                              </span>
                            </div>
                            {entry.label && (
                              <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {entry.label}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="xs"
                              variant="secondary"
                              disabled={busyId === entry.id}
                              onClick={() => void handleToggleUser(entry)}
                            >
                              {entry.enabled ? '一時停止' : '再開'}
                            </Button>
                            <Button
                              size="xs"
                              variant="danger"
                              disabled={busyId === entry.id}
                              onClick={() => void handleRemoveUser(entry)}
                            >
                              <Trash2 className="w-3 h-3" />
                              削除
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* --- AI REQUESTS TAB --- */}
              {activeTab === 'requests' && (
                <>
                  {requests.length === 0 ? (
                    <EmptyState
                      icon={<Inbox className="w-5 h-5" />}
                      title="利用申請はまだありません"
                      description="未許可のユーザーが AI 画面から「利用を申請する」を送るとここに表示され、ワンクリックで承認できます。"
                    />
                  ) : (
                    <div className="space-y-2">
                      {requests.map((reqItem) => (
                        <div
                          key={reqItem.uid}
                          className="p-3 border space-y-2 rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold flex items-center gap-2 flex-wrap">
                                <span>{reqItem.displayName}</span>
                                <span className="font-mono text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  ({reqItem.email})
                                </span>
                                <span
                                  className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                  style={{
                                    borderColor:
                                      reqItem.status === 'approved'
                                        ? 'var(--yuzu-green)'
                                        : reqItem.status === 'rejected'
                                        ? 'var(--yuzu-red)'
                                        : 'var(--yuzu-warning)',
                                    color:
                                      reqItem.status === 'approved'
                                        ? 'var(--yuzu-green)'
                                        : reqItem.status === 'rejected'
                                        ? 'var(--yuzu-red)'
                                        : 'var(--yuzu-warning)',
                                  }}
                                >
                                  {reqItem.status === 'pending'
                                    ? '承認待ち'
                                    : reqItem.status === 'approved'
                                    ? '承認済み'
                                    : '却下'}
                                </span>
                              </div>
                              {reqItem.note && (
                                <p className="mt-1 text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  メッセージ: {reqItem.note}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {reqItem.status !== 'approved' && (
                                <Button
                                  size="xs"
                                  variant="success"
                                  disabled={busyId === `req-${reqItem.uid}`}
                                  onClick={() => void handleReviewRequest(reqItem, 'approved')}
                                >
                                  <Check className="w-3 h-3" />
                                  許可する
                                </Button>
                              )}
                              {reqItem.status === 'pending' && (
                                <Button
                                  size="xs"
                                  variant="danger"
                                  disabled={busyId === `req-${reqItem.uid}`}
                                  onClick={() => void handleReviewRequest(reqItem, 'rejected')}
                                >
                                  <X className="w-3 h-3" />
                                  却下
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* --- AI LIMITS TAB --- */}
              {activeTab === 'limits' && (
                <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-3">
                  <div
                    className="p-3 border space-y-3 rounded-[var(--yuzu-card-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold">AI 全体の稼働状態（マスタースイッチ）</div>
                        <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          オフにすると許可ユーザーも含めてすべての AI リクエストを即停止します。
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={config.aiEnabled}
                          onChange={(e) => setConfig((c) => ({ ...c, aiEnabled: e.target.checked }))}
                        />
                        <span>{config.aiEnabled ? '有効' : '停止中'}</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 border space-y-2 rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="font-semibold">1人あたりの 1 日上限 (RPD)</div>
                      <label className="block space-y-1">
                        <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>Flash-Lite 上限 (1〜10000)</span>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={config.flashliteDailyLimit}
                          onChange={(e) =>
                            setConfig((c) => ({ ...c, flashliteDailyLimit: Number(e.target.value) || 1 }))
                          }
                          className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>Gemma 上限 (1〜50000)</span>
                        <input
                          type="number"
                          min={1}
                          max={50000}
                          value={config.gemmaDailyLimit}
                          onChange={(e) =>
                            setConfig((c) => ({ ...c, gemmaDailyLimit: Number(e.target.value) || 1 }))
                          }
                          className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </div>

                    <div className="p-3 border space-y-2 rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="font-semibold">アプリ全体の 1 日総上限 (0 = 無制限)</div>
                      <label className="block space-y-1">
                        <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>全体 Flash-Lite 総上限</span>
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          value={config.globalFlashliteDailyLimit}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              globalFlashliteDailyLimit: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>全体 Gemma 総上限</span>
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          value={config.globalGemmaDailyLimit}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              globalGemmaDailyLimit: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <Button type="submit" variant="primary" size="sm" disabled={busyId === 'save-config'}>
                      <Check className="w-3.5 h-3.5" />
                      設定を保存して即時反映
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </>
        )}
      </AnimatedModal>

      {/* Confirmation Modal for Destructive / Account Actions */}
      <AnimatedModal
        open={confirmState !== null}
        onClose={closeConfirmModal}
        ariaLabel="操作の確認"
        backdropClassName="bg-black/65 backdrop-blur-xs"
        panelClassName="w-full max-w-md border p-4 space-y-3 text-xs rounded-[var(--yuzu-card-radius)]"
        panelStyle={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
          boxShadow: 'var(--yuzu-shadow-elevated)',
        }}
      >
        {confirmState?.type === 'delete-content' && (
          <>
            <div className="font-display font-bold text-sm">コンテンツを完全に削除しますか？</div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              「<strong style={{ color: 'var(--yuzu-text)' }}>{confirmState.item.displayName}</strong>」
              （作成者: {confirmState.item.author}）を Firestore から削除します。この操作は元に戻せません。
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <Button size="xs" variant="secondary" onClick={closeConfirmModal} disabled={Boolean(busyId)}>
                キャンセル
              </Button>
              <Button
                size="xs"
                variant="danger"
                disabled={busyId === confirmState.item.id}
                onClick={() => void handleConfirmDeleteContent(confirmState.item)}
              >
                <Trash2 className="w-3 h-3" />
                削除する
              </Button>
            </div>
          </>
        )}

        {confirmState?.type === 'suspend-account' && (
          <>
            <div className="font-display font-bold text-sm">アカウントを停止しますか？</div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              「<strong style={{ color: 'var(--yuzu-text)' }}>{confirmState.account.displayName}</strong>」
              {confirmState.account.email ? `（${confirmState.account.email}）` : ''} を停止し、公開プロフィールを非公開にします。後からいつでも停止解除できます。
            </p>
            <label className="block space-y-1">
              <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                停止理由（任意・300文字まで）
              </span>
              <input
                type="text"
                maxLength={300}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="例: 規約違反・スパム投稿のため"
                className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <Button size="xs" variant="secondary" onClick={closeConfirmModal} disabled={Boolean(busyId)}>
                キャンセル
              </Button>
              <Button
                size="xs"
                variant="danger"
                disabled={busyId === `acc-${confirmState.account.uid}`}
                onClick={() => void handleConfirmSuspendAccount(confirmState.account)}
              >
                <Ban className="w-3 h-3" />
                停止する
              </Button>
            </div>
          </>
        )}

        {confirmState?.type === 'delete-account' && (
          <>
            <div className="font-display font-bold text-sm" style={{ color: 'var(--yuzu-red)' }}>
              アカウントデータを削除しますか？
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              「<strong style={{ color: 'var(--yuzu-text)' }}>{confirmState.account.displayName}</strong>」
              {confirmState.account.email ? `（${confirmState.account.email}）` : ''} のプロフィール・公開プロフィール・ハンドル・AI申請データを削除し、再利用をブロックします。
            </p>
            <label className="block space-y-1">
              <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                理由メモ（任意・300文字まで）
              </span>
              <input
                type="text"
                maxLength={300}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="例: 重複アカウント・悪質な投稿のため"
                className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold">このユーザーが投稿したウィジェット・プラグイン・テーマの扱い</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="delete-item-mode"
                  checked={deleteItemMode === 'unpublish'}
                  onChange={() => setDeleteItemMode('unpublish')}
                />
                <span>すべて停止（非公開）にする（推奨）</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="delete-item-mode"
                  checked={deleteItemMode === 'delete'}
                  onChange={() => setDeleteItemMode('delete')}
                />
                <span>すべて完全に削除する</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="delete-item-mode"
                  checked={deleteItemMode === 'keep'}
                  onChange={() => setDeleteItemMode('keep')}
                />
                <span>投稿アイテムはそのまま残す</span>
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <Button size="xs" variant="secondary" onClick={closeConfirmModal} disabled={Boolean(busyId)}>
                キャンセル
              </Button>
              <Button
                size="xs"
                variant="danger"
                disabled={busyId === `acc-${confirmState.account.uid}`}
                onClick={() => void handleConfirmDeleteAccount(confirmState.account)}
              >
                <Trash2 className="w-3 h-3" />
                削除を実行
              </Button>
            </div>
          </>
        )}
      </AnimatedModal>
    </>
  );
}
