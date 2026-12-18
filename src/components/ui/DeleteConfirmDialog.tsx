'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Lock, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n/LanguageContext';
import { matchesDeleteConfirmation } from '@/lib/validations/archive';
import ModalPortal from '@/components/ui/ModalPortal';

export interface DeleteConfirmDialogProps {
  open: boolean;
  title: string;
  entityLabel: string;
  entitySubtitle?: string;
  description?: string;
  instructionTemplate?: string;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel?: string;
  closeLabel?: string;
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  isPending?: boolean;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function DeleteConfirmDialog({
  open,
  title,
  entityLabel,
  entitySubtitle,
  description,
  instructionTemplate,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  closeLabel,
  errorMessage,
  onCancel,
  onConfirm,
  isPending = false,
}: DeleteConfirmDialogProps) {
  const { t } = useTranslation();
  const [typedValue, setTypedValue] = useState('');
  const titleId = useId();
  const descriptionId = useId();
  const inputId = useId();

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const resolvedCancelLabel = cancelLabel ?? t.common.cancel;
  const resolvedPendingLabel = pendingLabel ?? t.common.deleting;
  const resolvedCloseLabel = closeLabel ?? t.common.close;
  const resolvedInstruction = instructionTemplate ?? t.students.delete.confirmInstruction;
  const isMatch = matchesDeleteConfirmation(typedValue, entityLabel);

  useEffect(() => {
    if (!open) {
      setTypedValue('');
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!isPending) {
          event.preventDefault();
          onCancel();
        }
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            event.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isPending, onCancel]);

  if (!open) return null;

  const instructionParts = resolvedInstruction.split('{name}');

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isMatch || isPending) return;
    void onConfirm();
  };

  return (
    <ModalPortal>
      <div
        ref={overlayRef}
        onClick={(event) => {
          if (event.target === overlayRef.current && !isPending) {
            onCancel();
          }
        }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs font-sans"
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          className="relative w-full max-w-md rounded-2xl bg-brand-dark text-slate-100 border border-slate-700/80 shadow-[0_24px_70px_rgba(2,6,23,0.65)] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        >
          {/* GitHub-style Top Header Bar */}
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
            <h2
              id={titleId}
              className="text-sm font-semibold text-white tracking-tight truncate"
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={onCancel}
              disabled={isPending}
              aria-label={resolvedCloseLabel}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            {/* Centered Lock Icon + Entity Identity */}
            <div className="px-6 pt-6 pb-4 text-center border-b border-slate-800/90">
              <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center">
                <Lock className="w-5 h-5 text-rose-400" />
              </div>
              <p className="text-base font-bold text-white break-words">
                {entityLabel}
              </p>
              {entitySubtitle && (
                <p className="mt-1 text-xs text-slate-400 font-medium">
                  {entitySubtitle}
                </p>
              )}
            </div>

            {/* Explanatory Note & Confirmation Input */}
            <div className="px-6 py-4 space-y-4">
              {description && (
                <div
                  id={descriptionId}
                  className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{description}</span>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
                >
                  {errorMessage}
                </div>
              )}

              <div className="space-y-2">
                <label
                  htmlFor={inputId}
                  className="block text-xs text-slate-300 leading-relaxed"
                >
                  {instructionParts.length > 1 ? (
                    <>
                      {instructionParts[0]}
                      <strong className="font-semibold text-white select-all">
                        {entityLabel}
                      </strong>
                      {instructionParts.slice(1).join(entityLabel)}
                    </>
                  ) : (
                    resolvedInstruction
                  )}
                </label>
                <input
                  ref={inputRef}
                  id={inputId}
                  type="text"
                  value={typedValue}
                  onChange={(event) => setTypedValue(event.target.value)}
                  disabled={isPending}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder={entityLabel}
                  className={cn(
                    'w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-600',
                    'focus:outline-none focus:ring-2 focus:ring-rose-500/60 focus:border-rose-500 transition-all',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                />
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="px-6 py-4 bg-slate-950/60 border-t border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                disabled={isPending}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800/80 hover:bg-slate-800 border border-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {resolvedCancelLabel}
              </button>
              <button
                type="submit"
                disabled={!isMatch || isPending}
                aria-disabled={!isMatch || isPending}
                className={cn(
                  'px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors border',
                  isMatch && !isPending
                    ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-500 shadow-xs cursor-pointer'
                    : 'bg-rose-950/50 text-rose-300/45 border-rose-900/60 cursor-not-allowed'
                )}
              >
                {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isPending ? resolvedPendingLabel : confirmLabel}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}

export { DeleteConfirmDialog };
