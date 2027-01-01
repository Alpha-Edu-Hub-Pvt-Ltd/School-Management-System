'use client';

import React, { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
  X,
  Minimize2,
  Maximize2,
  Send,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check,
  Calendar,
  Layers,
  Users2,
  GraduationCap,
  BarChart3,
  ArrowLeft,
  ExternalLink,
  Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { FormattedMessage } from './ai/FormattedMessage';
import { TimetablePreflightModal } from '@/components/institution/timetable/TimetablePreflightModal';
import type { TimetablePreflightReport } from '@/lib/timetablePreflight';

/**
 * 4-pointed radiant curved diamond sparkle star matching the reference UI
 */
export const AlphaCopilotSparkle: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M12 0C12 6.627 6.627 12 0 12C6.627 12 12 17.373 12 24C12 17.373 17.373 12 24 12C17.373 12 12 6.627 12 0Z" />
  </svg>
);

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  actionResult?: {
    success: boolean;
    action?: string;
    message?: string;
    error?: string;
    details?: any;
  } | null;
}

export const FloatingAiAssistant: React.FC = () => {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isModalOverlayOpen, setIsModalOverlayOpen] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightReport, setPreflightReport] = useState<TimetablePreflightReport | null>(null);

  // Directly scroll the message container without shifting parent modal/ancestors
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    if (chatScrollContainerRef.current) {
      chatScrollContainerRef.current.scrollTo({
        top: chatScrollContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  };

  useEffect(() => {
    if (isOpen && messages.length > 0) {
      scrollToBottom();
    }
  }, [messages, isOpen, loading]);

  useEffect(() => {
    setIsDismissed(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const checkOverlays = () => {
      const hasOverlay = Boolean(
        document.querySelector('[role="dialog"], .fixed.inset-0.z-50, .fixed.inset-0.z-40')
      );
      setIsModalOverlayOpen(hasOverlay);
    };
    checkOverlays();
    const observer = new MutationObserver(checkOverlays);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Adjust contextual role and current view
  const isSuperAdmin = pathname === '/' || pathname.startsWith('/admin') || pathname.startsWith('/new-superadmin');
  const isTeacher = pathname.startsWith('/teacher') || pathname.startsWith('/new-teacher');
  const isStudent = pathname.startsWith('/portal') || pathname.startsWith('/student');

  const currentRole = isSuperAdmin
    ? 'Platform Super Administrator'
    : isTeacher
    ? 'Faculty Pedagogical Assistant'
    : isStudent
    ? 'Student & Parent Academic Portal'
    : 'Academic Governance Copilot';

  const roleCode = isSuperAdmin
    ? 'superadmin'
    : isTeacher
    ? 'teacher'
    : isStudent
    ? 'student'
    : 'institution_admin';

  const currentContextPath = pathname || '/';

  const chatStarted = messages.length > 0;

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    setMessages([]);
    setInput('');
  };

  const handleOpenPreflight = async (keepClosedIfAlreadyOpen = false) => {
    if (!keepClosedIfAlreadyOpen) setPreflightOpen(true);
    try {
      setPreflightLoading(true);
      const res = await fetch('/api/institution/timetable?preflightOnly=1', { cache: 'no-store' });
      const data = await res.json();
      if (data.success && data.preflight) {
        setPreflightReport(data.preflight);
      }
    } catch (err) {
      console.error('Preflight fetch error:', err);
    } finally {
      setPreflightLoading(false);
    }
  };

  const handleSend = async (userText?: string) => {
    const textToSend = (userText || input).trim();
    if (!textToSend || loading) return;

    const userMessage: Message = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({ role: m.role, content: m.content })),
          context: {
            role: roleCode,
            roleTitle: currentRole,
            currentPath: currentContextPath,
          },
        }),
      });

      const data = await res.json();
      if (data.success && data.message) {
        const assistantMsg: Message = {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          content: data.message,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionResult: data.actionResult || null,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        // If an action was executed on Supabase, broadcast sync event to refresh live views!
        if (data.actionResult?.success) {
          window.dispatchEvent(
            new CustomEvent('platform-data-changed', {
              detail: data.actionResult,
            })
          );

          if (data.actionResult.action === 'INSTITUTION_DELETED') {
            if (pathname.includes('/institution')) {
              setTimeout(() => {
                window.location.href = '/';
              }, 2500);
            }
          }
        }
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: `**Request Error:** ${data.error || 'The platform engine encountered an issue processing this command.'}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `net-err-${Date.now()}`,
          role: 'assistant',
          content: `**Network Error:** Could not contact database engine (${err.message || 'Check network connection'}).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // 5 Signature Capabilities matching the reference screenshot exactly
  const capabilities = [
    {
      id: 'timetable',
      title: 'Master Timetable Draft & Publish',
      subtitle: 'Auto-build clash-free draft timetables by department, subjects, and constraints — then edit & publish.',
      icon: Calendar,
      prompt: 'Analyze all active classes, mapped class subjects, and each faculty member\'s department and subjects taught, then generate a clash-free draft master timetable for review (do not publish yet).',
    },
    {
      id: 'plans',
      title: 'Subscription Plans',
      subtitle: 'Create, update pricing, quotas, or delete subscription tiers.',
      icon: Layers,
      prompt: 'List all subscription plans with student limits, faculty limits, and current pricing',
    },
    {
      id: 'roster',
      title: 'Student Roster',
      subtitle: 'Automate student enrolment, fee status updates, and class allocations.',
      icon: Users2,
      prompt: 'Show student enrolment breakdown, class sections, and fee payment status',
    },
    {
      id: 'staff',
      title: 'Faculty & Staff',
      subtitle: 'Onboard teachers, update designations, and manage payroll.',
      icon: GraduationCap,
      prompt: 'Show active faculty members, department designations, and workload hours',
    },
    {
      id: 'operations',
      title: 'Platform Operations',
      subtitle: 'Adjust tenant quotas, publish notices, and inspect live metrics.',
      icon: BarChart3,
      prompt: 'Inspect live database metrics, tenant quotas, and system health status',
    },
  ];

  return (
    <div
      className={cn(
        'fixed bottom-3 right-3 sm:bottom-6 sm:right-6 select-none flex items-center gap-2.5',
        isOpen ? 'z-50' : 'z-30'
      )}
    >
      {/* Directory floating tools dock to the left of Alpha AI Copilot */}
      {!isOpen && !isModalOverlayOpen && (
        <div
          id="campus-floating-actions"
          className="flex items-center gap-2 flex-wrap justify-end max-w-[calc(100vw-240px)]"
        />
      )}

      {/* 1. COLLAPSED FLOATING TRIGGER PILL (hidden when any modal/drawer is open or manually dismissed) */}
      {!isOpen && !isModalOverlayOpen && !isDismissed && (
        <div className="group relative flex items-center">
          <button
            onClick={() => setIsOpen(true)}
            className="h-12 flex items-center gap-2.5 px-4 alpha-ai-container bg-white/95 text-slate-800 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.12)] border border-sky-200/80 hover:border-sky-400 hover:shadow-sky-500/20 transition-all duration-300 backdrop-blur-md hover:scale-105 active:scale-95"
          >
            <div className="relative flex items-center justify-center">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#3e83f7] to-[#1d4ed8] flex items-center justify-center text-white shadow-xs">
                <AlphaCopilotSparkle className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            </div>
            <span className="text-xs font-bold text-slate-900 tracking-tight">
              Alpha AI
            </span>
            <span className="text-[11px] font-semibold text-[#3e83f7] bg-sky-50 px-2 py-0.5 rounded-md border border-sky-100 hidden sm:inline">
              Copilot
            </span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsDismissed(true);
            }}
            title="Hide Copilot on this page"
            aria-label="Hide Copilot"
            className="ml-1.5 w-6 h-6 rounded-full bg-white/90 border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-white shadow-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 2. EXPANDED MODAL INTERFACE (Anchored 3-Part Solid Layout) */}
      {isOpen && (
        <div
          className={cn(
            'alpha-ai-container relative flex flex-col overflow-hidden transition-all duration-300 ease-out animate-fade-in-up',
            'bg-white/85 backdrop-blur-2xl',
            isExpanded
              ? 'w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-3rem)] max-w-[820px] h-[min(780px,calc(100dvh-1.5rem))] sm:h-[min(780px,calc(100dvh-3rem))]'
              : 'w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-3rem)] max-w-[490px] h-[min(670px,calc(100dvh-1.5rem))] sm:h-[min(670px,calc(100dvh-3rem))]'
          )}
          style={{ borderRadius: '24px' }}
        >
          {/* Luminous Ambient Glow Background Accents */}
          <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-gradient-to-br from-sky-300/25 via-blue-300/20 to-transparent blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-gradient-to-tr from-sky-200/25 via-blue-200/20 to-transparent blur-3xl pointer-events-none" />

          {/* 1. TOP macOS WINDOW TITLEBAR (Permanently Fixed at Top, flex-shrink-0) */}
          <div className="flex-shrink-0 relative z-20 px-5 pt-4 pb-3 border-b border-sky-100/50 bg-white/40 backdrop-blur-md flex items-center justify-between select-none">
            {/* Window Traffic Lights */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsOpen(false)}
                className="w-3 h-3 rounded-full bg-[#FF5F56] border border-[#E0443E] hover:opacity-80 transition-opacity"
                title="Close"
              />
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-3 h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123] hover:opacity-80 transition-opacity"
                title="Minimize / Restore"
              />
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-3 h-3 rounded-full bg-[#27C93F] border border-[#1AAB29] hover:opacity-80 transition-opacity"
                title="Toggle Maximize"
              />
            </div>

            {/* Header Identity */}
            <div className="flex items-center gap-2 min-w-0 px-2">
              <div className="w-6 h-6 rounded-lg bg-gradient-to-b from-[#3e83f7] to-[#1d4ed8] flex items-center justify-center text-white shadow-2xs flex-shrink-0">
                <AlphaCopilotSparkle className="w-3 h-3" />
              </div>
              <span className="text-xs font-bold text-slate-900 tracking-tight truncate">
                Alpha AI Copilot
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
            </div>

            {/* Window Controls (Header Action Buttons) */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {!isSuperAdmin && !isTeacher && !isStudent && (
                <button
                  type="button"
                  onClick={() => handleOpenPreflight(false)}
                  title="Timetable Preflight Checklist (i): verify classes, ghost sections & teacher subjects"
                  aria-label="Timetable Preflight Checklist"
                  className={cn(
                    'relative w-7 h-7 rounded-lg border shadow-2xs flex items-center justify-center transition-all cursor-pointer',
                    preflightReport?.status === 'blocked'
                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : preflightReport?.status === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                      : preflightReport?.status === 'ready'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-white/80 hover:bg-white border-slate-200/60 text-slate-600 hover:text-[#185adb]'
                  )}
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              )}
              {chatStarted && (
                <button
                  onClick={handleResetChat}
                  title="Return to Capabilities"
                  className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#3e83f7] text-[10px] font-semibold flex items-center gap-1 transition-colors border border-sky-200/60 shadow-2xs"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span className="hidden sm:inline">Capabilities</span>
                </button>
              )}
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? 'Standard Window' : 'Expand Window'}
                className="w-7 h-7 rounded-lg bg-white/80 hover:bg-white border border-slate-200/60 shadow-2xs text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all"
              >
                {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={handleResetChat}
                title="New Chat / Reset"
                className="w-7 h-7 rounded-lg bg-white/80 hover:bg-white border border-slate-200/60 shadow-2xs text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Close Window"
                className="w-7 h-7 rounded-lg bg-white/80 hover:bg-white border border-slate-200/60 shadow-2xs text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 2. MIDDLE CONTENT AREA (Exclusively Scrolls Internally, flex-1 min-h-0) */}
          <div
            ref={chatScrollContainerRef}
            className="flex-1 min-h-0 overflow-y-auto px-5 py-3 relative z-10 thin-scrollbar space-y-4"
          >
            {!chatStarted ? (
              /* VIEW A: INITIAL CAPABILITIES OVERVIEW (Exact Screenshot UI) */
              <div className="flex flex-col justify-between min-h-full py-1 animate-fade-in-up">
                {/* Hero Center Brand */}
                <div className="flex flex-col items-center text-center pt-2 pb-3 flex-shrink-0">
                  {/* Glowing 3D Glass Squircle App Icon */}
                  <div className="w-16 h-16 rounded-[22px] bg-gradient-to-b from-[#6366F1] via-[#4F46E5] to-[#3730A3] flex items-center justify-center shadow-[0_12px_32px_-6px_rgba(79,70,229,0.5),0_0_0_1px_rgba(255,255,255,0.4)] relative overflow-hidden group">
                    <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent rounded-t-[22px] pointer-events-none" />
                    <div className="absolute inset-0 bg-white/20 blur-md rounded-full transform scale-75 pointer-events-none" />
                    <AlphaCopilotSparkle className="w-8 h-8 text-white relative z-10 filter drop-shadow-[0_2px_8px_rgba(255,255,255,0.7)]" />
                  </div>

                  <h2 className="text-[22px] font-bold text-slate-900 tracking-tight mt-3">
                    Alpha AI Copilot
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {currentRole}
                  </p>
                </div>

                {/* Central Featured Capabilities Card */}
                <div className="alpha-ai-container bg-white/80 p-4 space-y-3">
                  {/* Platform Engine Initialized Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#3e83f7] via-[#2b73eb] to-[#1d4ed8] flex items-center justify-center text-white shadow-md shadow-sky-300/40 flex-shrink-0">
                        <Layers className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 tracking-tight">
                          Platform Engine Initialized
                        </h3>
                        <p className="text-[10px] text-slate-500 leading-relaxed mt-0.5 line-clamp-2">
                          Autonomous execution is active. You can now manage the platform, data, and operations in natural language.
                        </p>
                      </div>
                    </div>
                    <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200/80 flex items-center justify-center flex-shrink-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    </div>
                  </div>

                  <div className="border-t border-slate-100 my-1" />

                  {/* 5 Capability Rows */}
                  <div className="space-y-0.5">
                    {capabilities.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.id}
                          className="w-full flex items-center gap-2 p-2 rounded-xl hover:bg-sky-50/60 transition-all group"
                        >
                          <button
                            type="button"
                            onClick={() => handleSend(item.prompt)}
                            className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                          >
                            <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#3e83f7] group-hover:bg-sky-100/80 flex items-center justify-center flex-shrink-0 transition-colors">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-slate-900 transition-colors">
                                {item.title}
                              </div>
                              <div className="text-[10px] text-slate-500 group-hover:text-slate-600 transition-colors line-clamp-1">
                                {item.subtitle}
                              </div>
                            </div>
                          </button>

                          {item.id === 'timetable' && !isSuperAdmin && !isTeacher && !isStudent && (
                            <button
                              type="button"
                              onClick={() => handleOpenPreflight(false)}
                              title="Inspect all preflight parameters before drafting with AI"
                              aria-label="Inspect AI timetable preflight parameters"
                              className={cn(
                                'w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer',
                                preflightReport?.status === 'blocked'
                                  ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                  : preflightReport?.status === 'warning'
                                  ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                                  : preflightReport?.status === 'ready'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-white border-sky-200 text-[#185adb] hover:bg-sky-50'
                              )}
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* VIEW B: CHAT CONVERSATION VIEW */
              <div className="space-y-3.5 animate-fade-in-up">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'flex flex-col',
                      m.role === 'user' ? 'items-end' : 'items-start'
                    )}
                  >
                    {/* Role Header */}
                    <div className="flex items-center gap-1.5 mb-1 text-[10px] text-slate-400 px-1">
                      <span className="font-medium">{m.role === 'user' ? 'You' : 'Alpha AI'}</span>
                      <span>•</span>
                      <span>{m.timestamp}</span>
                    </div>

                    {/* Message Bubble */}
                    <div
                      className={cn(
                        'text-xs leading-relaxed transition-all',
                        m.role === 'user'
                          ? 'bg-gradient-to-r from-[#3e83f7] to-[#2563eb] text-white px-4 py-2.5 max-w-[85%] rounded-2xl rounded-br-xs shadow-xs font-medium'
                          : 'alpha-ai-container bg-white/95 text-slate-800 p-4 max-w-[96%] rounded-2xl rounded-bl-xs shadow-2xs w-full'
                      )}
                    >
                      {m.role === 'user' ? (
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      ) : (
                        <div>
                          {/* Rich Markdown Formatter */}
                          <FormattedMessage content={m.content} />

                          {/* Database Transaction Execution Card */}
                          {m.actionResult && (
                            <div className="mt-3.5 pt-3 border-t border-slate-100">
                              <div
                                className={cn(
                                  'rounded-xl border p-3',
                                  m.actionResult.success
                                    ? 'border-emerald-200 bg-emerald-50/60'
                                    : 'border-red-200 bg-red-50/70'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <span
                                    className={cn(
                                      'flex items-center gap-1.5 text-[11px] font-bold',
                                      m.actionResult.success ? 'text-emerald-900' : 'text-red-900'
                                    )}
                                  >
                                    {m.actionResult.success ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                                    ) : (
                                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
                                    )}
                                    <span>
                                      {m.actionResult.success ? 'Database Transaction Executed' : 'Action Blocked / Conflict'}
                                    </span>
                                  </span>
                                  {m.actionResult.action && (
                                    <span
                                      className={cn(
                                        'px-2 py-0.5 rounded text-[9px] font-mono font-bold border',
                                        m.actionResult.success
                                          ? 'bg-emerald-200/60 text-emerald-900 border-emerald-300'
                                          : 'bg-red-200/60 text-red-900 border-red-300'
                                      )}
                                    >
                                      {m.actionResult.action}
                                    </span>
                                  )}
                                </div>
                                <p
                                  className={cn(
                                    'text-[11px] font-medium',
                                    m.actionResult.success ? 'text-emerald-950' : 'text-red-950'
                                  )}
                                >
                                  {m.actionResult.success ? m.actionResult.message : (m.actionResult.error || m.actionResult.message)}
                                </p>
                                <div
                                  className={cn(
                                    'mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]',
                                    m.actionResult.success ? 'text-emerald-700' : 'text-red-700'
                                  )}
                                >
                                  <span>{m.actionResult.success ? 'Live PostgreSQL State' : 'No Changes Committed'}</span>
                                  <div className="flex items-center gap-2.5">
                                    {m.actionResult.success &&
                                      (m.actionResult.action === 'TIMETABLE_DRAFT_GENERATED' ||
                                        m.actionResult.action === 'TIMETABLE_DRAFT_UPDATED') && (
                                        <>
                                          <a
                                            href="/institution/timetable"
                                            className="font-semibold text-[#185adb] hover:underline inline-flex items-center gap-1"
                                          >
                                            <span>Inspect Draft</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                          <button
                                            type="button"
                                            disabled={loading}
                                            onClick={() => handleSend('Publish the reviewed draft master timetable now.')}
                                            className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                                          >
                                            Publish Draft
                                          </button>
                                        </>
                                      )}
                                    {m.actionResult.success && (
                                      <button
                                        onClick={() =>
                                          window.dispatchEvent(
                                            new CustomEvent('platform-data-changed', {
                                              detail: m.actionResult,
                                            })
                                          )
                                        }
                                        className="font-semibold text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
                                      >
                                        <RefreshCw className="w-2.5 h-2.5" />
                                        Refresh Views
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Message Actions */}
                          <div className="mt-2.5 flex items-center justify-end gap-2 text-[10px] text-slate-400">
                            <button
                              onClick={() => handleCopyMessage(m.id, m.content)}
                              className="flex items-center gap-1 hover:text-slate-700 transition-colors"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-600 font-medium">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Loading Pulse Shimmer */}
                {loading && (
                  <div className="flex items-center gap-2.5 text-slate-500 text-xs py-3 px-3 alpha-ai-container bg-white/90 rounded-2xl w-fit shadow-2xs animate-fade-in-up">
                    <div className="w-5 h-5 rounded-lg bg-[#3e83f7] text-white flex items-center justify-center animate-spin">
                      <AlphaCopilotSparkle className="w-3 h-3" />
                    </div>
                    <span className="font-medium text-slate-700">
                      Alpha AI is querying PostgreSQL & computing response...
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. PERMANENT BOTTOM PILL INPUT BAR (Permanently Fixed at Bottom, flex-shrink-0) */}
          <div className="flex-shrink-0 relative z-20 px-5 pt-2 pb-4 bg-white/40 border-t border-sky-100/50 backdrop-blur-md">
            <div className="alpha-ai-container bg-white/90 px-4 py-1.5 flex items-center gap-3 backdrop-blur-md focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-500/20 transition-all rounded-full">
              <AlphaCopilotSparkle className="w-4 h-4 text-[#3e83f7] flex-shrink-0 animate-pulse" />
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask Alpha AI anything..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none border-none ring-0 font-normal min-w-0"
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                className="w-8 h-8 rounded-full bg-gradient-to-r from-[#3e83f7] to-[#2563eb] hover:from-[#2e74e6] hover:to-[#1d4ed8] text-white flex items-center justify-center shadow-md shadow-sky-300/50 flex-shrink-0 transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5 text-white -rotate-12 translate-x-px" />
              </button>
            </div>
          </div>
        </div>
      )}

      <TimetablePreflightModal
        open={preflightOpen}
        onClose={() => setPreflightOpen(false)}
        preflight={preflightReport}
        loading={preflightLoading}
        onRefresh={() => handleOpenPreflight(true)}
        generating={loading}
        generateLabel="Ask Copilot to Draft Timetable"
        onGenerateDraft={() => {
          const timetableCap = capabilities.find((c) => c.id === 'timetable');
          if (timetableCap) {
            handleSend(timetableCap.prompt);
          }
        }}
      />
    </div>
  );
};
