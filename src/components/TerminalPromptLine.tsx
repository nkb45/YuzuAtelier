import React, { useEffect, useRef, useState } from 'react';

interface TerminalPromptLineProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onHistoryUp?: () => void;
  onHistoryDown?: () => void;
  ariaLabel: string;
  placeholder?: string;
  promptLabel?: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  allowMultiline?: boolean;
}

export function TerminalPromptLine({
  value,
  onChange,
  onSubmit,
  onHistoryUp,
  onHistoryDown,
  ariaLabel,
  placeholder = '',
  promptLabel = '$',
  inputRef: externalRef,
  allowMultiline = true,
}: TerminalPromptLineProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = externalRef ?? internalRef;
  const [isFocused, setIsFocused] = useState(false);
  const [caretPos, setCaretPos] = useState(value.length);

  useEffect(() => {
    setCaretPos((prev) => Math.max(0, Math.min(value.length, prev)));
  }, [value.length]);

  const syncCaret = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    const pos = el.selectionStart ?? el.value.length;
    setCaretPos(Math.max(0, Math.min(el.value.length, pos)));
  };

  const safeCaret = Math.max(0, Math.min(value.length, caretPos));
  const beforeCaret = value.slice(0, safeCaret);
  const atCaret = safeCaret < value.length ? value[safeCaret] : '';
  const afterCaret = safeCaret < value.length ? value.slice(safeCaret + 1) : '';
  const cursorAtLineEnd = !atCaret || atCaret === '\n';

  return (
    <div
      className="flex items-start gap-2 font-mono text-xs leading-relaxed cursor-text"
      onClick={() => textareaRef.current?.focus()}
    >
      <span
        className="select-none font-bold shrink-0 leading-relaxed"
        style={{ color: 'var(--yuzu-accent)' }}
      >
        {promptLabel}
      </span>

      <div className="relative flex-1 min-w-0">
        {/* Visual terminal stream mirror with blinking ■ block cursor */}
        <div
          aria-hidden="true"
          className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed min-h-[1.625em] pointer-events-none select-none"
          style={{ color: 'var(--yuzu-terminal-text)' }}
        >
          <span>{beforeCaret}</span>
          {cursorAtLineEnd ? (
            <>
              {isFocused && (
                <span
                  className="yuzu-term-cursor inline-block select-none"
                  style={{ color: 'var(--yuzu-terminal-text)' }}
                >
                  ■
                </span>
              )}
              {atCaret}
              {afterCaret}
            </>
          ) : (
            <>
              <span className="relative inline">
                {atCaret}
                {isFocused && (
                  <span
                    className="yuzu-term-cursor absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                    style={{
                      backgroundColor: 'var(--yuzu-terminal-text)',
                      color: 'var(--yuzu-terminal-bg)',
                    }}
                  >
                    {atCaret}
                  </span>
                )}
              </span>
              {afterCaret}
            </>
          )}
          {!isFocused && value.length === 0 && placeholder && (
            <span className="opacity-35 select-none">{placeholder}</span>
          )}
          {value.endsWith('\n') ? '\u200b' : null}
        </div>

        {/* Borderless, transparent-caret input capturing keystrokes & IME */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          aria-label={ariaLabel}
          onFocus={(e) => {
            setIsFocused(true);
            syncCaret(e.currentTarget);
          }}
          onBlur={() => setIsFocused(false)}
          onChange={(e) => {
            const nextVal = allowMultiline
              ? e.target.value
              : e.target.value.replace(/\r?\n/g, ' ');
            onChange(nextVal);
            syncCaret(e.currentTarget);
          }}
          onSelect={(e) => syncCaret(e.currentTarget)}
          onClick={(e) => syncCaret(e.currentTarget)}
          onKeyUp={(e) => syncCaret(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (!e.shiftKey || !allowMultiline) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
              return;
            }
            if (e.key === 'ArrowUp' && !value.includes('\n') && onHistoryUp) {
              e.preventDefault();
              onHistoryUp();
              requestAnimationFrame(() => {
                const el = textareaRef.current;
                if (el) {
                  const len = el.value.length;
                  el.setSelectionRange(len, len);
                  setCaretPos(len);
                }
              });
              return;
            }
            if (e.key === 'ArrowDown' && !value.includes('\n') && onHistoryDown) {
              e.preventDefault();
              onHistoryDown();
              requestAnimationFrame(() => {
                const el = textareaRef.current;
                if (el) {
                  const len = el.value.length;
                  el.setSelectionRange(len, len);
                  setCaretPos(len);
                }
              });
            }
          }}
          className="yuzu-terminal-input absolute inset-0 w-full h-full p-0 m-0 border-0 bg-transparent text-transparent caret-transparent resize-none overflow-hidden font-mono text-xs leading-relaxed"
        />
      </div>
    </div>
  );
}
