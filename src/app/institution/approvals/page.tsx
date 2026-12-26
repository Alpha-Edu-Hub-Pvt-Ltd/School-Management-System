'use client';

import React from 'react';
import { ClipboardCheck } from 'lucide-react';
import { ApprovalInbox } from '@/components/erp/approvals/ApprovalInbox';
import { ModuleGate } from '@/components/shared/ModuleGate';

export default function InstitutionApprovalsPage() {
  return (
    <ModuleGate moduleKey="approval_workflows">
      <div className="space-y-6 p-4 md:p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ClipboardCheck className="h-6 w-6 text-[#185adb]" />
            Approvals Inbox
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review sensitive maker-checker requests (refunds, discounts, payroll, attendance corrections).
          </p>
        </div>
        <ApprovalInbox />
      </div>
    </ModuleGate>
  );
}
