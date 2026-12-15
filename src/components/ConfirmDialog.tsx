/**
 * Accessible confirmation dialog for destructive or structural actions.
 *
 * This replaces `window.confirm` so the app keeps its own visual language and
 * focus handling on desktop and mobile.
 */

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { useFocusTrap, useModalEscape } from './modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  busyLabel?: string;
  tone?: 'default' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  busyLabel = 'Working…',
  tone = 'default',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onConfirmRef = useRef(onConfirm);
  const onCancelRef = useRef(onCancel);
  const busyRef = useRef(busy);
  onConfirmRef.current = onConfirm;
  onCancelRef.current = onCancel;
  busyRef.current = busy;

  const dismiss = () => {
    if (!busyRef.current) onCancelRef.current();
  };
  const confirm = () => {
    if (!busyRef.current) onConfirmRef.current();
  };

  useModalEscape(open, dismiss);
  useFocusTrap(open, panelRef, cancelRef);

  useEffect(() => {
    if (open && busy) panelRef.current?.focus();
  }, [busy, open]);

  if (!open) return null;

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div
        ref={panelRef}
        className={`dialog${tone === 'danger' ? ' dialog--danger' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy || undefined}
        tabIndex={-1}
      >
        <span className="dialog__icon" aria-hidden="true">
          <FiAlertTriangle />
        </span>
        <div className="dialog__copy">
          <h2 className="dialog__title" id={titleId}>
            {title}
          </h2>
          <div className="dialog__body">{children}</div>
        </div>
        <div className="dialog__actions">
          <button ref={cancelRef} type="button" className="button" onClick={dismiss} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`button${tone === 'danger' ? ' button--danger' : ' button--primary'}`}
            onClick={confirm}
            disabled={busy}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
