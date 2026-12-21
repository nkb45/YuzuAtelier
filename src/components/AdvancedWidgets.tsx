import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  GitBranch,
  GitCommit,
  LayoutGrid,
  ListTree,
  Lock,
  LogIn,
  MailCheck,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AI_MODEL_OPTIONS, VALID_WIDGET_TYPE_IDS, WIDGET_CATALOG } from '../data/catalog';
import { buildWorkspaceFromSavedLayout } from '../data/layouts';
import { checkClientAdminAccess } from '../services/adminModerationService';
import {
  AiAccessRequestDoc,
  fetchMyAiAccessRequest,
  submitMyAiAccessRequest,
} from '../services/aiAdminService';
import { AiModelId, CustomWidgetDefinition, SavedLayoutDefinition, WidgetInstance } from '../types';
import {
  computeSideBySideDiff,
  parseCppOutline,
  searchProjectFiles,
  validateAiLayoutProposal,
} from '../utils/devUtils';
import { createId } from '../utils/storage';
import { Button, EmptyState, LoadingIndicator, Notification, SearchInput, StatusIndicator } from './ui';
import type { IdeActionsContext } from './WidgetsContent';
import { WidgetErrorBoundary } from './WidgetErrorBoundary';

export { WidgetErrorBoundary };

/* ------------------------------------------------------------------ */
/* 1. AI Assistant & AI Layout Assistant Widget                       */
/* ------------------------------------------------------------------ */

type AiActionMode =
  | 'chat'
  | 'explain'
  | 'debug'
  | 'generate'
  | 'refactor'
  | 'comments'
  | 'complexity'
  | 'testcases'
  | 'review'
  | 'layout';

interface AiReviewIssue {
  severity: 'error' | 'warn' | 'info';
  line?: number | null;
  title: string;
  detail: string;
}

interface AiChatEntry {
  id: string;
  role: 'user' | 'assistant';
  mode: AiActionMode;
  model?: string;
  text: string;
  proposedCode?: string;
  reviewIssues?: AiReviewIssue[];
  proposedLayout?: {
    layoutName: string;
    explanation: string;
    layout: SavedLayoutDefinition;
  };
}

interface AiTierQuota {
  limit: number;
  used: number;
  remaining: number;
}

interface AiQuotaInfo {
  flashlite: AiTierQuota;
  gemma: AiTierQuota;
  resetAt: string;
}

