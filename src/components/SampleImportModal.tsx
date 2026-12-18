import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FileInput,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  formatSamplesToRawText,
  ParsedSampleCase,
  parseSampleTestCases,
} from '../utils/sampleParser';
import { Button } from './ui';

interface SampleImportModalProps {
  open: boolean;
  existingCount: number;
  onClose: () => void;
  onImport: (params: {
    cases: ParsedSampleCase[];
    mode: 'append' | 'replace';
    loadFirstIntoStdin: boolean;
  }) => void;
}

const EXAMPLE_SAMPLE_TEXT = `入力例 1
Copy
3 5
1 2 3

出力例 1
Copy
6

入力例 2
Copy
2 10
4 5

出力例 2
Copy
9`;

export function SampleImportModal({
  open,
  existingCount,
  onClose,
  onImport,
}: SampleImportModalProps) {
  const { user, openAuthModal } = useAuth();
  const [problemUrl, setProblemUrl] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [fetchSuccessMsg, setFetchSuccessMsg] = useState('');
  const [rawText, setRawText] = useState('');
  const [fetchedSnapshot, setFetchedSnapshot] = useState<{
    text: string;
    cases: ParsedSampleCase[];
  } | null>(null);
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  const [loadFirstIntoStdin, setLoadFirstIntoStdin] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedCases = useMemo(() => {
    if (fetchedSnapshot && fetchedSnapshot.text === rawText) {
      return fetchedSnapshot.cases;
    }
    return parseSampleTestCases(rawText, 'Sample');
  }, [rawText, fetchedSnapshot]);

  if (!open) return null;

  const handleFetchFromUrl = async () => {
    const trimmedUrl = problemUrl.trim();
    if (!trimmedUrl || fetchingUrl) return;
    if (!user) {
      setFetchError('Please sign in with a verified account to fetch sample test cases from a URL.');
      openAuthModal('signin');
      return;
    }
    if (!user.emailVerified) {
      setFetchError('Please verify your email address before fetching sample test cases from a URL.');
      openAuthModal('verify');
      return;
    }

    setFetchingUrl(true);
    setFetchError('');
    setFetchSuccessMsg('');

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/samples/fetch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ url: trimmedUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        cases?: ParsedSampleCase[];
        title?: string;
        message?: string;
        errorType?: string;
      };

      if (res.status === 401 || data.errorType === 'auth_required' || data.errorType === 'invalid_auth_token') {
        setFetchError(data.message || 'Sign in required to fetch sample test cases.');
        openAuthModal('signin');
        return;
      }
      if (res.status === 403 && data.errorType === 'email_not_verified') {
        setFetchError(data.message || 'Email verification required to fetch sample test cases.');
        openAuthModal('verify');
        return;
      }

      if (!res.ok || !Array.isArray(data.cases) || data.cases.length === 0) {
        setFetchError(
          data.message ||
            'Could not fetch samples from this URL. Paste the sample text directly below instead.'
        );
        return;
      }

      const formatted = formatSamplesToRawText(data.cases, 'en');
      setFetchedSnapshot({ text: formatted, cases: data.cases });
      setRawText(formatted);
      const titleSuffix = data.title ? ` (${data.title})` : '';
      setFetchSuccessMsg(`Fetched ${data.cases.length} sample(s)${titleSuffix}`);
    } catch {
      setFetchError(
        'Failed to reach sample fetcher service. Paste the sample text directly below instead.'
      );
    } finally {
      setFetchingUrl(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const clip = await navigator.clipboard.readText();
        if (clip) {
          setFetchedSnapshot(null);
          setFetchSuccessMsg('');
          setRawText(clip);
        }
      }
    } catch {
      // Clipboard permission may be declined; textarea paste works directly
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-import-title"
      onClick={onClose}
    >
      <div
        className="yuzu-modal w-full max-w-2xl max-h-[88vh] border flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileInput className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="sample-import-title" className="font-display font-bold text-sm truncate">
                Import Sample Test Cases
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
            Fetch samples directly from a problem URL (AtCoder, AOJ, yukicoder, Codeforces) or paste sample text below.
          </p>

          {/* Fetch from Problem URL */}
          <div
            className="p-3 border space-y-2 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sample-import-url-input" className="font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>Fetch from Problem URL</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="sample-import-url-input"
                type="url"
                value={problemUrl}
                onChange={(e) => {
                  setProblemUrl(e.target.value);
                  if (fetchError) setFetchError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleFetchFromUrl();
                  }
                }}
                placeholder="https://atcoder.jp/contests/abc300/tasks/abc300_a"
                autoFocus
                className="flex-1 min-w-0 px-2.5 py-1.5 border font-mono text-[11px] outline-none rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-border)',
                  color: 'var(--yuzu-text)',
                }}
              />
              <Button
                size="sm"
                variant="primary"
                disabled={!problemUrl.trim() || fetchingUrl}
                onClick={() => void handleFetchFromUrl()}
              >
                {fetchingUrl ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <span>Fetch</span>
                )}
              </Button>
            </div>
            <p className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
              Supported: atcoder.jp, onlinejudge.u-aizu.ac.jp, yukicoder.me, codeforces.com
            </p>
            {fetchError && (
              <div
                role="alert"
                className="px-2.5 py-1.5 border flex items-start gap-2 text-[11px] rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-red-soft)',
                  borderColor: 'var(--yuzu-red)',
                  color: 'var(--yuzu-red)',
                }}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{fetchError}</span>
              </div>
            )}
            {fetchSuccessMsg && (
              <div
                className="px-2.5 py-1.5 border flex items-start gap-2 text-[11px] rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-active-tint)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-text)',
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>{fetchSuccessMsg}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="sample-import-textarea" className="font-semibold">
                Paste Sample Text
              </label>
              <div className="flex items-center gap-1.5">
                <Button size="xs" variant="secondary" onClick={() => void handlePasteFromClipboard()}>
                  <ClipboardPaste className="w-3 h-3" aria-hidden="true" />
                  Paste
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setFetchedSnapshot(null);
                    setFetchSuccessMsg('');
                    setFetchError('');
                    setRawText(EXAMPLE_SAMPLE_TEXT);
                  }}
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Load Example
                </Button>
                {rawText && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setFetchedSnapshot(null);
                      setFetchSuccessMsg('');
                      setRawText('');
                    }}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <textarea
              id="sample-import-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => {
                setFetchedSnapshot(null);
                setFetchSuccessMsg('');
                setRawText(e.target.value);
              }}
              placeholder={'Example:\n入力例 1\n3 5\n出力例 1\n8\n\n(Or Sample Input 1 / Sample Output 1, Input / Output, or --- separated blocks)'}
              className="w-full p-2.5 border font-mono text-[11px] outline-none resize-y rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor: 'var(--yuzu-border)',
                color: 'var(--yuzu-text)',
              }}
            />
          </div>

          {/* Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                {parsedCases.length > 0
                  ? `${parsedCases.length} sample case(s) detected`
                  : 'Preview'}
              </span>
            </div>

            {parsedCases.length === 0 ? (
              <div
                className="p-4 border text-center text-[11px] rounded-[var(--yuzu-card-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                }}
              >
                Fetch from a problem URL or paste sample text above to preview test cases.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {parsedCases.map((c, idx) => (
                  <div
                    key={`${c.name}-${idx}`}
                    className="p-2.5 border space-y-1.5 rounded-[var(--yuzu-card-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: 'var(--yuzu-hairline)',
                    }}
                  >
                    <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-accent)' }}>
                      {c.name}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div>
                        <div className="text-[10px] mb-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Input
                        </div>
                        <pre
                          className="p-1.5 border max-h-24 overflow-auto whitespace-pre-wrap break-words rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          {c.input || '(empty)'}
                        </pre>
                      </div>
                      <div>
                        <div className="text-[10px] mb-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Expected Output
                        </div>
                        <pre
                          className="p-1.5 border max-h-24 overflow-auto whitespace-pre-wrap break-words rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          {c.expectedOutput || '(empty)'}
                        </pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Import Options */}
          <div
            className="p-3 border space-y-2 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {existingCount > 0 && (
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="sample-import-mode"
                    checked={mode === 'append'}
                    onChange={() => setMode('append')}
                  />
                  <span>Append to existing</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="sample-import-mode"
                    checked={mode === 'replace'}
                    onChange={() => setMode('replace')}
                  />
                  <span>Replace existing</span>
                </label>
              </div>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={loadFirstIntoStdin}
                onChange={(e) => setLoadFirstIntoStdin(e.target.checked)}
              />
              <span>Also load Case 1 into Stdin</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex items-center justify-end gap-2 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <Button size="sm" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={parsedCases.length === 0}
            onClick={() => {
              if (parsedCases.length === 0) return;
              onImport({ cases: parsedCases, mode, loadFirstIntoStdin });
              setRawText('');
              setProblemUrl('');
              setFetchedSnapshot(null);
              setFetchSuccessMsg('');
              setFetchError('');
              onClose();
            }}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import {parsedCases.length} Case(s)</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
