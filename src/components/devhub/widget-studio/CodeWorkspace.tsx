import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCode2, FilePlus2, Lock, Trash2 } from 'lucide-react';
import type { ExtensionDevProject, ExtensionFileEntry, VisualBuilderDocument } from '../../../extensions/types';
import { validateSingleEntryFileSyntax } from '../../../extensions/validator';
import { ExtCodeEditor } from '../ExtCodeEditor';

interface CodeWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  onChangeMode: (mode: VisualBuilderDocument['mode']) => void;
  onCodeChange: (path: string, nextContent: string) => void;
  onAddFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
}

const PROTECTED_FILES = new Set(['manifest.json', 'visual-widget.json']);

export function CodeWorkspace({
  project,
  visualDoc,
  onChangeMode,
  onCodeChange,
  onAddFile,
  onDeleteFile,
}: CodeWorkspaceProps) {
  const [activeFilePath, setActiveFilePath] = useState<string>(project.manifest.entry || 'widget.js');
  const [newFileName, setNewFileName] = useState('');

  const fileList = Object.keys(project.files);
  const currentFile: ExtensionFileEntry | undefined =
    project.files[activeFilePath] || project.files[project.manifest.entry || 'widget.js'] || project.files[fileList[0]];

  const fileIssues = useMemo(
    () => (currentFile ? validateSingleEntryFileSyntax(currentFile) : []),
    [currentFile]
  );

  const handleAdd = () => {
    const clean = newFileName.trim().replace(/^\/+/, '');
    if (!clean) return;
    onAddFile(clean);
    setActiveFilePath(clean);
    setNewFileName('');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-xs">
      {/* Left File Explorer */}
      <aside
        className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r p-2.5 flex flex-col gap-3 shrink-0 max-h-52 lg:max-h-none overflow-y-auto"
        style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div>
          <div className="font-semibold text-[11px] uppercase tracking-wider mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
            Sync Mode
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['visual', 'hybrid', 'code'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMode(m)}
                className="px-2 py-1 border capitalize font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: visualDoc.mode === m ? 'var(--yuzu-accent)' : 'var(--yuzu-surface)',
                  borderColor: visualDoc.mode === m ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: visualDoc.mode === m ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
                }}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="mt-1.5 text-[10px] leading-relaxed" style={{ color: 'var(--yuzu-text-subtle)' }}>
            Code inside <code className="font-mono">// @yuzu-code-only:start</code> and below <code className="font-mono">:end</code> is preserved when visual UI changes.
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-1.5">
          <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
            Project Files ({fileList.length})
          </div>
          <div className="space-y-0.5 overflow-y-auto">
            {fileList.map((fp) => {
              const isEntry = fp === (project.manifest.entry || 'widget.js');
              const isProtected = isEntry || PROTECTED_FILES.has(fp);
              const isActive = currentFile?.path === fp;
              return (
                <div
                  key={fp}
                  className="flex items-center gap-1 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'transparent',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFilePath(fp)}
                    className="flex-1 min-w-0 px-2 py-1.5 text-left font-mono text-[11px] truncate flex items-center gap-1.5 cursor-pointer"
                    style={{
                      color: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                    }}
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="truncate">{fp}</span>
                  </button>
                  {isProtected ? (
                    <span title="Core package file" className="pr-1.5 opacity-40">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFile(fp);
                        if (activeFilePath === fp) {
                          setActiveFilePath(project.manifest.entry || 'widget.js');
                        }
                      }}
                      title={`Delete ${fp}`}
                      className="p-1 mr-1 hover:bg-[var(--yuzu-red-soft)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ color: 'var(--yuzu-red)' }}
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t flex items-center gap-1" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <input
            type="text"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd();
            }}
            placeholder="helper.js"
            className="flex-1 min-w-0 px-2 py-1 border text-[11px] font-mono outline-none rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          />
          <button
            type="button"
            onClick={handleAdd}
            title="Add file"
            className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* CodeMirror 6 Multi-File Editor */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {currentFile ? (
          <>
            <div
              className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="font-semibold">{currentFile.path}</span>
                <span className="opacity-60">({currentFile.language})</span>
              </div>

              {fileIssues.length === 0 ? (
                <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--yuzu-green)' }}>
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>No syntax or sandbox policy issues</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{fileIssues[0].message}</span>
                </span>
              )}
            </div>

            <div className="flex-1 min-h-0">
              <ExtCodeEditor
                value={currentFile.content}
                language={currentFile.language}
                onChange={(val) => onCodeChange(currentFile.path, val)}
              />
            </div>
          </>
        ) : (
          <div className="p-6" style={{ color: 'var(--yuzu-text-muted)' }}>
            Select a file to inspect or edit source code.
          </div>
        )}
      </div>
    </div>
  );
}