export function AiAssistantWidget({ ctx }: { ctx: IdeActionsContext }) {
  const { user, authReady, openAuthModal } = useAuth();
  const selectedModel: AiModelId = ctx.settings.aiModel || 'gemini-3.5-flash-lite';
  const [aiStatus, setAiStatus] = useState<{
    checked: boolean;
    configured: boolean;
    allowlistConfigured: boolean;
    model: string;
    rpdLimits: { flashlite: number; gemma: number };
  }>({
    checked: false,
    configured: false,
    allowlistConfigured: true,
    model: 'gemini-3.5-flash-lite',
    rpdLimits: { flashlite: 100, gemma: 500 },
  });
  const [quota, setQuota] = useState<AiQuotaInfo | null>(null);
  const [accessState, setAccessState] = useState<
    'checking' | 'allowed' | 'not_in_allowlist' | 'allowlist_empty' | 'error'
  >('checking');
  const [accessMessage, setAccessMessage] = useState('');
  const [accessErrorNeedsSignIn, setAccessErrorNeedsSignIn] = useState(false);
  const [isAiAdmin, setIsAiAdmin] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);
  const quotaReqSeqRef = useRef(0);
  const [myRequest, setMyRequest] = useState<AiAccessRequestDoc | null>(null);
  const [requestNote, setRequestNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState('');
  const [mode, setMode] = useState<AiActionMode>('chat');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [includeWholeFile, setIncludeWholeFile] = useState(ctx.settings.aiIncludeSurroundingContext);
  const [messages, setMessages] = useState<AiChatEntry[]>([]);
  const [appliedMsgId, setAppliedMsgId] = useState<string | null>(null);

  const isAllowlistDenied = accessState === 'not_in_allowlist' || accessState === 'allowlist_empty';
  const canUseAi = Boolean(user && user.emailVerified && accessState === 'allowed' && aiEnabled);

  const activeFile = useMemo(
    () => ctx.project.files.find((f) => f.id === ctx.project.activeFileId) || ctx.project.files[0] || null,
    [ctx.project.files, ctx.project.activeFileId]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then(
        (d: {
          configured?: boolean;
          allowlistConfigured?: boolean;
          model?: string;
          rpdLimits?: { flashlite?: number; gemma?: number };
        }) => {
          if (active) {
            setAiStatus({
              checked: true,
              configured: Boolean(d.configured),
              allowlistConfigured: d.allowlistConfigured !== false,
              model: d.model || 'gemini-3.5-flash-lite',
              rpdLimits: {
                flashlite: typeof d.rpdLimits?.flashlite === 'number' ? d.rpdLimits.flashlite : 100,
                gemma: typeof d.rpdLimits?.gemma === 'number' ? d.rpdLimits.gemma : 500,
              },
            });
          }
        }
      )
      .catch(() => {
        if (active) {
          setAiStatus({
            checked: true,
            configured: false,
            allowlistConfigured: true,
            model: 'gemini-3.5-flash-lite',
            rpdLimits: { flashlite: 100, gemma: 500 },
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshQuota = useCallback(async (forceRefresh = false) => {
    const seq = ++quotaReqSeqRef.current;
    if (!user || !user.emailVerified) {
      setQuota(null);
      setAccessState('checking');
      setAccessMessage('');
      setAccessErrorNeedsSignIn(false);
      setIsAiAdmin(false);
      setAiEnabled(true);
      setMyRequest(null);
      return;
    }
    setAccessErrorNeedsSignIn(false);
    if (forceRefresh) {
      setAccessState('checking');
      setAccessMessage('');
    }
    const clientAdmin = await checkClientAdminAccess(user).catch(() => false);
    if (seq !== quotaReqSeqRef.current) return;
    if (clientAdmin) {
      setIsAiAdmin(true);
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const idToken = await user.getIdToken(forceRefresh);
      if (seq !== quotaReqSeqRef.current) return;
      const res = await fetch(forceRefresh ? '/api/ai/quota?refresh=1' : '/api/ai/quota', {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: controller.signal,
      });
      if (seq !== quotaReqSeqRef.current) return;
      const data = (await res.json().catch(() => null)) as {
        quota?: AiQuotaInfo;
        isAdmin?: boolean;
        aiEnabled?: boolean;
        errorType?: string;
        reason?: string;
        message?: string;
      } | null;
      if (res.status === 403 && data?.errorType === 'ai_not_allowlisted') {
        setQuota(null);
        setIsAiAdmin(clientAdmin);
        setAccessState(data.reason === 'allowlist_empty' ? 'allowlist_empty' : 'not_in_allowlist');
        setAccessMessage(
          typeof data.message === 'string'
            ? data.message
            : 'AI access is restricted to users approved by the app owner.'
        );
        void fetchMyAiAccessRequest(user.uid)
          .then((reqDoc) => {
            if (seq === quotaReqSeqRef.current) setMyRequest(reqDoc);
          })
          .catch(() => {});
        return;
      }
      if (!res.ok) {
        setQuota(null);
        setAccessState('error');
        setAccessErrorNeedsSignIn(res.status === 401);
        setAccessMessage(
          typeof data?.message === 'string' && data.message.trim()
            ? data.message
            : `AI権限の確認に失敗しました (HTTP ${res.status})。`
        );
        return;
      }
      setAccessState('allowed');
      setAccessMessage('');
      setAccessErrorNeedsSignIn(false);
      setIsAiAdmin(clientAdmin || Boolean(data?.isAdmin));
      setAiEnabled(data?.aiEnabled !== false);
      if (data?.quota) {
        setQuota(data.quota);
      }
    } catch (err: unknown) {
      if (seq !== quotaReqSeqRef.current) return;
      setQuota(null);
      setAccessState('error');
      setAccessErrorNeedsSignIn(false);
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      setAccessMessage(
        isTimeout
          ? 'AI権限の確認がタイムアウトしました。再試行してください。'
          : 'サーバーに接続できなかったため、AI権限を確認できませんでした。'
      );
    } finally {
      window.clearTimeout(timer);
    }
  }, [user]);

  useEffect(() => {
    setAccessState('checking');
    setAccessMessage('');
    void refreshQuota(false);
  }, [refreshQuota]);

  useEffect(() => {
    const onAccessUpdated = () => {
      void refreshQuota(true);
    };
    window.addEventListener('yuzu-ai-access-updated', onAccessUpdated);
    return () => window.removeEventListener('yuzu-ai-access-updated', onAccessUpdated);
  }, [refreshQuota]);

  const handleSubmitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    setSubmittingRequest(true);
    setRequestFeedback('');
    try {
      const saved = await submitMyAiAccessRequest(
        {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || user.email.split('@')[0] || 'Creator',
        },
        requestNote
      );
      setMyRequest(saved);
      setRequestFeedback('利用申請を送信しました。管理者の承認後、「Re-check Access」を押してご確認ください。');
    } catch (err) {
      setRequestFeedback(err instanceof Error ? err.message : '申請の送信に失敗しました。');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const lastDiagnostic = useMemo(() => {
    const exec = ctx.project.lastExecution;
    if (!exec || exec.errorType === 'none') return '';
    return [exec.statusDescription, exec.compileOutput, exec.stderr].filter(Boolean).join('\n');
  }, [ctx.project.lastExecution]);

  const handleSend = async (explicitMode?: AiActionMode, explicitPrompt?: string) => {
    if (!user) {
      openAuthModal('signin');
      return;
    }
    if (!user.emailVerified) {
      openAuthModal('verify');
      return;
    }

    const targetMode = explicitMode || mode;
    const textPrompt = (explicitPrompt ?? prompt).trim();
    const attachedSel = ctx.pendingAiSelection?.selection || '';

    if (!textPrompt && !attachedSel && targetMode === 'chat') {
      setErrorMsg('Enter a question or select code in the editor first.');
      return;
    }

    if (quota && activeTierQuota.remaining <= 0) {
      setErrorMsg(
        `Daily request limit reached for ${activeTierLabel} (${activeTierQuota.limit} requests/day). Resets at ${new Date(
          quota.resetAt
        ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
      );
      return;
    }

    setErrorMsg('');
    setLoading(true);
    const userLabel =
      textPrompt ||
      (targetMode === 'layout'
        ? 'Design a workspace layout for my workflow'
        : `Run "${targetMode}" on ${attachedSel ? 'selected snippet' : activeFile?.name || 'active file'}`);

    const userMsg: AiChatEntry = {
      id: createId('ai_u'),
      role: 'user',
      mode: targetMode,
      text: userLabel,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!explicitPrompt) setPrompt('');

    try {
      const idToken = await user.getIdToken();
      const authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      };

      if (targetMode === 'layout') {
        const res = await fetch('/api/ai/layout', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            model: selectedModel,
            goal: userLabel,
            currentWidgets: Object.values(ctx.project.workspace.widgets).map((w) => w.type),
            availableWidgets: WIDGET_CATALOG.map((w) => ({
              id: w.type,
              name: w.name,
              category: w.category,
            })),
          }),
        });
        const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (data?.quota && typeof data.quota === 'object') {
          setQuota(data.quota as AiQuotaInfo);
        }
        if (res.status === 401) {
          openAuthModal('signin');
          throw new Error((data?.message as string) || 'Please sign in to use AI Layout Assistant.');
        }
        if (res.status === 403) {
          if (data?.errorType === 'ai_not_allowlisted') {
            setAccessState(data.reason === 'allowlist_empty' ? 'allowlist_empty' : 'not_in_allowlist');
            setAccessMessage((data.message as string) || 'AI access is restricted to approved users.');
            throw new Error((data.message as string) || 'Your account is not approved for AI access.');
          }
          openAuthModal('verify');
          throw new Error((data?.message as string) || 'Please verify your email to use AI Layout Assistant.');
        }
        if (!res.ok || !data) {
          throw new Error((data?.message as string) || `AI Layout returned HTTP ${res.status}`);
        }
        const validated = validateAiLayoutProposal(data, VALID_WIDGET_TYPE_IDS);
        if (!validated.valid) {
          throw new Error('AI proposed an empty or invalid layout.');
        }
        const proposedDef: SavedLayoutDefinition = {
          id: createId('layout_ai'),
          name: validated.layoutName,
          description: validated.explanation || 'AI-generated YuzuCode layout.',
          presetId: 'custom',
          slots: validated.slots,
          isBuiltin: false,
          updatedAt: Date.now(),
        };
        setMessages((prev) => [
          ...prev,
          {
            id: createId('ai_a'),
            role: 'assistant',
            mode: 'layout',
            model: typeof data.model === 'string' ? data.model : selectedModel,
            text: validated.explanation || `Proposed layout "${validated.layoutName}" with ${validated.slots.length} panels.`,
            proposedLayout: {
              layoutName: validated.layoutName,
              explanation: validated.explanation,
              layout: proposedDef,
            },
          },
        ]);
      } else {
        const res = await fetch('/api/ai/assist', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            model: selectedModel,
            action: targetMode,
            prompt: textPrompt || userLabel,
            fileName: activeFile?.name || 'main.cpp',
            selection: attachedSel,
            code: includeWholeFile ? activeFile?.content || '' : '',
            compilerError: targetMode === 'debug' || targetMode === 'chat' ? lastDiagnostic : '',
          }),
        });
        const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (data?.quota && typeof data.quota === 'object') {
          setQuota(data.quota as AiQuotaInfo);
        }
        if (res.status === 401) {
          openAuthModal('signin');
          throw new Error((data?.message as string) || 'Please sign in to use AI Assistant.');
        }
        if (res.status === 403) {
          if (data?.errorType === 'ai_not_allowlisted') {
            setAccessState(data.reason === 'allowlist_empty' ? 'allowlist_empty' : 'not_in_allowlist');
            setAccessMessage((data.message as string) || 'AI access is restricted to approved users.');
            throw new Error((data.message as string) || 'Your account is not approved for AI access.');
          }
          openAuthModal('verify');
          throw new Error((data?.message as string) || 'Please verify your email to use AI Assistant.');
        }
        if (!res.ok || !data) {
          throw new Error((data?.message as string) || `AI Assistant returned HTTP ${res.status}`);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: createId('ai_a'),
            role: 'assistant',
            mode: targetMode,
            model: typeof data.model === 'string' ? data.model : selectedModel,
            text: String(data.reply || ''),
            proposedCode: typeof data.proposedCode === 'string' && data.proposedCode.trim() ? data.proposedCode : undefined,
            reviewIssues: Array.isArray(data.reviewIssues) ? (data.reviewIssues as AiReviewIssue[]) : undefined,
          },
        ]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setLoading(false);
    }
  };

  const activeTier: 'flashlite' | 'gemma' = selectedModel.startsWith('gemma-') ? 'gemma' : 'flashlite';
  const activeTierLabel = activeTier === 'gemma' ? 'Gemma' : 'Flash-Lite';
  const activeTierQuota: AiTierQuota = quota?.[activeTier] ?? {
    limit: aiStatus.rpdLimits[activeTier],
    used: 0,
    remaining: aiStatus.rpdLimits[activeTier],
  };
  const quotaPct =
    activeTierQuota.limit > 0
      ? Math.min(100, Math.round((activeTierQuota.used / activeTierQuota.limit) * 100))
      : 0;
  const isQuotaExhausted = Boolean(quota && activeTierQuota.remaining <= 0);

  return (
    <div className="h-full flex flex-col text-xs overflow-hidden">
      {/* Header Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <Bot className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <span className="font-semibold">AI Workspace Assistant</span>
          {aiStatus.checked && (
            <StatusIndicator
              tone={aiStatus.configured ? 'ok' : 'warn'}
              label={aiStatus.configured ? 'Connected' : 'Not Configured'}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isAiAdmin && (
            <Button
              size="xs"
              variant="secondary"
              title="Open Admin settings"
              onClick={() => window.dispatchEvent(new Event('yuzu-open-ai-admin'))}
            >
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Admin settings</span>
            </Button>
          )}
          <select
            aria-label="AI Model"
            title="Select AI Model"
            value={selectedModel}
            onChange={(e) =>
              ctx.updateGlobalSettings((prev) => ({
                ...prev,
                aiModel: e.target.value as AiModelId,
              }))
            }
            className="px-2 py-1 border text-[11px] outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {AI_MODEL_OPTIONS.map((m) => (
              <option key={m.id} value={m.id} title={m.description}>
                {m.shortLabel}
              </option>
            ))}
          </select>
          <select
            aria-label="AI Assistant Mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as AiActionMode)}
            className="px-2 py-1 border text-[11px] outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <option value="chat">Chat / Q&A</option>
            <option value="explain">Explain Code</option>
            <option value="debug">Debug Error</option>
            <option value="generate">Generate C++</option>
            <option value="refactor">Refactor</option>
            <option value="comments">Add Comments</option>
            <option value="complexity">Time / Space Complexity</option>
            <option value="testcases">Generate Test Cases</option>
            <option value="review">Code Review</option>
            <option value="layout">AI Layout Assistant</option>
          </select>
        </div>
      </div>

      {/* Daily RPD Quota Bar (Signed-in Verified Accounts) */}
      {canUseAi && aiStatus.configured && (
        <div
          className="px-3 py-1.5 border-b flex flex-col gap-1 shrink-0"
          style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
        >
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span style={{ color: 'var(--yuzu-text-muted)' }}>Daily RPD ({activeTierLabel})</span>
            <span
              className="font-semibold"
              style={{
                color: isQuotaExhausted
                  ? 'var(--yuzu-red)'
                  : quotaPct >= 80
                  ? 'var(--yuzu-warning)'
                  : 'var(--yuzu-text)',
              }}
            >
              {activeTierQuota.remaining} / {activeTierQuota.limit} requests left
            </span>
          </div>
          <div
            className="w-full h-1 overflow-hidden"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}
          >
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${quotaPct}%`,
                backgroundColor: isQuotaExhausted
                  ? 'var(--yuzu-red)'
                  : quotaPct >= 80
                  ? 'var(--yuzu-warning)'
                  : 'var(--yuzu-accent)',
              }}
            />
          </div>
        </div>
      )}

      {/* Server Config Notice (No API Key UI) */}
      {aiStatus.checked && !aiStatus.configured && (
        <div className="p-2.5 border-b shrink-0" style={{ borderColor: 'var(--yuzu-border)' }}>
          <Notification
            kind="warn"
            title="AI Service Unavailable"
            message="GEMINI_API_KEY is not set in the server environment. Coding, execution, Git, and layouts continue working normally."
          />
        </div>
      )}

      {/* Pending Editor Selection Confirmation Card */}
      {canUseAi && ctx.pendingAiSelection && (
        <div
          className="px-3 py-2 border-b flex items-center justify-between gap-2 text-[11px] shrink-0"
          style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
        >
          <div className="min-w-0">
            <div className="font-semibold truncate">
              Selection attached: {ctx.pendingAiSelection.fileName} (Ln {ctx.pendingAiSelection.lineFrom}–{ctx.pendingAiSelection.lineTo})
            </div>
            <div className="font-mono truncate opacity-80">{ctx.pendingAiSelection.selection.slice(0, 80)}</div>
          </div>
          <Button size="xs" variant="secondary" onClick={() => ctx.setPendingAiSelection(null)}>
            Clear
          </Button>
        </div>
      )}

      {/* Quick Action Strip */}
      <div
        className="px-2.5 py-1.5 border-b flex flex-wrap items-center gap-1 shrink-0"
        style={{ borderColor: 'var(--yuzu-hairline)' }}
      >
        {(
          [
            ['explain', 'Explain'],
            ['debug', 'Debug Error'],
            ['review', 'Code Review'],
            ['complexity', 'Complexity'],
            ['refactor', 'Refactor'],
            ['testcases', 'Tests'],
            ['layout', 'Layout AI'],
          ] as Array<[AiActionMode, string]>
        ).map(([act, label]) => (
          <button
            key={act}
            type="button"
            disabled={loading || !canUseAi || isQuotaExhausted}
            onClick={() => {
              setMode(act);
              if (act !== 'layout') {
                void handleSend(act, prompt.trim() || `Run ${label} on ${activeFile?.name || 'active code'}`);
              }
            }}
            className="px-2 py-0.5 border text-[11px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
            style={{
              backgroundColor: mode === act ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
              borderColor: mode === act ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Messages Stream or Sign-In Gate */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {!authReady ? (
          <LoadingIndicator label="Checking account status..." />
        ) : !user ? (
          <div
            className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Sign in required for AI Assistant</span>
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              AI code reviews, debugging, and layout generation require a signed-in account. Signed-in users get{' '}
              <span className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Flash-Lite: {aiStatus.rpdLimits.flashlite}/day · Gemma: {aiStatus.rpdLimits.gemma}/day
              </span>{' '}
              and automatic cloud sync for layouts, themes, and connections.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={() => openAuthModal('signin')}>
                <LogIn className="w-3.5 h-3.5" />
                Sign in / Create Account
              </Button>
            </div>
          </div>
        ) : !user.emailVerified ? (
          <div
            className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-warning-soft)', borderColor: 'var(--yuzu-warning)' }}
          >
            <div className="flex items-center gap-2 font-semibold">
              <MailCheck className="w-4 h-4" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
              <span>Verify your email to unlock AI</span>
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              Verify your email address ({user.email}) to use the AI Assistant (Flash-Lite {aiStatus.rpdLimits.flashlite}/day, Gemma {aiStatus.rpdLimits.gemma}/day) and cloud sync.
            </p>
            <Button variant="primary" size="sm" onClick={() => openAuthModal('verify')}>
              <MailCheck className="w-3.5 h-3.5" />
              Complete Email Verification
            </Button>
          </div>
        ) : isAllowlistDenied ? (
          <div
            className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="w-4 h-4" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
              <span>AI Access Restricted to Approved Users</span>
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              {accessMessage || 'Only accounts explicitly approved by the author can use AI features.'}{' '}
              Signed in as <span className="font-mono" style={{ color: 'var(--yuzu-text)' }}>{user.email || user.uid}</span>.
            </p>

            {myRequest?.status === 'pending' && (
              <div
                className="p-2.5 border text-[11px] rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-accent)' }}
              >
                <span className="font-semibold">申請ステータス: 承認待ち</span>
                {myRequest.note && (
                  <div className="mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                    メモ: {myRequest.note}
                  </div>
                )}
              </div>
            )}

            {myRequest?.status === 'rejected' && (
              <div
                className="p-2.5 border text-[11px] rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-red-soft)', borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
              >
                前回の申請は却下されました。必要に応じて再度申請できます。
              </div>
            )}

            {user.email && (
              <form onSubmit={(e) => void handleSubmitAccessRequest(e)} className="space-y-2 pt-1">
                <input
                  type="text"
                  maxLength={200}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="管理者へのメッセージ（任意: 用途や名前など）"
                  className="w-full px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" variant="primary" size="sm" disabled={submittingRequest}>
                    {myRequest ? '申請内容を更新' : '利用を申請する'}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void refreshQuota(true)}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-check Access
                  </Button>
                </div>
              </form>
            )}

            {!user.email && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => void refreshQuota(true)}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-check Access
                </Button>
              </div>
            )}

            {requestFeedback && (
              <div className="text-[11px]" style={{ color: 'var(--yuzu-accent)' }}>
                {requestFeedback}
              </div>
            )}
          </div>
        ) : !aiEnabled ? (
          <div
            className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-warning-soft)', borderColor: 'var(--yuzu-warning)' }}
          >
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="w-4 h-4" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
              <span>AI Assistant is Currently Paused</span>
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              The administrator has temporarily paused AI requests across the workspace. Coding, execution, Git, and layouts continue working normally.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {isAiAdmin && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => window.dispatchEvent(new Event('yuzu-open-ai-admin'))}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Open Admin settings
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => void refreshQuota(true)}>
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Status
              </Button>
            </div>
          </div>
        ) : accessState === 'checking' ? (
          <LoadingIndicator label="Verifying AI access permissions..." />
        ) : accessState === 'error' ? (
          <div
            className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-red-soft)', borderColor: 'var(--yuzu-red)' }}
          >
            <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--yuzu-red)' }}>
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>AI権限を確認できませんでした</span>
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              {accessMessage || 'サーバーとの通信中にエラーが発生しました。再試行してください。'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={() => void refreshQuota(true)}>
                <RefreshCw className="w-3.5 h-3.5" />
                再試行
              </Button>
              {accessErrorNeedsSignIn && (
                <Button variant="secondary" size="sm" onClick={() => openAuthModal('signin')}>
                  <LogIn className="w-3.5 h-3.5" />
                  再ログイン
                </Button>
              )}
              {isAiAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => window.dispatchEvent(new Event('yuzu-open-ai-admin'))}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin settings
                </Button>
              )}
            </div>
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-5 h-5" />}
            title="YuzuCode AI Assistant"
            description="Ask a question, select lines in the Code Editor and click Send to AI, run a C++ Code Review, or describe an ideal workspace in AI Layout Assistant."
          />
        ) : null}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className="border p-2.5 space-y-2 rounded-[var(--yuzu-card-radius)]"
            style={{
              backgroundColor: msg.role === 'user' ? 'var(--yuzu-surface-alt)' : 'var(--yuzu-bg)',
              borderColor: 'var(--yuzu-hairline)',
            }}
          >
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
              <span className="font-semibold uppercase tracking-wide">
                {msg.role === 'user'
                  ? 'You'
                  : `AI Assistant · ${
                      AI_MODEL_OPTIONS.find((m) => m.id === msg.model)?.shortLabel || msg.model || 'Gemini'
                    }`}{' '}
                · {msg.mode}
              </span>
            </div>
            <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>

            {msg.reviewIssues && msg.reviewIssues.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <div className="font-semibold text-[11px]">Review Findings ({msg.reviewIssues.length})</div>
                {msg.reviewIssues.map((iss, idx) => (
                  <div
                    key={idx}
                    className="p-2 border text-[11px] flex items-start justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold">
                        <span
                          style={{
                            color:
                              iss.severity === 'error'
                                ? 'var(--yuzu-red)'
                                : iss.severity === 'warn'
                                ? 'var(--yuzu-accent)'
                                : 'var(--yuzu-info)',
                          }}
                        >
                          [{iss.severity.toUpperCase()}]
                        </span>{' '}
                        {iss.title}
                      </div>
                      <div style={{ color: 'var(--yuzu-text-muted)' }}>{iss.detail}</div>
                    </div>
                    {typeof iss.line === 'number' && activeFile && (
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => ctx.jumpToFileLine(activeFile.id, iss.line!)}
                      >
                        Ln {iss.line}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {msg.proposedCode && activeFile && (
              <div className="space-y-2 pt-1.5 border-t" style={{ borderColor: 'var(--yuzu-border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[11px]">Proposed Code Changes ({activeFile.name})</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => navigator.clipboard?.writeText(msg.proposedCode || '')}
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </Button>
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => {
                        ctx.updateProject((p) => ({
                          ...p,
                          files: p.files.map((f) =>
                            f.id === activeFile.id ? { ...f, content: msg.proposedCode || f.content, updatedAt: Date.now() } : f
                          ),
                        }));
                        setAppliedMsgId(msg.id);
                      }}
                    >
                      <Check className="w-3 h-3" />
                      {appliedMsgId === msg.id ? 'Applied' : 'Apply to Active File'}
                    </Button>
                  </div>
                </div>
                <pre
                  className="p-2 border font-mono text-[11px] max-h-44 overflow-auto rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-editor-bg)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  {msg.proposedCode}
                </pre>
              </div>
            )}

            {msg.proposedLayout && (
              <div
                className="p-2.5 border space-y-2 rounded-[var(--yuzu-card-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-accent)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{msg.proposedLayout.layoutName}</span>
                  <Button
                    size="xs"
                    variant="primary"
                    onClick={() => ctx.applySavedLayout(msg.proposedLayout!.layout, true)}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    Apply Layout
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {msg.proposedLayout.layout.slots.map((s, idx) => (
                    <span key={idx} className="px-1.5 py-0.5 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      {s.widgetTypes.join(' + ')} ({s.colSpan}×{s.rowSpan})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}

        {loading && <LoadingIndicator label="Generating response..." />}
      </div>

      {errorMsg && (
        <div
          className="px-3 py-1.5 border-t text-[11px] flex items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-red-soft)', borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
        >
          <span className="truncate">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Composer */}
      <div className="p-2.5 border-t space-y-2 shrink-0" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface-alt)' }}>
        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeWholeFile}
              onChange={(e) => setIncludeWholeFile(e.target.checked)}
            />
            <span>Include active file ({activeFile?.name || 'none'})</span>
          </label>
          {lastDiagnostic && mode !== 'layout' && (
            <span style={{ color: 'var(--yuzu-red)' }}>Error context ready</span>
          )}
        </div>
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            disabled={!canUseAi || loading || isQuotaExhausted}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={
              !user || !user.emailVerified
                ? 'Sign in with a verified account to ask AI...'
                : isAllowlistDenied
                ? 'AI access is restricted to approved accounts...'
                : accessState === 'checking'
                ? 'Checking AI access permissions...'
                : accessState === 'error'
                ? 'AI permission check failed. Click retry above.'
                : isQuotaExhausted
                ? `Daily ${activeTierLabel} limit reached (${activeTierQuota.limit}/day). Switch model or wait for UTC reset.`
                : mode === 'layout'
                ? 'e.g. Give me a competitive programming debugging cockpit...'
                : 'Ask AI about this code... (Ctrl+Enter to send)'
            }
            className="flex-1 px-2.5 py-1.5 border text-xs outline-none resize-none disabled:opacity-50 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          />
          <Button
            variant="primary"
            size="sm"
            disabled={!canUseAi || loading || isQuotaExhausted}
            onClick={() => void handleSend()}
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Global Project Search Widget                                    */
/* ------------------------------------------------------------------ */

export function GlobalSearchWidget({ ctx }: { ctx: IdeActionsContext }) {
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);

  const searchResult = useMemo(
    () => searchProjectFiles(ctx.project.files, query, { caseSensitive, useRegex }),
    [ctx.project.files, query, caseSensitive, useRegex]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, { fileId: string; fileName: string; hits: typeof searchResult.matches }>();
    for (const m of searchResult.matches) {
      const existing = map.get(m.fileId) || { fileId: m.fileId, fileName: m.fileName, hits: [] };
      existing.hits.push(m);
      map.set(m.fileId, existing);
    }
    return Array.from(map.values());
  }, [searchResult.matches]);

  return (
    <div className="h-full flex flex-col text-xs overflow-hidden">
      <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface-alt)' }}>
        <div className="flex items-center gap-1.5">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search across project files..."
            ariaLabel="Global project search"
            className="flex-1"
          />
          <Button
            size="xs"
            variant="secondary"
            active={caseSensitive}
            onClick={() => setCaseSensitive((v) => !v)}
            title="Case Sensitive"
          >
            Aa
          </Button>
          <Button
            size="xs"
            variant="secondary"
            active={useRegex}
            onClick={() => setUseRegex((v) => !v)}
            title="Use Regular Expression"
          >
            .*
          </Button>
        </div>
        {searchResult.error ? (
          <div className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
            Regex error: {searchResult.error}
          </div>
        ) : (
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            {query
              ? `${searchResult.matches.length} match${searchResult.matches.length === 1 ? '' : 'es'} across ${grouped.length} file${grouped.length === 1 ? '' : 's'}`
              : `Searching ${ctx.project.files.length} project file(s)`}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {!query ? (
          <EmptyState
            icon={<Search className="w-5 h-5" />}
            title="Global Search"
            description="Search across every C++ file in this project. Click any match to open and jump directly to that line."
          />
        ) : grouped.length === 0 ? (
          <div className="p-6 text-center text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
            No matches found for "{query}".
          </div>
        ) : (
          grouped.map((g) => (
            <div key={g.fileId} className="border overflow-hidden rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <div
                className="px-2.5 py-1.5 border-b flex items-center justify-between font-mono font-semibold text-[11px]"
                style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <FileCode2 className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} />
                  {g.fileName}
                </span>
                <span className="tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {g.hits.length}
                </span>
              </div>
              <div>
                {g.hits.map((hit, idx) => (
                  <button
                    key={`${hit.lineNumber}-${idx}`}
                    type="button"
                    onClick={() => ctx.jumpToFileLine(hit.fileId, hit.lineNumber)}
                    className="w-full px-2.5 py-1 text-left font-mono text-[11px] border-b last:border-b-0 flex items-center gap-2 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <span className="w-8 text-right shrink-0 tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {hit.lineNumber}
                    </span>
                    <span className="truncate">{hit.lineText.trim()}</span>
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Code Outline Widget                                             */
/* ------------------------------------------------------------------ */

export function CodeOutlineWidget({ ctx }: { ctx: IdeActionsContext }) {
  const [filter, setFilter] = useState('');
  const activeFile = useMemo(
    () => ctx.project.files.find((f) => f.id === ctx.project.activeFileId) || ctx.project.files[0] || null,
    [ctx.project.files, ctx.project.activeFileId]
  );

  const symbols = useMemo(() => {
    if (!activeFile) return [];
    const list = parseCppOutline(activeFile.content);
    const q = filter.trim().toLowerCase();
    return q ? list.filter((s) => s.name.toLowerCase().includes(q) || s.kind.includes(q)) : list;
  }, [activeFile, filter]);

  const kindColor = (kind: string) => {
    if (kind === 'class' || kind === 'struct') return 'var(--yuzu-green)';
    if (kind === 'namespace') return 'var(--yuzu-info)';
    if (kind === 'enum') return 'var(--yuzu-warning)';
    return 'var(--yuzu-accent)';
  };

  return (
    <div className="h-full flex flex-col text-xs overflow-hidden">
      <div className="p-2 border-b space-y-1.5 shrink-0" style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface-alt)' }}>
        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
          <span className="font-semibold truncate">{activeFile ? activeFile.name : 'No active file'}</span>
          <span className="tabular-nums">{symbols.length} symbols</span>
        </div>
        <SearchInput value={filter} onChange={setFilter} placeholder="Filter symbols..." ariaLabel="Filter outline symbols" />
      </div>

      <div className="flex-1 overflow-y-auto">
        {!activeFile ? (
          <EmptyState icon={<ListTree className="w-5 h-5" />} title="No File Selected" description="Select a C++ file to inspect functions, classes, and structs." />
        ) : symbols.length === 0 ? (
          <EmptyState icon={<ListTree className="w-5 h-5" />} title="No Symbols Found" description="Define functions, structs, classes, or namespaces to jump quickly." />
        ) : (
          symbols.map((sym) => (
            <button
              key={sym.id}
              type="button"
              onClick={() => ctx.jumpToFileLine(activeFile.id, sym.line)}
              className="w-full px-2.5 py-1.5 border-b text-left flex items-center justify-between gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--yuzu-border)', paddingLeft: `${10 + sym.depth * 12}px` }}
            >
              <div className="min-w-0 flex items-center gap-2">
                <span
                  className="font-mono text-[10px] font-bold uppercase w-6 shrink-0"
                  style={{ color: kindColor(sym.kind) }}
                >
                  {sym.kind.slice(0, 3)}
                </span>
                <span className="font-mono text-xs font-medium truncate">{sym.signature}</span>
              </div>
              <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }}>
                :{sym.line}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Side-by-Side Diff Viewer Widget                                 */
/* ------------------------------------------------------------------ */

export function DiffViewerWidget({ ctx }: { ctx: IdeActionsContext }) {
  const files = ctx.project.files;
  const [leftId, setLeftId] = useState<string>(files[0]?.id || 'custom');
  const [rightId, setRightId] = useState<string>(files[1]?.id || files[0]?.id || 'custom');
  const [customLeft, setCustomLeft] = useState('');
  const [customRight, setCustomRight] = useState('');
  const [changeCursor, setChangeCursor] = useState(0);

  const leftCode =
    leftId === 'custom' ? customLeft : files.find((f) => f.id === leftId)?.content ?? '';
  const rightCode =
    rightId === 'custom' ? customRight : files.find((f) => f.id === rightId)?.content ?? '';

  const rows = useMemo(() => computeSideBySideDiff(leftCode, rightCode), [leftCode, rightCode]);
  const changeIndices = useMemo(
    () => rows.map((r, idx) => (r.type !== 'same' ? idx : -1)).filter((i) => i >= 0),
    [rows]
  );

  const stepChange = (dir: -1 | 1) => {
    if (changeIndices.length === 0) return;
    setChangeCursor((curr) => (curr + dir + changeIndices.length) % changeIndices.length);
  };

  const activeChangeRow = changeIndices[changeCursor] ?? -1;

  return (
    <div className="h-full flex flex-col text-xs overflow-hidden">
      <div
        className="px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <select
            aria-label="Left comparison source"
            value={leftId}
            onChange={(e) => setLeftId(e.target.value)}
            className="px-2 py-1 border text-[11px] outline-none rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                Left: {f.name}
              </option>
            ))}
            <option value="custom">Left: Custom Text</option>
          </select>

          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              setLeftId(rightId);
              setRightId(leftId);
            }}
            title="Swap left and right"
          >
            <ArrowLeftRight className="w-3 h-3" />
          </Button>

          <select
            aria-label="Right comparison source"
            value={rightId}
            onChange={(e) => setRightId(e.target.value)}
            className="px-2 py-1 border text-[11px] outline-none rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                Right: {f.name}
              </option>
            ))}
            <option value="custom">Right: Custom Text</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 tabular-nums text-[11px]">
          <span style={{ color: 'var(--yuzu-text-muted)' }}>
            {changeIndices.length} diff line(s)
          </span>
          <Button size="xs" variant="secondary" disabled={changeIndices.length === 0} onClick={() => stepChange(-1)}>
            <ChevronUp className="w-3 h-3" />
          </Button>
          <Button size="xs" variant="secondary" disabled={changeIndices.length === 0} onClick={() => stepChange(1)}>
            <ChevronDown className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {(leftId === 'custom' || rightId === 'custom') && (
        <div className="grid grid-cols-2 gap-2 p-2 border-b shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          {leftId === 'custom' ? (
            <textarea
              rows={3}
              value={customLeft}
              onChange={(e) => setCustomLeft(e.target.value)}
              placeholder="Paste left text..."
              className="p-1.5 border font-mono text-[11px] resize-none outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
          ) : (
            <div />
          )}
          {rightId === 'custom' ? (
            <textarea
              rows={3}
              value={customRight}
              onChange={(e) => setCustomRight(e.target.value)}
              placeholder="Paste right text..."
              className="p-1.5 border font-mono text-[11px] resize-none outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
          ) : (
            <div />
          )}
        </div>
      )}

      <div className="flex-1 overflow-auto font-mono text-[11px]">
        {rows.map((row, idx) => {
          const isFocused = idx === activeChangeRow;
          const leftBg =
            row.type === 'removed' || row.type === 'modified' ? 'var(--yuzu-red-soft)' : 'transparent';
          const rightBg =
            row.type === 'added' || row.type === 'modified' ? 'var(--yuzu-green-soft)' : 'transparent';

          return (
            <div
              key={idx}
              className="grid grid-cols-2 border-b"
              style={{
                borderColor: 'var(--yuzu-border)',
                outline: isFocused ? '1px solid var(--yuzu-accent)' : 'none',
              }}
            >
              <div className="flex items-start border-r min-w-0" style={{ borderColor: 'var(--yuzu-border)', backgroundColor: leftBg }}>
                <span className="w-8 px-1.5 py-0.5 text-right shrink-0 select-none opacity-60 tabular-nums">
                  {row.leftLineNum ?? ''}
                </span>
                <pre className="px-2 py-0.5 whitespace-pre-wrap break-all flex-1">{row.leftText}</pre>
              </div>
              <div className="flex items-start min-w-0" style={{ backgroundColor: rightBg }}>
                <span className="w-8 px-1.5 py-0.5 text-right shrink-0 select-none opacity-60 tabular-nums">
                  {row.rightLineNum ?? ''}
                </span>
                <pre className="px-2 py-0.5 whitespace-pre-wrap break-all flex-1">{row.rightText}</pre>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Real Sandboxed Git Client Widget                                */
/* ------------------------------------------------------------------ */

interface GitFileEntry {
  path: string;
  indexStatus: string;
  workTreeStatus: string;
  status: string;
}

interface GitCommitEntry {
  hash: string;
  shortHash: string;
  author: string;
  timestamp: number;
  message: string;
}

interface GitStatusPayload {
  initialized: boolean;
  branch: string;
  branches: string[];
  files: GitFileEntry[];
  commits: GitCommitEntry[];
}

export function GitClientWidget({ ctx }: { ctx: IdeActionsContext }) {
  const { user, openAuthModal } = useAuth();
  const [status, setStatus] = useState<GitStatusPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [commitMsg, setCommitMsg] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [selectedDiff, setSelectedDiff] = useState<{ path: string; diff: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const latestSnapshotRef = useRef({
    projectId: ctx.project.id,
    files: ctx.project.files,
  });
  latestSnapshotRef.current = {
    projectId: ctx.project.id,
    files: ctx.project.files,
  };

  const getSyncPayload = useCallback(() => {
    const snap = latestSnapshotRef.current;
    return {
      projectId: snap.projectId,
      files: snap.files.map((f) => ({ name: f.name, content: f.content })),
    };
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!user || !user.emailVerified) {
      throw new Error('Sign in with a verified email account to use the Git sandbox.');
    }
    const token = await user.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }, [user]);

  const refreshGit = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setStatus(null);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/git/sync-status', {
        method: 'POST',
        headers,
        body: JSON.stringify(getSyncPayload()),
      });
      const data = (await res.json()) as GitStatusPayload & { message?: string };
      if (!res.ok) throw new Error(data.message || 'Git sync failed');
      setStatus(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Git status failed.');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, getSyncPayload, user]);

  useEffect(() => {
    setStatus(null);
    setSelectedDiff(null);
    if (!user?.uid || !user.emailVerified) return;
    void refreshGit();
  }, [ctx.project.id, ctx.project.files.length, user?.uid, user?.emailVerified, refreshGit]);

  useEffect(() => {
    if (!user?.uid || !user.emailVerified) return;
    const onSaved = () => {
      void refreshGit();
    };
    window.addEventListener('yuzu-project-saved', onSaved);
    return () => window.removeEventListener('yuzu-project-saved', onSaved);
  }, [refreshGit, user?.uid, user?.emailVerified]);

  const callGitAction = async (endpoint: string, extra: Record<string, unknown> = {}) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...getSyncPayload(), ...extra }),
      });
      const data = (await res.json()) as GitStatusPayload & {
        message?: string;
        branchFiles?: Array<{ name: string; content: string }>;
      };
      if (!res.ok) throw new Error(data.message || `Git operation failed`);
      setStatus(data);

      if (Array.isArray(data.branchFiles)) {
        const branchFiles = data.branchFiles;
        ctx.updateProject((p) => {
          const updatedFiles = branchFiles.map((bf, idx) => {
            const existing = p.files.find((ef) => ef.name === bf.name);
            return {
              id: existing?.id || createId('file'),
              name: bf.name,
              content: bf.content,
              order: idx,
              updatedAt: Date.now(),
            };
          });
          return {
            ...p,
            files: updatedFiles,
            activeFileId: updatedFiles[0]?.id || null,
          };
        });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Git error');
    } finally {
      setLoading(false);
    }
  };

  const inspectFileDiff = async (filePath: string, staged: boolean) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/git/diff', {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId: latestSnapshotRef.current.projectId, filePath, staged }),
      });
      const data = (await res.json()) as { filePath?: string; diff?: string; message?: string };
      if (!res.ok) throw new Error(data.message || 'Diff failed');
      setSelectedDiff({ path: filePath, diff: data.diff || '' });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to inspect diff.');
    }
  };

  if (!user || !user.emailVerified) {
    return (
      <EmptyState
        icon={<Lock className="w-5 h-5" />}
        title={user ? 'Email Verification Required' : 'Sign In Required'}
        description="Per-project Git sandboxes are isolated per verified account."
        action={
          <Button variant="primary" onClick={() => openAuthModal(user ? 'verify' : 'signin')}>
            <LogIn className="w-3.5 h-3.5" />
            {user ? 'Verify Email' : 'Sign In'}
          </Button>
        }
      />
    );
  }

  if (!status && loading) {
    return <LoadingIndicator label="Checking Git repository..." />;
  }

  if (!status?.initialized) {
    return (
      <EmptyState
        icon={<GitBranch className="w-5 h-5" />}
        title="Git Not Initialized"
        description="Initialize a local sandbox Git repository for this project to stage files, inspect diffs, commit snapshots, and switch branches."
        action={
          <Button variant="primary" onClick={() => void callGitAction('/api/git/init')}>
            <GitBranch className="w-3.5 h-3.5" />
            Initialize Repository
          </Button>
        }
      />
    );
  }

  const stagedFiles = status.files.filter(
    (f) => f.indexStatus !== ' ' && f.indexStatus !== '?'
  );
  const unstagedFiles = status.files.filter(
    (f) => f.workTreeStatus !== ' ' || f.indexStatus === '?'
  );

  return (
    <div className="h-full flex flex-col text-xs overflow-hidden">
      {/* Branch & Refresh Header */}
      <div
        className="px-2.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-1.5">
          <GitBranch className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} />
          <select
            aria-label="Git current branch"
            value={status.branch}
            onChange={(e) => void callGitAction('/api/git/checkout', { branch: e.target.value })}
            className="px-2 py-1 border text-[11px] font-mono outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {status.branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <input
            type="text"
            value={newBranchName}
            onChange={(e) => setNewBranchName(e.target.value)}
            placeholder="new-branch"
            className="w-24 px-2 py-1 border text-[11px] font-mono outline-none rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          />
          <Button
            size="xs"
            variant="secondary"
            disabled={!newBranchName.trim() || loading}
            onClick={() => {
              const name = newBranchName.trim();
              setNewBranchName('');
              void callGitAction('/api/git/branch', { name, checkout: true });
            }}
          >
            <Plus className="w-3 h-3" />
            Branch
          </Button>
          <Button size="xs" variant="ghost" onClick={() => void refreshGit()} title="Sync & Refresh Git Status">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div
          className="px-3 py-1.5 border-b text-[11px] shrink-0"
          style={{ backgroundColor: 'var(--yuzu-red-soft)', borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
        >
          {errorMsg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {/* Commit Composer */}
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && commitMsg.trim()) {
                  const msg = commitMsg.trim();
                  setCommitMsg('');
                  void callGitAction('/api/git/commit', { message: msg });
                }
              }}
              placeholder="Commit message..."
              className="flex-1 px-2.5 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
            <Button
              variant="primary"
              size="sm"
              disabled={!commitMsg.trim() || stagedFiles.length === 0 || loading}
              onClick={() => {
                const msg = commitMsg.trim();
                setCommitMsg('');
                void callGitAction('/api/git/commit', { message: msg });
              }}
            >
              <GitCommit className="w-3.5 h-3.5" />
              Commit
            </Button>
          </div>
          {stagedFiles.length === 0 && unstagedFiles.length > 0 && (
            <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
              Stage at least one file before committing.
            </div>
          )}
        </div>

        {/* Staged Changes */}
        <div className="border overflow-hidden rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <div
            className="px-2.5 py-1.5 border-b flex items-center justify-between text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span>Staged Changes ({stagedFiles.length})</span>
            {stagedFiles.length > 0 && (
              <button
                type="button"
                onClick={() => void callGitAction('/api/git/unstage', { all: true })}
                className="underline cursor-pointer"
                style={{ color: 'var(--yuzu-accent)' }}
              >
                Unstage All
              </button>
            )}
          </div>
          {stagedFiles.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
              No staged changes.
            </div>
          ) : (
            stagedFiles.map((f) => (
              <div
                key={`staged-${f.path}`}
                className="px-2.5 py-1.5 border-b last:border-b-0 flex items-center justify-between gap-2 font-mono text-[11px]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <button
                  type="button"
                  onClick={() => void inspectFileDiff(f.path, true)}
                  className="truncate text-left hover:underline cursor-pointer"
                >
                  <span style={{ color: 'var(--yuzu-green)' }}>[{f.indexStatus}]</span> {f.path}
                </button>
                <Button size="xs" variant="secondary" onClick={() => void callGitAction('/api/git/unstage', { paths: [f.path] })}>
                  Unstage
                </Button>
              </div>
            ))
          )}
        </div>

        {/* Working Tree Changes */}
        <div className="border overflow-hidden rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <div
            className="px-2.5 py-1.5 border-b flex items-center justify-between text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span>Changes ({unstagedFiles.length})</span>
            {unstagedFiles.length > 0 && (
              <button
                type="button"
                onClick={() => void callGitAction('/api/git/stage', { all: true })}
                className="underline cursor-pointer"
                style={{ color: 'var(--yuzu-accent)' }}
              >
                Stage All
              </button>
            )}
          </div>
          {unstagedFiles.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
              Working tree clean.
            </div>
          ) : (
            unstagedFiles.map((f) => (
              <div
                key={`work-${f.path}`}
                className="px-2.5 py-1.5 border-b last:border-b-0 flex items-center justify-between gap-2 font-mono text-[11px]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <button
                  type="button"
                  onClick={() => void inspectFileDiff(f.path, false)}
                  className="truncate text-left hover:underline cursor-pointer"
                >
                  <span style={{ color: 'var(--yuzu-accent)' }}>[{f.status === 'untracked' ? 'U' : f.workTreeStatus}]</span> {f.path}
                </button>
                <Button size="xs" variant="secondary" onClick={() => void callGitAction('/api/git/stage', { paths: [f.path] })}>
                  Stage
                </Button>
              </div>
            ))
          )}
        </div>

        {/* Selected Diff Preview */}
        {selectedDiff && (
          <div className="border overflow-hidden rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div
              className="px-2.5 py-1 border-b flex items-center justify-between text-[11px] font-mono font-semibold"
              style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span>Diff: {selectedDiff.path}</span>
              <button type="button" onClick={() => setSelectedDiff(null)} className="underline cursor-pointer">
                Close
              </button>
            </div>
            <pre className="p-2 font-mono text-[11px] overflow-x-auto max-h-40 whitespace-pre-wrap">
              {selectedDiff.diff}
            </pre>
          </div>
        )}

        {/* Commit History */}
        <div className="border overflow-hidden rounded-[var(--yuzu-card-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <div
            className="px-2.5 py-1.5 border-b text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            Commit History ({status.commits.length})
          </div>
          {status.commits.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
              No commits yet. Stage files and commit above.
            </div>
          ) : (
            status.commits.map((c) => (
              <div
                key={c.hash}
                className="px-2.5 py-1.5 border-b last:border-b-0 flex items-start justify-between gap-2 text-[11px]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{c.message}</div>
                  <div style={{ color: 'var(--yuzu-text-subtle)' }}>
                    {c.author} · {new Date(c.timestamp).toLocaleString()}
                  </div>
                </div>
                <span className="font-mono shrink-0" style={{ color: 'var(--yuzu-accent)' }}>
                  {c.shortHash}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 6. Custom User Widget Renderer                                     */
/* ------------------------------------------------------------------ */

export function CustomUserWidget({
  widget,
  def,
  ctx,
}: {
  widget: WidgetInstance;
  def?: CustomWidgetDefinition;
  ctx: IdeActionsContext;
}) {
  const template = def?.template || 'note';
  const textValue =
    typeof widget.state.content === 'string' ? widget.state.content : def?.defaultContent || '';
  const items = Array.isArray(widget.state.items)
    ? (widget.state.items as Array<{ id: string; text: string; done: boolean }>)
    : [];
  const [itemInput, setItemInput] = useState('');

  if (template === 'checklist') {
    return (
      <div className="h-full flex flex-col p-3 gap-2 text-xs overflow-y-auto">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={itemInput}
            onChange={(e) => setItemInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && itemInput.trim()) {
                ctx.updateWidgetState(widget.id, {
                  items: [...items, { id: createId('chk'), text: itemInput.trim(), done: false }],
                });
                setItemInput('');
              }
            }}
            placeholder="Add checklist item..."
            className="flex-1 px-2 py-1 border outline-none rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          />
          <Button
            size="xs"
            variant="primary"
            onClick={() => {
              if (!itemInput.trim()) return;
              ctx.updateWidgetState(widget.id, {
                items: [...items, { id: createId('chk'), text: itemInput.trim(), done: false }],
              });
              setItemInput('');
            }}
          >
            Add
          </Button>
        </div>
        <div className="space-y-1">
          {items.map((it) => (
            <div key={it.id} className="flex items-center justify-between gap-2 p-1.5 border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={it.done}
                  onChange={() =>
                    ctx.updateWidgetState(widget.id, {
                      items: items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)),
                    })
                  }
                />
                <span className={`truncate ${it.done ? 'line-through opacity-55' : ''}`}>{it.text}</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  ctx.updateWidgetState(widget.id, { items: items.filter((x) => x.id !== it.id) })
                }
                aria-label="Remove item"
                className="p-0.5 cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
                style={{ color: 'var(--yuzu-red)' }}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-2.5 gap-2 text-xs">
      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
        <span>{def?.description || 'Custom workspace widget'}</span>
        {template === 'snippet-pad' && (
          <Button size="xs" variant="primary" onClick={() => ctx.insertTextIntoActiveEditor(textValue)}>
            Insert to Editor
          </Button>
        )}
      </div>
      <textarea
        value={textValue}
        onChange={(e) => ctx.updateWidgetState(widget.id, { content: e.target.value })}
        placeholder="Enter content..."
        className="flex-1 w-full p-2.5 border outline-none resize-none font-mono rounded-[var(--yuzu-control-radius)]"
        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
      />
    </div>
  );
}
