import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Command, Search, X } from 'lucide-react';
import { fuzzyMatchScore } from '../utils/cppUtils';

export interface PaletteCommand {
  id: string;
  title: string;
  category: string;
  shortcut?: string;
  disabledReason?: string;
  requiresConfirmation?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  commands: PaletteCommand[];
  recentIds: string[];
  onClose: () => void;
  onExecute: (cmd: PaletteCommand) => void;
}

export function CommandPalette({
  open,
  commands,
  recentIds,
  onClose,
  onExecute,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [pendingConfirm, setPendingConfirm] = useState<PaletteCommand | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setPendingConfirm(null);
      setNotice('');
    }
  }, [open]);

  const rankedCommands = useMemo(() => {
    const q = query.trim();
    if (!q) {
      // Recent commands first, then grouped by category
      const recentSet = new Set(recentIds);
      const recentList = recentIds
        .map((id) => commands.find((c) => c.id === id))
        .filter((c): c is PaletteCommand => Boolean(c));
      const others = commands.filter((c) => !recentSet.has(c.id));
      return [...recentList, ...others];
    }

    return commands
      .map((cmd) => ({
        cmd,
        score: Math.max(
          fuzzyMatchScore(cmd.title, q),
          fuzzyMatchScore(`${cmd.category}: ${cmd.title}`, q) - 20
        ),
      }))
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.cmd);
  }, [commands, query, recentIds]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const triggerCommand = (cmd: PaletteCommand) => {
    if (cmd.disabledReason) {
      setNotice(cmd.disabledReason);
      return;
    }
    if (cmd.requiresConfirmation) {
      setPendingConfirm(cmd);
      return;
    }
    onExecute(cmd);
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="yuzu-anim-fade fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-start justify-center pt-[14vh] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
    >
      <div
        className="yuzu-modal yuzu-glass yuzu-anim-modal w-full max-w-xl border overflow-hidden flex flex-col"
        style={{
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input Bar */}
        <div
          className="px-4 py-3 border-b flex items-center gap-3"
          style={{ borderColor: 'var(--yuzu-hairline)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setNotice('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(rankedCommands.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                const target = rankedCommands[selectedIndex];
                if (target) triggerCommand(target);
              }
            }}
            placeholder="Type a command or action..."
            aria-label="Search commands"
            autoFocus
            className="flex-1 bg-transparent border-0 outline-none text-[14px]"
            style={{ borderRadius: 0 }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="p-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors"
            style={{ color: 'var(--yuzu-text-muted)', borderRadius: 'var(--yuzu-control-radius)' }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {notice && (
          <div
            className="px-4 py-2 text-xs border-b flex items-center gap-2"
            style={{
              backgroundColor: 'var(--yuzu-accent-soft)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-accent)',
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {pendingConfirm ? (
          <div className="p-5 flex flex-col gap-3 text-xs">
            <div className="font-display font-semibold text-sm">Confirm Action: {pendingConfirm.title}</div>
            <p style={{ color: 'var(--yuzu-text-muted)' }}>{pendingConfirm.requiresConfirmation}</p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onExecute(pendingConfirm);
                  setPendingConfirm(null);
                  onClose();
                }}
                className="px-3.5 py-1.5 font-semibold cursor-pointer transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--yuzu-red)', color: '#fff' }}
              >
                Confirm
              </button>
            </div>
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto p-1.5 flex flex-col gap-0.5">
            {rankedCommands.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                No matching commands found for "{query}".
              </div>
            ) : (
              rankedCommands.map((cmd, idx) => {
                const isSelected = idx === selectedIndex;
                const isRecent = !query.trim() && recentIds.includes(cmd.id);
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => triggerCommand(cmd)}
                    className="w-full px-3 py-2 text-left flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isSelected ? 'var(--yuzu-active-tint)' : 'transparent',
                      opacity: cmd.disabledReason ? 0.55 : 1,
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Command
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isSelected ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>{cmd.category} / </span>
                          <span style={{ color: isSelected ? 'var(--yuzu-text)' : undefined }}>{cmd.title}</span>
                        </div>
                        {cmd.disabledReason && (
                          <div className="text-[11px]" style={{ color: 'var(--yuzu-accent)' }}>
                            {cmd.disabledReason}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {isRecent && <span style={{ color: 'var(--yuzu-accent)' }}>Recent</span>}
                      {cmd.shortcut && (
                        <kbd
                          className="px-1.5 py-0.5 border font-mono text-[10px]"
                          style={{
                            borderColor: 'var(--yuzu-hairline)',
                            backgroundColor: 'var(--yuzu-surface)',
                            borderRadius: 'calc(var(--yuzu-control-radius) - 2px)',
                          }}
                        >
                          {cmd.shortcut}
                        </kbd>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {!pendingConfirm && (
          <div
            className="px-4 py-2 border-t flex items-center justify-between text-[11px]"
            style={{
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text-subtle)',
            }}
          >
            <span>↑↓ Navigate · ↵ Run · Esc Close</span>
            <span className="tabular-nums">{rankedCommands.length} commands</span>
          </div>
        )}
      </div>
    </div>
  );
}
