'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { SilverGlassToast, ToastType, ToastItem } from '@/components/SilverGlassToast';

export type { ToastType, ToastItem };

export interface ToastOptions {
  title?: string;
  duration?: number;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  removeToast: (id: string) => void;
  clearAll: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const removeToast = useCallback((id: string) => {
    // Clear any active timer
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', options?: ToastOptions) => {
      const duration = options?.duration ?? 3500;
      const title = options?.title;

      setToasts((prev) => {
        // Smart Deduplication: If identical message & type is already showing, update its timer instead of duplicate spam
        const existingIndex = prev.findIndex((t) => t.message === message && t.type === type);

        if (existingIndex !== -1) {
          const existingToast = prev[existingIndex];
          const existingTimer = timersRef.current.get(existingToast.id);
          if (existingTimer) {
            clearTimeout(existingTimer);
          }

          const newTimer = setTimeout(() => {
            removeToast(existingToast.id);
          }, duration);
          timersRef.current.set(existingToast.id, newTimer);

          // Return array with existing toast moved to front
          const updated = [...prev];
          const [moved] = updated.splice(existingIndex, 1);
          return [moved, ...updated];
        }

        const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
        const newToast: ToastItem = {
          id,
          type,
          message,
          title,
          duration,
        };

        const timer = setTimeout(() => {
          removeToast(id);
        }, duration);
        timersRef.current.set(id, timer);

        // Cap at 3 maximum visible toasts (newest on top)
        return [newToast, ...prev].slice(0, 3);
      });
    },
    [removeToast]
  );

  const success = useCallback(
    (message: string, title?: string) => showToast(message, 'success', { title }),
    [showToast]
  );

  const error = useCallback(
    (message: string, title?: string) => showToast(message, 'error', { title }),
    [showToast]
  );

  const info = useCallback(
    (message: string, title?: string) => showToast(message, 'info', { title }),
    [showToast]
  );

  const warning = useCallback(
    (message: string, title?: string) => showToast(message, 'warning', { title }),
    [showToast]
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCustomToast = (e: any) => {
      const detail = e.detail;
      if (typeof detail === 'string') {
        showToast(detail);
      } else if (detail?.message) {
        showToast(detail.message, detail.type || 'info', { title: detail.title, duration: detail.duration });
      }
    };

    window.addEventListener('app-toast', handleCustomToast);
    window.addEventListener('test-toast', handleCustomToast);
    return () => {
      window.removeEventListener('app-toast', handleCustomToast);
      window.removeEventListener('test-toast', handleCustomToast);
    };
  }, [showToast]);

  return (
    <ToastContext.Provider
      value={{ showToast, success, error, info, warning, removeToast, clearAll }}
    >
      {children}

      {/* Lightweight Glass Toast Notification Container — Anchored Bottom-Center */}
      <div
        aria-live="polite"
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[99999] flex flex-col-reverse items-center gap-2 pointer-events-none select-none max-w-md w-auto px-4"
      >
        {toasts.map((toast) => (
          <SilverGlassToast
            key={toast.id}
            id={toast.id}
            type={toast.type}
            message={toast.message}
            title={toast.title}
            duration={toast.duration}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export default ToastContext;
