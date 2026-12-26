'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'alpha_dock_tools_open';

/**
 * Renders directory-level action tools inside a collapsible floating pill dock
 * positioned directly to the left of the Alpha AI Copilot pill.
 * Toggle state persists across directory switches via localStorage.
 */
export const FloatingActionDock: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const findNode = () => document.getElementById('campus-floating-actions');
    const initial = findNode();
    if (initial) {
      setMountNode(initial);
      return;
    }

    const observer = new MutationObserver(() => {
      const node = findNode();
      if (node) {
        setMountNode(node);
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const toggleDock = () => {
    setIsOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors in private browsing
      }
      return next;
    });
  };

  if (!mountNode) return null;

  return createPortal(
    <div className="flex items-center h-12 bg-white/95 backdrop-blur-md rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.12)] border border-sky-200/80 px-1.5 transition-all duration-300 ease-out">
      <div
        className={cn(
          'flex items-center overflow-hidden transition-all duration-300 ease-out',
          isOpen
            ? 'max-w-[760px] opacity-100 pl-1 pr-1.5'
            : 'max-w-0 opacity-0 px-0 pointer-events-none'
        )}
      >
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          {children}
        </div>
      </div>

      <button
        type="button"
        onClick={toggleDock}
        title={isOpen ? 'Collapse tools' : 'Expand directory tools'}
        aria-label={isOpen ? 'Collapse directory tools' : 'Expand directory tools'}
        aria-expanded={isOpen}
        className="h-9 px-2.5 rounded-full flex items-center gap-1.5 text-slate-700 hover:bg-sky-50/80 hover:text-[#185adb] transition-colors cursor-pointer shrink-0"
      >
        <ChevronLeft
          className={cn(
            'w-4 h-4 text-[#185adb] transition-transform duration-300 ease-out',
            isOpen && 'rotate-180'
          )}
        />
        {!isOpen && (
          <span className="text-xs font-bold text-slate-800 pr-0.5 tracking-tight">Tools</span>
        )}
      </button>
    </div>,
    mountNode
  );
};
