'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Loader2,
  X,
} from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  title?: string;
  duration?: number;
}

export interface SilverGlassToastProps {
  id?: string;
  type?: ToastType;
  message: string;
  title?: string;
  duration?: number;
  onClose?: () => void;
  className?: string;
}

export const SilverGlassToast: React.FC<SilverGlassToastProps> = ({
  type = 'info',
  message,
  title,
  duration = 3500,
  onClose,
  className = '',
}) => {
  const [isClosing, setIsClosing] = useState(false);

  const isSuccess = type === 'success';
  const isError = type === 'error';
  const isWarning = type === 'warning';
  const isInfo = type === 'info';

  const isSyncOrLoading =
    isInfo &&
    (message.toLowerCase().includes('sync') ||
      message.toLowerCase().includes('load') ||
      message.toLowerCase().includes('connect'));

  const handleClose = React.useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      onClose?.();
    }, 180);
  }, [onClose]);

  useEffect(() => {
    if (!duration || duration <= 0) return;

    const timer = setTimeout(() => {
      handleClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, handleClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-full transition-all duration-200 select-none ${
        isClosing
          ? 'opacity-0 scale-95 translate-y-3'
          : 'opacity-100 scale-100 translate-y-0 animate-in fade-in slide-in-from-bottom-3 duration-200'
      } ${className}`}
      style={{
        background: 'rgba(255, 255, 255, 0.12)',
        backdropFilter: 'blur(20px) saturate(180%)',
        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        border: '1px solid rgba(255, 255, 255, 0.40)',
        boxShadow:
          '0 10px 30px -4px rgba(15, 23, 42, 0.10), 0 2px 8px -2px rgba(15, 23, 42, 0.05), inset 0 1px 1px 0 rgba(255, 255, 255, 0.5)',
      }}
    >
      {/* Status Icon */}
      <div className="flex items-center justify-center flex-shrink-0">
        {isSuccess && <CheckCircle2 className="w-4 h-4 text-emerald-600 stroke-[2.2]" />}
        {isError && <AlertCircle className="w-4 h-4 text-rose-600 stroke-[2.2]" />}
        {isWarning && <AlertTriangle className="w-4 h-4 text-amber-600 stroke-[2.2]" />}
        {isInfo &&
          (isSyncOrLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-600 stroke-[2.2]" />
          ) : (
            <Info className="w-4 h-4 text-blue-600 stroke-[2.2]" />
          ))}
      </div>

      {/* Message and optional title */}
      <div className="min-w-0 flex items-center gap-1.5">
        {title && (
          <span className="text-xs font-semibold text-slate-900 shrink-0">
            {title}:
          </span>
        )}
        <p className="text-xs font-medium text-slate-800 leading-tight truncate max-w-[280px] sm:max-w-[420px]">
          {message}
        </p>
      </div>

      {/* Minimal Dismiss Button */}
      {onClose && (
        <button
          onClick={handleClose}
          aria-label="Dismiss toast"
          className="text-slate-400 hover:text-slate-700 hover:bg-slate-500/10 p-1 rounded-full transition-colors ml-1 -mr-1 flex-shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5 stroke-[2]" />
        </button>
      )}
    </div>
  );
};

export default SilverGlassToast;
