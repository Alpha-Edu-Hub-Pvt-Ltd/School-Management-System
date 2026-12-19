'use client';

import React, { useState } from 'react';
import {
  Download, CheckCircle2, Phone, RefreshCw, X, User, Heart, Building2, BookOpen
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { TeacherSubjectMatrix } from './TeacherSubjectMatrix';

export function StaffDetailModals({
  staff,
  saveLoading,
  isEditModalOpen,
  setIsEditModalOpen,
  editForm,
  setEditForm,
  handleSaveProfile,
  availableClasses = [],
  subjectsCatalog = [],
  designationsCatalog = [],
  isLeaveModalOpen,
  setIsLeaveModalOpen,
  leaveModalForm,
  setLeaveModalForm,
  handleApplyLeaveSubmit,
  isDocUploadOpen,
  setIsDocUploadOpen,
  docForm,
  setDocForm,
  handleUploadDocumentSubmit,
  previewDoc,
  setPreviewDoc,
  handleDownloadDoc,
  isAccessModalOpen,
  setIsAccessModalOpen,
  accessForm,
  setAccessForm,
  handleSaveAccessSubmit,
}: {
  staff: any;
  saveLoading: boolean;
  isEditModalOpen: boolean;
  setIsEditModalOpen: (v: boolean) => void;
  editForm: any;
  setEditForm: (v: any) => void;
  handleSaveProfile: (e: React.FormEvent) => void;
  availableClasses?: any[];
  subjectsCatalog?: any[];
  designationsCatalog?: any[];
  isLeaveModalOpen: boolean;
  setIsLeaveModalOpen: (v: boolean) => void;
  leaveModalForm: any;
  setLeaveModalForm: (v: any) => void;
  handleApplyLeaveSubmit: (e: React.FormEvent) => void;
  isDocUploadOpen: boolean;
  setIsDocUploadOpen: (v: boolean) => void;
  docForm: any;
  setDocForm: (v: any) => void;
  handleUploadDocumentSubmit: (e: React.FormEvent) => void;
  previewDoc: any;
  setPreviewDoc: (v: any) => void;
  handleDownloadDoc: (doc: any) => void;
  isAccessModalOpen: boolean;
  setIsAccessModalOpen: (v: boolean) => void;
  accessForm: any;
  setAccessForm: (v: any) => void;
  handleSaveAccessSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <>

      {/* FULL TEACHER PROFILE EDITOR DRAWER */}
      {isEditModalOpen && (
        <TeacherProfileEditorDrawer
          staff={staff}
          saveLoading={saveLoading}
          setIsEditModalOpen={setIsEditModalOpen}
          editForm={editForm}
          setEditForm={setEditForm}
          handleSaveProfile={handleSaveProfile}
          availableClasses={availableClasses}
          subjectsCatalog={subjectsCatalog}
          designationsCatalog={designationsCatalog}
        />
      )}

      {/* APPLY LEAVE ON BEHALF MODAL */}
      {isLeaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Apply Leave for {staff.full_name}</h3>
              <button onClick={() => setIsLeaveModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleApplyLeaveSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                <select
                  value={leaveModalForm.leave_type}
                  onChange={(e) => setLeaveModalForm({ ...leaveModalForm, leave_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Earned Leave">Earned Leave</option>
                  <option value="Medical Leave">Medical Leave</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={leaveModalForm.start_date}
                    onChange={(e) => setLeaveModalForm({ ...leaveModalForm, start_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={leaveModalForm.end_date}
                    onChange={(e) => setLeaveModalForm({ ...leaveModalForm, end_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={leaveModalForm.reason}
                  onChange={(e) => setLeaveModalForm({ ...leaveModalForm, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsLeaveModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saveLoading} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50">
                  {saveLoading ? 'Submitting...' : 'Submit Leave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPLOAD DOCUMENT MODAL */}
      {isDocUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Attach Staff Document</h3>
              <button onClick={() => setIsDocUploadOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUploadDocumentSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. M.Ed Degree Certificate"
                  value={docForm.name}
                  onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={docForm.type}
                  onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Education">Education</option>
                  <option value="Certification">Certification</option>
                  <option value="Legal">Legal / Contract</option>
                  <option value="Identity">Identity</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document File</label>
                <label className="w-full px-3 py-2 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      e.target.value = '';
                      setDocForm({ ...docForm, file: picked });
                    }}
                  />
                  <span className="truncate">
                    {docForm.file ? docForm.file.name : 'Choose a file (PDF, image, Word or text, up to 10 MB)'}
                  </span>
                </label>
                <input
                  type="url"
                  placeholder="Or paste a link (https://...)"
                  value={docForm.file_url}
                  onChange={(e) => setDocForm({ ...docForm, file_url: e.target.value })}
                  className="w-full mt-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsDocUploadOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saveLoading} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50">
                  {saveLoading ? 'Saving...' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PREVIEW DOCUMENT MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">{previewDoc.name}</h3>
              <button onClick={() => setPreviewDoc(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div><span className="font-semibold text-slate-800">Staff:</span> {staff.full_name} ({staff.staff_code})</div>
              <div><span className="font-semibold text-slate-800">Category:</span> {previewDoc.type}</div>
              <div><span className="font-semibold text-slate-800">Uploaded:</span> {previewDoc.upload_date}</div>
              <div><span className="font-semibold text-slate-800">Verification:</span> {previewDoc.verified ? 'Verified' : 'Pending'}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPreviewDoc(null)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs">Close</button>
              <button type="button" onClick={() => handleDownloadDoc(previewDoc)} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold text-xs flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECURITY ACCESS MODAL */}
      {isAccessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Security &amp; Portal Permissions</h3>
              <button onClick={() => setIsAccessModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccessSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Security Role</label>
                <input
                  type="text"
                  required
                  value={accessForm.assigned_role}
                  onChange={(e) => setAccessForm({ ...accessForm, assigned_role: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Portal Login Status</label>
                  <select
                    value={accessForm.portal_status}
                    onChange={(e) => setAccessForm({ ...accessForm, portal_status: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Active">Active</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Two-Factor Auth</label>
                  <select
                    value={accessForm.two_factor_auth}
                    onChange={(e) => setAccessForm({ ...accessForm, two_factor_auth: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Enabled">Enabled</option>
                    <option value="Optional">Optional</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAccessModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saveLoading} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50">
                  {saveLoading ? 'Saving...' : 'Save Permissions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function TeacherProfileEditorDrawer({
  staff,
  saveLoading,
  setIsEditModalOpen,
  editForm,
  setEditForm,
  handleSaveProfile,
  availableClasses,
  subjectsCatalog,
  designationsCatalog = [],
}: {
  staff: any;
  saveLoading: boolean;
  setIsEditModalOpen: (v: boolean) => void;
  editForm: any;
  setEditForm: (v: any) => void;
  handleSaveProfile: (e: React.FormEvent) => void;
  availableClasses: any[];
  subjectsCatalog: any[];
  designationsCatalog?: any[];
}) {
  const [sectionTab, setSectionTab] = useState<'identity' | 'employment' | 'academics'>('identity');

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white w-full max-w-4xl h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">Edit Faculty Dossier</h3>
            <p className="text-xs text-slate-500">
              {staff.full_name} ({staff.staff_code}) — Complete Identity, Employment &amp; Subject Qualifications
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsEditModalOpen(false)}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Nav */}
        <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center gap-2 overflow-x-auto shrink-0">
          {[
            { id: 'identity', label: '1. Identity, Contact & Emergency', icon: User },
            { id: 'employment', label: '2. Employment & Compensation', icon: Building2 },
            { id: 'academics', label: '3. Primary / Secondary Subjects & Homeroom', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSectionTab(item.id as any)}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors',
                  sectionTab === item.id
                    ? 'bg-[#185adb] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSaveProfile} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
            {sectionTab === 'identity' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Full Legal Name *</label>
                    <input
                      type="text"
                      required
                      value={editForm.full_name}
                      onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Official Email *</label>
                    <input
                      type="email"
                      required
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mobile Phone *</label>
                    <input
                      type="text"
                      required
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={editForm.dob}
                      onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                    <select
                      value={editForm.gender}
                      onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    >
                      <option value="">Not specified</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                    <select
                      value={editForm.blood_group}
                      onChange={(e) => setEditForm({ ...editForm, blood_group: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    >
                      <option value="">Not specified</option>
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Languages Spoken (comma-separated)</label>
                    <input
                      type="text"
                      placeholder="English, Hindi, Punjabi"
                      value={editForm.languages_text}
                      onChange={(e) => setEditForm({ ...editForm, languages_text: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Residential Address</label>
                    <input
                      type="text"
                      placeholder="Street, Locality, City, PIN"
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>

                {/* Emergency Contact */}
                <div className="p-4 rounded-2xl bg-rose-50/40 border border-rose-100 space-y-3">
                  <h4 className="font-bold text-rose-700 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5" />
                    <span>Emergency Contact</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contact Name</label>
                      <input
                        type="text"
                        placeholder="Full name"
                        value={editForm.emergency_name}
                        onChange={(e) => setEditForm({ ...editForm, emergency_name: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-rose-200/80 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Relation</label>
                      <input
                        type="text"
                        placeholder="Spouse / Parent / Sibling"
                        value={editForm.emergency_relation}
                        onChange={(e) => setEditForm({ ...editForm, emergency_relation: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-rose-200/80 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Emergency Phone</label>
                      <input
                        type="text"
                        placeholder="+91 ..."
                        value={editForm.emergency_phone}
                        onChange={(e) => setEditForm({ ...editForm, emergency_phone: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-rose-200/80 rounded-xl"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Teaching Philosophy / Brief Bio</label>
                  <textarea
                    rows={3}
                    placeholder="Academic focus, experience summary..."
                    value={editForm.bio}
                    onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
              </div>
            )}

            {sectionTab === 'employment' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Designation *</label>
                  <input
                    type="text"
                    required
                    list={designationsCatalog.length > 0 ? 'dossier-designation-list' : undefined}
                    value={editForm.designation}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                  {designationsCatalog.length > 0 && (
                    <datalist id="dossier-designation-list">
                      {designationsCatalog.map((d: any) => (
                        <option key={d.id || d.name} value={d.name} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Department *</label>
                  <input
                    type="text"
                    required
                    list={subjectsCatalog.length > 0 ? 'dossier-subject-list' : undefined}
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                  {subjectsCatalog.length > 0 && (
                    <datalist id="dossier-subject-list">
                      {subjectsCatalog.map((s: any) => (
                        <option key={s.id || s.name} value={s.name} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Staff Role</label>
                  <select
                    value={editForm.staff_type}
                    onChange={(e) => setEditForm({ ...editForm, staff_type: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Teacher">Teacher</option>
                    <option value="HOD">Head of Department (HOD)</option>
                    <option value="Coordinator">Academic Coordinator</option>
                    <option value="Principal">Principal / Vice Principal</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Employment Type</label>
                  <select
                    value={editForm.employment_type}
                    onChange={(e) => setEditForm({ ...editForm, employment_type: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Visiting">Visiting Faculty</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date Joined</label>
                  <input
                    type="date"
                    value={editForm.date_joined}
                    onChange={(e) => setEditForm({ ...editForm, date_joined: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reporting Manager</label>
                  <input
                    type="text"
                    value={editForm.reporting_to}
                    onChange={(e) => setEditForm({ ...editForm, reporting_to: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly Salary (INR)</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.monthly_salary}
                    onChange={(e) => setEditForm({ ...editForm, monthly_salary: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Qualifications</label>
                  <input
                    type="text"
                    placeholder="M.Sc., B.Ed."
                    value={editForm.qualifications}
                    onChange={(e) => setEditForm({ ...editForm, qualifications: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Total Experience</label>
                  <input
                    type="text"
                    placeholder="e.g. 6 Years"
                    value={editForm.total_experience}
                    onChange={(e) => setEditForm({ ...editForm, total_experience: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Work Shift</label>
                  <input
                    type="text"
                    placeholder="08:00 AM - 02:30 PM"
                    value={editForm.work_shift}
                    onChange={(e) => setEditForm({ ...editForm, work_shift: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contract Duration</label>
                  <input
                    type="text"
                    placeholder="Permanent / Annual Contract"
                    value={editForm.contract_duration}
                    onChange={(e) => setEditForm({ ...editForm, contract_duration: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Probation Status</label>
                  <input
                    type="text"
                    placeholder="Confirmed / 6 Months"
                    value={editForm.probation_period}
                    onChange={(e) => setEditForm({ ...editForm, probation_period: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
            )}

            {sectionTab === 'academics' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Homeroom Class &amp; Section</label>
                    <select
                      value={editForm.homeroom_class_id}
                      onChange={(e) => setEditForm({ ...editForm, homeroom_class_id: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="">No Homeroom Assigned</option>
                      {availableClasses.map((cls: any) => {
                        const takenByOther = cls.homeroom_teacher_id && cls.homeroom_teacher_id !== staff.id;
                        const label = cls.class_label || `${cls.class_grade} - ${cls.section}`;
                        return (
                          <option key={cls.id} value={cls.id} disabled={takenByOther}>
                            {label} {cls.room_number ? `(Room ${cls.room_number})` : ''} {takenByOther ? '— Assigned' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Max Weekly Periods Capacity</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={editForm.max_periods_per_week}
                      onChange={(e) => setEditForm({ ...editForm, max_periods_per_week: Number(e.target.value) || 30 })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Examination Responsibility</label>
                    <input
                      type="text"
                      placeholder="e.g. Science Lab Evaluator"
                      value={editForm.examination_duties}
                      onChange={(e) => setEditForm({ ...editForm, examination_duties: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div>
                    <h4 className="font-bold text-slate-900">Grade-Level Subject Matrix (Subject + Roman Class)</h4>
                    <p className="text-[11px] text-slate-500">
                      Check Primary (P) or Secondary (S) subjects by class level (e.g. Science VI vs Science XII) so timetable auto-scheduling assigns only level-qualified faculty.
                    </p>
                  </div>
                  <TeacherSubjectMatrix
                    primarySubjects={editForm.primary_subjects || []}
                    secondarySubjects={editForm.secondary_subjects || []}
                    onChange={(nextP, nextS) =>
                      setEditForm({ ...editForm, primary_subjects: nextP, secondary_subjects: nextS })
                    }
                    classesCatalog={availableClasses}
                    subjectsCatalog={subjectsCatalog}
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Faculty Teaching &amp; Lab Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Specific lab slots, mentoring duties, or availability constraints..."
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0 text-xs">
            <span className="text-slate-400">
              Primary: <strong className="text-slate-700">{(editForm.primary_subjects || []).length}</strong> • Secondary:{' '}
              <strong className="text-slate-700">{(editForm.secondary_subjects || []).length}</strong>
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveLoading}
                className="px-5 py-2 font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saveLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Dossier...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save Complete Profile</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
