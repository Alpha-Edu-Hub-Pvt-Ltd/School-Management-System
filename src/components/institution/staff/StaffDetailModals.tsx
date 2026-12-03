'use client';

import React from 'react';
import {
  Download, CheckCircle2, Phone, RefreshCw, X
} from 'lucide-react';

export function StaffDetailModals({
  staff,
  saveLoading,
  isEditModalOpen,
  setIsEditModalOpen,
  editForm,
  setEditForm,
  handleSaveProfile,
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

      {/* EDIT PROFILE MODAL */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-lg p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit Staff Profile</h3>
                <p className="text-xs text-slate-500">Updating official profile for {staff.staff_code}</p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name (Locked)</label>
                <input
                  type="text"
                  readOnly
                  value={editForm.full_name}
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email (Locked)</label>
                  <input
                    type="email"
                    readOnly
                    value={editForm.email}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone (Locked)</label>
                  <input
                    type="text"
                    readOnly
                    value={editForm.phone}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    required
                    value={editForm.designation}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reporting Manager</label>
                  <input
                    type="text"
                    value={editForm.reporting_to}
                    onChange={(e) => setEditForm({ ...editForm, reporting_to: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly Gross (INR)</label>
                  <input
                    type="number"
                    value={editForm.monthly_salary}
                    onChange={(e) => setEditForm({ ...editForm, monthly_salary: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveLoading}
                  className="px-4 py-2 font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                >
                  {saveLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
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
                <label className="block font-semibold text-slate-700 mb-1">File URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={docForm.file_url}
                  onChange={(e) => setDocForm({ ...docForm, file_url: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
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
              <h3 className="text-base font-bold text-slate-900">Security & Portal Permissions</h3>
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
