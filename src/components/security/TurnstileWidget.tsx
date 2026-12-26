'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export type TurnstileStatus =
  | 'disabled'
  | 'loading'
  | 'verified'
  | 'expired'
  | 'error'
  | 'timeout';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'compact' | 'flexible';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onStatusChange?: (status: TurnstileStatus) => void;
  resetKey?: number;
  theme?: 'light' | 'dark' | 'auto';
  className?: string;
}

const SCRIPT_ID = 'cf-turnstile-script';
const INIT_TIMEOUT_MS = 12000;

export default function TurnstileWidget({
  onVerify,
  onExpire,
  onStatusChange,
  resetKey = 0,
  theme = 'light',
  className = '',
}: TurnstileWidgetProps) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  const onStatusChangeRef = useRef(onStatusChange);
  const [status, setStatus] = useState<TurnstileStatus>(siteKey ? 'loading' : 'disabled');
  const [retryCount, setRetryCount] = useState(0);

  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  onStatusChangeRef.current = onStatusChange;

  const updateStatus = useCallback((next: TurnstileStatus) => {
    setStatus(next);
    onStatusChangeRef.current?.(next);
  }, []);

  useEffect(() => {
    if (!siteKey) {
      updateStatus('disabled');
      return;
    }
    if (!containerRef.current) return;

    let cancelled = false;
    let resolved = false;
    updateStatus('loading');

    const timeoutId = window.setTimeout(() => {
      if (!cancelled && !resolved) {
        onExpireRef.current?.();
        updateStatus('timeout');
      }
    }, INIT_TIMEOUT_MS);

    const cleanupWidget = () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup error
        }
        widgetIdRef.current = null;
      }
    };

    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      cleanupWidget();
      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme,
          size: 'flexible',
          callback: (token: string) => {
            resolved = true;
            window.clearTimeout(timeoutId);
            onVerifyRef.current(token);
            updateStatus('verified');
          },
          'expired-callback': () => {
            resolved = true;
            window.clearTimeout(timeoutId);
            onExpireRef.current?.();
            updateStatus('expired');
          },
          'error-callback': () => {
            resolved = true;
            window.clearTimeout(timeoutId);
            onExpireRef.current?.();
            updateStatus('error');
          },
        });
      } catch {
        resolved = true;
        window.clearTimeout(timeoutId);
        onExpireRef.current?.();
        updateStatus('error');
      }
    };

    const onLoad = () => renderWidget();
    const onScriptError = () => {
      if (cancelled) return;
      resolved = true;
      window.clearTimeout(timeoutId);
      onExpireRef.current?.();
      updateStatus('error');
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script || retryCount > 0) {
        script?.remove();
        script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', onLoad);
      script.addEventListener('error', onScriptError);
      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
        script?.removeEventListener('load', onLoad);
        script?.removeEventListener('error', onScriptError);
        cleanupWidget();
      };
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      cleanupWidget();
    };
  }, [siteKey, theme, retryCount, updateStatus]);

  useEffect(() => {
    if (resetKey > 0 && siteKey) {
      updateStatus('loading');
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.reset(widgetIdRef.current);
          return;
        } catch {
          // fall through to re-mount widget
        }
      }
      setRetryCount((c) => c + 1);
    }
  }, [resetKey, siteKey, updateStatus]);

  const handleManualRetry = () => {
    onExpireRef.current?.();
    updateStatus('loading');
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
        return;
      } catch {
        // fall through to reload script
      }
    }
    setRetryCount((c) => c + 1);
  };

  if (!siteKey) return null;

  return (
    <div className="space-y-2">
      <div ref={containerRef} className={className} />
      {status === 'loading' && (
        <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Verifying security check...</span>
        </p>
      )}
      {status === 'verified' && (
        <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Security check verified</span>
        </p>
      )}
      {(status === 'expired' || status === 'error' || status === 'timeout') && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            {status === 'expired'
              ? 'Security check expired. Please verify again.'
              : status === 'timeout'
                ? 'Security check is taking longer than expected.'
                : 'Security check could not load. Please retry or check network/ad blockers.'}
          </span>
          <button
            type="button"
            onClick={handleManualRetry}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-200/80 px-2.5 py-1 text-[10px] font-bold text-amber-950 hover:bg-amber-300"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
