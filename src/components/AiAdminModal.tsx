import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Inbox,
  Lock,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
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

export interface AiAdminModalProps {
  open: boolean;
  onClose: () => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
  onUpdated?: () => void;
}

type AdminTab = 'users' | 'requests' | 'limits';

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

export function AiAdminModal({ open, onClose, onNotice, onUpdated }: AiAdminModalProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deniedMsg, setDeniedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [firestoreHintMsg, setFirestoreHintMsg] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);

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

  const [matchType, setMatchType] = useState<'email' | 'uid'>('email');
  const [targetInput, setTargetInput] = useState('');
  const [labelInput, setLabelInput] = useState('');

  const loadAll = useCallback(async () => {
    if (!open || !user || !user.emailVerified) return;
    setLoading(true);
    setErrorMsg('');
    setDeniedMsg('');
    setFirestoreHintMsg('');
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
        if (meData && !meData.isAdmin) {
          setDeniedMsg('このツールは管理者アカウント専用です。');
          return;
        }
      }

      const srv = await fetchServerAiOverview();
      if (!srv) {
        setDeniedMsg('管理者認証を確認できませんでした。');
        return;
      }
      setOverview(srv);

      try {
        const [cfg, usersList, reqList] = await Promise.all([
          fetchAiAccessConfig({
            flashliteDailyLimit: srv.limits.flashliteDailyLimit,
            gemmaDailyLimit: srv.limits.gemmaDailyLimit,
          }),
          listAiAllowedUsers(),
          listAiAccessRequests(),
        ]);
        setConfig(cfg);
        setAllowedUsers(usersList);
        setRequests(reqList);
      } catch (fsErr) {
        const fsMsg = formatErr(fsErr, 'Firestore 管理データの読み込みに失敗しました。');
        if (/permission|insufficient/i.test(fsMsg)) {
          setFirestoreHintMsg(
            `サーバー管理統計は取得できましたが、Firestore の管理コレクション読み取り権限がありません。Firebase Console の /admins/${user.uid} に空ドキュメントを追加するか、ページを再読み込みして管理クレームを反映してください。`
          );
        } else {
          setErrorMsg(fsMsg);
        }
      }
    } catch (err) {
      const msg = formatErr(err, '管理データの読み込みに失敗しました。');
      if (/administrator|admin_only|permission|403/i.test(msg)) {
        setDeniedMsg('このツールは管理者アカウント専用です。');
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  if (!open) return null;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="AI Access Admin Manager"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col border shadow-2xl overflow-hidden text-xs rounded-[var(--yuzu-card-radius)]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
          boxShadow: 'var(--yuzu-shadow-elevated)',
        }}
      >
        {/* Modal Header */}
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
                <span>AI Access Admin</span>
                <span
                  className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: config.aiEnabled ? 'var(--yuzu-green-soft)' : 'var(--yuzu-red-soft)',
                    borderColor: config.aiEnabled ? 'var(--yuzu-green)' : 'var(--yuzu-red)',
                    color: config.aiEnabled ? 'var(--yuzu-green)' : 'var(--yuzu-red)',
                  }}
                >
                  {config.aiEnabled ? 'AI ACTIVE' : 'AI PAUSED'}
                </span>
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                許可ユーザー管理・申請承認・全体リミット設定（管理者専用）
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
              aria-label="Close AI Access Admin"
              className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading && !overview && !deniedMsg ? (
          <div className="p-8 flex items-center justify-center">
            <LoadingIndicator label="管理データを読み込み中..." />
          </div>
        ) : deniedMsg ? (
          <div className="p-6">
            <EmptyState
              icon={<Lock className="w-6 h-6" />}
              title="管理者専用ツール"
              description={deniedMsg}
            />
          </div>
        ) : (
          <>
            {/* Live Summary Strip */}
            {overview && (
              <div
                className="px-4 py-2.5 border-b grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>本日 Flash-Lite 合計</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {overview.globalUsed.flashlite}
                    {config.globalFlashliteDailyLimit > 0 ? ` / ${config.globalFlashliteDailyLimit}` : ' req'}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>本日 Gemma 合計</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {overview.globalUsed.gemma}
                    {config.globalGemmaDailyLimit > 0 ? ` / ${config.globalGemmaDailyLimit}` : ' req'}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>許可済みアカウント</div>
                  <div className="font-mono font-bold text-sm tabular-nums">
                    {allowedUsers.filter((u) => u.enabled).length}
                    {overview.envAllowlistCount > 0 ? ` (+env ${overview.envAllowlistCount})` : ''}
                  </div>
                </div>
                <div className="p-2 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}>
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
              <div className="flex items-center gap-1.5">
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'users'}
                  onClick={() => setActiveTab('users')}
                >
                  <Users className="w-3.5 h-3.5" />
                  許可ユーザー ({allowedUsers.length})
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'requests'}
                  onClick={() => setActiveTab('requests')}
                >
                  <Inbox className="w-3.5 h-3.5" />
                  利用申請 {pendingCount > 0 ? `(${pendingCount}件待ち)` : ''}
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  active={activeTab === 'limits'}
                  onClick={() => setActiveTab('limits')}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  利用制限・全体スイッチ
                </Button>
              </div>

              <Button
                size="xs"
                variant={config.aiEnabled ? 'danger' : 'success'}
                disabled={busyId === 'save-config'}
                onClick={() => void handleSaveConfig(undefined, !config.aiEnabled)}
              >
                <Power className="w-3.5 h-3.5" />
                {config.aiEnabled ? 'AI を一時停止' : 'AI を再開する'}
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
                    onClick={() => {
                      void navigator.clipboard?.writeText(user.uid).then(() => {
                        setCopiedUid(true);
                        window.setTimeout(() => setCopiedUid(false), 1800);
                      });
                    }}
                  >
                    {copiedUid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedUid ? 'コピー済み' : 'UID をコピー'}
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
              {activeTab === 'users' && (
                <>
                  <form
                    onSubmit={(e) => void handleAddUser(e)}
                    className="p-3 border space-y-2.5 rounded-[var(--yuzu-card-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div className="font-semibold flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                      <span>許可ユーザーを追加（管理者本人は常に利用可能）</span>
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
      </div>
    </div>
  );
}
