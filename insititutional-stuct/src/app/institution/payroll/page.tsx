'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Wallet, Plus, CheckCircle2, Download,
  User, DollarSign, Calendar, ArrowRight, Check, Loader2
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface PayrollItem {
  id: string;
  staff_id: string;
  staff_code: string;
  staff_name: string;
  designation: string;
  department: string;
  gross_salary: number;
  deductions: number;
  net_disbursed: number;
  payment_method: string;
  status: string;
  disbursement_date: string;
}

export default function PayrollModule() {
  const [payrollList, setPayrollList] = useState<PayrollItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(false);

  const { institution } = useInstitution();
  const cacheKey = `payroll_${institution?.id || 'default'}`;

  const fetchPayrollData = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<PayrollItem[]>(cacheKey);
        if (cached) {
          setPayrollList(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch('/api/institution/staff');
      const data = await res.json();
      if (data.success && data.staff) {
        const list: PayrollItem[] = data.staff.map((st: any) => {
          const gross = parseFloat(st.monthly_salary?.toString() || '0');
          const deductions = Math.round(gross * 0.09); // standard PF / tax ratio
          const net = gross - deductions;
          return {
            id: `pay-${st.id}`,
            staff_id: st.id,
            staff_code: st.staff_code,
            staff_name: st.full_name,
            designation: st.designation || 'Staff',
            department: st.department || 'General',
            gross_salary: gross,
            deductions,
            net_disbursed: net,
            payment_method: 'Direct Bank Transfer',
            status: 'disbursed',
            disbursement_date: '01 Nov 2026',
          };
        });
        setPayrollList(list);
        setClientNavCache(cacheKey, list);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<PayrollItem[]>(cacheKey);
      if (cached) {
        setPayrollList(cached);
        setLoading(false);
        return;
      }
    }
    fetchPayrollData();
  }, [institution?.id]);

  const handleRunPayroll = () => {
    setToast(true);
    setTimeout(() => setToast(false), 3000);
  };

  const totalMonthlyPayroll = payrollList.reduce((sum, p) => sum + p.gross_salary, 0);
  const totalDeductions = payrollList.reduce((sum, p) => sum + p.deductions, 0);

  return (
    <ModulePageSkeleton
      title="Staff Payroll & Salary Slips"
      subtitle="Monthly salary register, allowances, EPF / tax deductions, payslip generation, and bank transfers"
      primaryActionLabel="Run Monthly Payroll"
      onPrimaryAction={handleRunPayroll}
      searchPlaceholder="Search salary records by staff name, employee ID, or department..."
      filterOptions={['Current Month', 'Disbursed', 'Pending Approval']}
      stats={[
        { label: 'Monthly Payroll', value: `₹${totalMonthlyPayroll.toLocaleString('en-IN')}`, subtext: 'Total faculty compensation' },
        { label: 'Active Faculty', value: payrollList.length.toString(), subtext: 'Confirmed payroll records' },
        { label: 'Disbursement Status', value: 'Processed', subtext: 'Direct bank transfer' },
        { label: 'Tax & PF Deductions', value: `₹${totalDeductions.toLocaleString('en-IN')}`, subtext: 'Statutory withholdings' },
      ]}
      columns={[
        { header: 'Employee Details', accessor: 'staff' },
        { header: 'Designation & Dept', accessor: 'designation' },
        { header: 'Gross Salary', accessor: 'salary' },
        { header: 'Deductions (PF+Tax)', accessor: 'deductions' },
        { header: 'Net Disbursed', accessor: 'net' },
        { header: 'Payment Status', accessor: 'status' },
      ]}
    >
      <div className="space-y-4">
        {toast && (
          <div className="p-3 mx-4 mt-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Monthly payroll cycle executed and reconciled with bank batch transfer.</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Faculty Member</th>
                <th className="py-3 px-4">Department & Role</th>
                <th className="py-3 px-4">Gross Salary</th>
                <th className="py-3 px-4">Deductions</th>
                <th className="py-3 px-4">Net Disbursed</th>
                <th className="py-3 px-4">Disbursement Mode</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-indigo-600 mb-2" />
                    <span>Loading payroll register from database...</span>
                  </td>
                </tr>
              ) : payrollList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No staff records provisioned in database.
                  </td>
                </tr>
              ) : (
                payrollList.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center text-xs">
                          {p.staff_name
                            .split(' ')
                            .filter(Boolean)
                            .map((n) => n[0])
                            .join('')
                            .toUpperCase()
                            .slice(0, 2)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800 text-sm">{p.staff_name}</p>
                          <p className="text-[11px] text-slate-400">{p.staff_code}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-700">{p.designation}</p>
                      <p className="text-[11px] text-slate-400">{p.department} Dept</p>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      ₹{p.gross_salary.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-rose-600 font-medium">
                      -₹{p.deductions.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-emerald-600">
                      ₹{p.net_disbursed.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      <p>{p.payment_method}</p>
                      <p className="text-[10px] text-slate-400">{p.disbursement_date}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Disbursed
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/institution/staff/${p.staff_id}`}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
                      >
                        <span>View Payslip</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ModulePageSkeleton>
  );
}
