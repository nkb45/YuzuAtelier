import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';

interface ExtCodeEditorProps {
  value: string;
  language?: 'json' | 'javascript' | 'typescript' | 'css' | 'markdown';
  onChange: (nextValue: string) => void;
  ariaLabel?: string;
}

export function ExtCodeEditor({
  value,
  language = 'javascript',
  onChange,
  ariaLabel = 'Extension code editor',
}: ExtCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const ignoreExternalRef = useRef(false);

  useEffect(() => {
    if (!hostRef.current) return;

    const themeExt = EditorView.theme({
      '&': {
        height: '100%',
        backgroundColor: 'var(--yuzu-editor-bg)',
        color: 'var(--yuzu-text)',
        fontSize: '12.5px',
        fontFamily: "'JetBrains Mono', monospace",
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: "'JetBrains Mono', monospace",
      },
      '.cm-gutters': {
        backgroundColor: 'var(--yuzu-surface)',
        color: 'var(--yuzu-text-subtle)',
        borderRight: '1px solid var(--yuzu-hairline)',
      },
      '.cm-activeLine': {
        backgroundColor: 'var(--yuzu-hover-tint)',
      },
      '.cm-cursor': {
        borderLeftColor: 'var(--yuzu-accent)',
      },
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        ...(language === 'javascript' || language === 'typescript' ? [cpp()] : []),
        themeExt,
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            ignoreExternalRef.current = true;
            onChangeRef.current(update.state.doc.toString());
            ignoreExternalRef.current = false;
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Re-init only when language changes intentionally
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || ignoreExternalRef.current) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return <div ref={hostRef} className="h-full w-full overflow-hidden" />;
}
