'use client';

import React from 'react';
import {
  Download, CheckCircle2, Award, FileText, Key, Eye, FileCheck, Sparkle, History
} from 'lucide-react';

export function StaffComplianceAndHistoryTabs({
  activeTab,
  staff,
  institution,
  academic,
  salary,
  documents,
  performance,
  account,
  history,
  setFeedbackMsg,
  setIsDocUploadOpen,
  setPreviewDoc,
  setIsAccessModalOpen,
  setAccessForm,
  handleDownloadDoc,
}: {
  activeTab: string;
  staff: any;
  institution: any;
  academic: any;
  salary: any;
  documents: any[];
  performance: any;
  account: any;
  history: any[];
  setFeedbackMsg: (msg: string | null) => void;
  setIsDocUploadOpen: (open: boolean) => void;
  setPreviewDoc: (doc: any) => void;
  setIsAccessModalOpen: (open: boolean) => void;
  setAccessForm: (form: any) => void;
  handleDownloadDoc: (doc: any) => void;
}) {
  return (
    <>
        {/* ========================================================
            TAB 8: DOCUMENTS
           ======================================================== */}
        {activeTab === 'documents' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Uploaded Certificates & Legal Documents</h2>
                <p className="text-xs text-slate-400">Educational degrees, experience letters, identity verification, and contracts</p>
              </div>
              <button
                onClick={() => setIsDocUploadOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl transition-colors"
              >
                + Upload New File
              </button>
            </div>

            {documents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {documents.map((doc: any, idx: number) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center font-bold">
                        <FileCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-bold text-slate-800 block text-xs">{doc.name}</span>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                          <span>{doc.type}</span>
                          <span>•</span>
                          <span>{doc.size}</span>
                          <span>•</span>
                          <span>{doc.upload_date}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {doc.verified ? 'Verified' : 'Uploaded'}
                      </span>
                      <button
                        onClick={() => setPreviewDoc(doc)}
                        className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-lg"
                        title="Preview File"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDownloadDoc(doc)}
                        className="p-1.5 text-[#185adb] hover:bg-sky-50 rounded-lg"
                        title="Download File"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700">No documents uploaded yet</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Upload verified degree certificates, teaching licenses, identity verification, or service contracts for this staff member.
                </p>
                <button
                  type="button"
                  onClick={() => setIsDocUploadOpen(true)}
                  className="mt-1 px-3.5 py-2 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 border border-sky-200/70 rounded-xl transition-colors"
                >
                  + Upload First Document
                </button>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 9: PERFORMANCE
           ======================================================== */}
        {activeTab === 'performance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Appraisal Summary */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Annual Faculty Performance Appraisal
                </h3>
                <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-100 space-y-1">
                  <span className="text-xs font-medium text-slate-800">Overall Annual Rating</span>
                  <div className="text-lg font-bold text-slate-900">
                    {performance.annual_rating || 'Not yet rated'}
                  </div>
                  <span className="text-[11px] text-[#185adb] font-medium">
                    {performance.appraisal_note || 'No formal appraisal recorded'}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-100 space-y-1">
                  <span className="text-xs font-medium text-emerald-800">Student &amp; Parent Satisfaction Score</span>
                  <div className="text-lg font-bold text-emerald-950">
                    {performance.student_feedback_score || 'No evaluation recorded'}
                  </div>
                  <span className="text-[11px] text-emerald-700 font-medium">Based on academic evaluation metrics</span>
                </div>
              </div>

              {/* Achievements & Awards */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Key Achievements & Honours
                </h3>
                <div className="space-y-2.5 text-xs">
                  {(performance.achievements || []).length > 0 ? (
                    (performance.achievements || []).map((ach: string, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5">
                        <Award className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <span className="font-semibold text-slate-800">{ach}</span>
                      </div>
                    ))
                  ) : (
                    <div className="py-6 text-center text-slate-400 text-xs italic">
                      No institutional honors or achievements recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Certifications & Disciplinary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3 text-xs">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Pedagogical Certifications & Badges
                </h3>
                <div className="space-y-2">
                  {(performance.certifications || []).length > 0 ? (
                    (performance.certifications || []).map((cert: string, idx: number) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl text-slate-800 font-medium flex items-center gap-2">
                        <Sparkle className="w-3.5 h-3.5 text-[#185adb]" />
                        <span>{cert}</span>
                      </div>
                    ))
                  ) : (
                    <div className="py-6 text-center text-slate-400 text-xs italic">
                      No pedagogical certifications listed.
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3 text-xs">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-slate-500">
                  Disciplinary Record & Warnings
                </h3>
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 text-emerald-800">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Clean Institutional Record</span>
                  </div>
                  <p className="text-[11px] text-emerald-700 mt-1">
                    No warnings, disciplinary actions, or compliance issues logged.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 10: ACCOUNT & ACCESS
           ======================================================== */}
        {activeTab === 'access' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Portal Credentials & Security Permissions</h2>
              <p className="text-xs text-slate-400">Institutional SSO login status, role assignments, and authentication audit</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Portal Username / SSO</span>
                <span className="font-semibold text-slate-900 text-sm mt-0.5 block">{account.login_username || staff.email}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Assigned Security Role</span>
                <span className="font-semibold text-[#185adb] text-sm mt-0.5 block">{account.assigned_role || staff.staff_type || 'Faculty'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Login Status</span>
                <span className="font-semibold text-emerald-600 text-sm mt-0.5 block">{account.portal_status || (staff.status === 'active' ? 'Active' : staff.status || 'Not set')}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Two-Factor Authentication</span>
                <span className="font-semibold text-slate-800 text-sm mt-0.5 block">{account.two_factor_auth || 'Not configured'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Last Logged In</span>
                <span className="font-semibold text-slate-800 text-sm mt-0.5 block">{account.last_login || 'No login recorded'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Authorized IP / Network</span>
                <span className="font-semibold text-slate-800 text-sm mt-0.5 block">{account.ip_logged || 'Not recorded'}</span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3">
              <button
                onClick={() => setFeedbackMsg('Password reset link sent to ' + staff.email)}
                className="px-4 py-2 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
              >
                Reset Password
              </button>
              <button
                onClick={() => {
                  setAccessForm({
                    assigned_role: account.assigned_role || 'Teacher & Class Coordinator',
                    portal_status: account.portal_status || 'Active',
                    two_factor_auth: account.two_factor_auth || 'Enabled',
                  });
                  setIsAccessModalOpen(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Modify Access Permissions
              </button>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 11: HISTORY
           ======================================================== */}
        {activeTab === 'history' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Career & Institutional History Timeline</h2>
              <p className="text-xs text-slate-400">Promotions, designation adjustments, salary appraisals, and confirmation milestones</p>
            </div>

            {history.length > 0 ? (
              <div className="space-y-6 relative pl-6 border-l-2 border-sky-100 text-xs">
                {history.map((item: any, idx: number) => (
                  <div key={idx} className="relative">
                    <div className="w-3.5 h-3.5 rounded-full bg-[#185adb] border-2 border-white shadow-xs absolute -left-[31px] top-0.5" />
                    <span className="font-mono text-[11px] text-[#185adb] font-bold block">{item.date}</span>
                    <p className="font-semibold text-slate-900 text-sm mt-0.5">{item.event}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
                  <History className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700">No career history milestones recorded yet</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {staff?.date_joined
                    ? `Joined ${institution?.name || 'this institution'} on ${staff.date_joined}. Promotions and appraisals will appear here.`
                    : 'Promotions, confirmation milestones, and salary revisions will appear here once recorded.'}
                </p>
              </div>
            )}
          </div>
        )}
    </>
  );
}
