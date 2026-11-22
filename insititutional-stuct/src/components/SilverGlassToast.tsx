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
  const [progress, setProgress] = useState(100);

  const isSuccess = type === 'success';
  const isError = type === 'error';
  const isWarning = type === 'warning';
  const isInfo = type === 'info';

  const isSyncOrLoading =
    isInfo &&
    (message.toLowerCase().includes('sync') ||
      message.toLowerCase().includes('telemetry') ||
      message.toLowerCase().includes('load') ||
      message.toLowerCase().includes('connect'));

  const handleClose = React.useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      onClose?.();
    }, 200);
  }, [onClose]);

  useEffect(() => {
    if (!duration || duration <= 0) return;

    const intervalTime = 50;
    const step = (intervalTime / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev <= step) {
          clearInterval(timer);
          handleClose();
          return 0;
        }
        return prev - step;
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [duration, handleClose]);

  // Tag label
  const tagLabel =
    title ||
    (isSuccess
      ? 'Success'
      : isError
      ? 'System Error'
      : isWarning
      ? 'Attention'
      : isSyncOrLoading
      ? 'Telemetry'
      : 'Notice');

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative overflow-hidden pointer-events-auto flex items-center justify-between gap-3.5 px-4 py-3 rounded-2xl transition-all duration-200 select-none ${
        isClosing
          ? 'opacity-0 scale-95 -translate-y-2'
          : 'opacity-100 scale-100 translate-y-0 animate-in fade-in slide-in-from-top-3'
      } ${className}`}
      style={{
        background:
          'linear-gradient(135deg, rgba(255, 255, 255, 0.90) 0%, rgba(241, 245, 249, 0.82) 45%, rgba(226, 232, 240, 0.70) 100%)',
        backdropFilter: 'blur(18px) saturate(160%)',
        WebkitBackdropFilter: 'blur(18px) saturate(160%)',
        border: '1px solid rgba(255, 255, 255, 0.95)',
        boxShadow:
          '0 18px 45px -12px rgba(15, 23, 42, 0.16), 0 4px 14px rgba(15, 23, 42, 0.06), inset 0 1px 0 0 rgba(255, 255, 255, 1), inset 0 -1px 0 0 rgba(203, 213, 225, 0.5)',
      }}
    >
      {/* Silvery Top Specular Highlight */}
      <div
        className="absolute inset-x-0 top-0 h-[1.5px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 1) 35%, rgba(255, 255, 255, 1) 65%, transparent 100%)',
        }}
      />

      {/* Status Icon Badge with metallic silver surround */}
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform ${
            isSuccess
              ? 'bg-emerald-500/12 text-emerald-600 border border-emerald-500/25 shadow-xs'
              : isError
              ? 'bg-rose-500/12 text-rose-600 border border-rose-500/25 shadow-xs'
              : isWarning
              ? 'bg-amber-500/12 text-amber-600 border border-amber-500/25 shadow-xs'
              : 'bg-indigo-500/12 text-indigo-600 border border-indigo-500/25 shadow-xs'
          }`}
          style={{
            boxShadow: 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.8)',
          }}
        >
          {isSuccess && <CheckCircle2 className="w-4 h-4 stroke-[2.2]" />}
          {isError && <AlertCircle className="w-4 h-4 stroke-[2.2]" />}
          {isWarning && <AlertTriangle className="w-4 h-4 stroke-[2.2]" />}
          {isInfo &&
            (isSyncOrLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600 stroke-[2.2]" />
            ) : (
              <Info className="w-4 h-4 text-indigo-600 stroke-[2.2]" />
            ))}
        </div>

        {/* Message and optional title tag */}
        <div className="min-w-0 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span
              className={`text-[9.5px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded-md border ${
                isSuccess
                  ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80'
                  : isError
                  ? 'bg-rose-50/80 text-rose-700 border-rose-200/80'
                  : isWarning
                  ? 'bg-amber-50/80 text-amber-700 border-amber-200/80'
                  : 'bg-slate-100/90 text-slate-700 border-slate-300/80'
              }`}
            >
              {tagLabel}
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-800 leading-snug tracking-tight truncate max-w-[280px] sm:max-w-[360px]">
            {message}
          </p>
        </div>
      </div>

      {/* Sleek Close Button */}
      {onClose && (
        <button
          onClick={handleClose}
          aria-label="Dismiss toast"
          className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 p-1.5 rounded-xl transition-all flex-shrink-0 ml-1 active:scale-95"
        >
          <X className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>
      )}

      {/* Auto-Dismiss Silver Shimmer Progress Bar */}
      {duration > 0 && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-200/50 overflow-hidden">
          <div
            className={`h-full transition-all duration-75 ease-linear ${
              isSuccess
                ? 'bg-emerald-500/70'
                : isError
                ? 'bg-rose-500/70'
                : isWarning
                ? 'bg-amber-500/70'
                : 'bg-indigo-500/70'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
};

export default SilverGlassToast;
