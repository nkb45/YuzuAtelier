import React, { useEffect, useRef } from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

export type AnimatedModalVariant = 'center' | 'top' | 'drawer-right';

export interface AnimatedModalProps {
  open: boolean;
  onClose?: () => void;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  variant?: AnimatedModalVariant;
  zIndexClass?: string;
  backdropClassName?: string;
  backdropStyle?: React.CSSProperties;
  containerClassName?: string;
  panelClassName?: string;
  panelStyle?: React.CSSProperties;
  panelAriaHidden?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  /** Render as a specific container tag (e.g. `form` or `aside`) */
  panelAs?: 'div' | 'aside' | 'form';
  onSubmit?: React.FormEventHandler<HTMLElement>;
  /** Optional content rendered on the backdrop layer (e.g. drag placement guides) */
  overlayExtras?: React.ReactNode;
  children: React.ReactNode;
  exitMs?: number;
  restoreFocus?: boolean;
}

/**
 * Shared accessible modal & drawer shell with synchronized enter/exit transitions.
 * - Backdrop fades in/out (~150ms)
 * - Centered panel scales 0.98 -> 1 + opacity 0 -> 1 (~180ms ease-out)
 * - Drawer panel slides subtly from the right + fades
 * - Preserves Escape closing, backdrop click closing, ARIA attributes, and focus return
 */
export function AnimatedModal({
  open,
  onClose,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  variant = 'center',
  zIndexClass = 'z-50',
  backdropClassName = 'bg-black/45 backdrop-blur-sm',
  backdropStyle,
  containerClassName,
  panelClassName = '',
  panelStyle,
  panelAriaHidden,
  ariaLabel,
  ariaLabelledBy,
  panelAs = 'div',
  onSubmit,
  overlayExtras,
  children,
  exitMs = 180,
  restoreFocus = true,
}: AnimatedModalProps) {
  const { shouldRender, state } = useAnimatedPresence(open, exitMs);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  // Capture focus on open and restore it when closed
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      const active = document.activeElement;
      previousFocusRef.current = active instanceof HTMLElement ? active : null;
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      if (restoreFocus && previousFocusRef.current && document.contains(previousFocusRef.current)) {
        const target = previousFocusRef.current;
        previousFocusRef.current = null;
        window.requestAnimationFrame(() => {
          try {
            target.focus();
          } catch {
            // Element may be disabled or detached
          }
        });
      } else {
        previousFocusRef.current = null;
      }
    }
  }, [open, restoreFocus]);

  // Escape handler
  useEffect(() => {
    if (!open || !closeOnEscape || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeOnEscape, onClose]);

  if (!shouldRender) return null;

  const layoutClass =
    containerClassName ??
    (variant === 'drawer-right'
      ? 'flex justify-end md:p-3'
      : variant === 'top'
      ? 'flex items-start justify-center pt-[14vh] p-4'
      : 'flex items-center justify-center p-4');

  const panelAnimClass =
    variant === 'drawer-right' ? 'yuzu-drawer-panel' : 'yuzu-overlay-panel';

  const PanelTag = panelAs as React.ElementType;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} ${layoutClass} ${state === 'closed' ? 'pointer-events-none' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      data-state={state}
    >
      <div
        className={`fixed inset-0 yuzu-overlay-backdrop ${backdropClassName}`}
        style={backdropStyle}
        data-state={state}
        onClick={() => {
          if (closeOnBackdropClick && onClose && open) onClose();
        }}
        aria-hidden="true"
      />
      {overlayExtras}
      <PanelTag
        ref={panelRef}
        data-state={state}
        aria-hidden={panelAriaHidden}
        onSubmit={onSubmit}
        className={`relative z-10 ${panelAnimClass} ${panelClassName}`}
        style={panelStyle}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        {children}
      </PanelTag>
    </div>
  );
}

export interface AnimatedDropdownProps {
  open: boolean;
  className?: string;
  style?: React.CSSProperties;
  role?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  exitMs?: number;
  children: React.ReactNode;
}

/**
 * Shared dropdown/popover surface with translateY(-4px) + opacity enter/exit transition.
 */
export function AnimatedDropdown({
  open,
  className = '',
  style,
  role,
  onClick,
  exitMs = 150,
  children,
}: AnimatedDropdownProps) {
  const { shouldRender, state } = useAnimatedPresence(open, exitMs);
  if (!shouldRender) return null;

  return (
    <div
      role={role}
      data-state={state}
      onClick={onClick}
      className={`yuzu-dropdown-panel ${state === 'closed' ? 'pointer-events-none' : ''} ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}
