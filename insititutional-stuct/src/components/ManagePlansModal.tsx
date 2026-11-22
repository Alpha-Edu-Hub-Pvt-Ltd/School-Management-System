'use client';

import React from 'react';
import { X, GraduationCap, CheckCircle2, ShieldCheck } from 'lucide-react';
import { SubscriptionPlan } from '@/types';

interface ManagePlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  plans: SubscriptionPlan[];
}

export const ManagePlansModal: React.FC<ManagePlansModalProps> = ({
  isOpen,
  onClose,
  plans,
}) => {
  if (!isOpen) return null;

  const defaultPlans = [
    {
      id: 'starter',
      name: 'Starter',
      monthly_price: 4999,
      student_limit: 500,
      staff_limit: 40,
      description: 'Core institutional management for emerging schools',
      features: ['Attendance & Timetables', 'Report Cards', 'Fee Tracking', 'Email Support'],
    },
    {
      id: 'growth',
      name: 'Growth',
      monthly_price: 8999,
      student_limit: 1000,
      staff_limit: 80,
      description: 'Intermediate suite with SMS alerts & parent portals',
      features: ['Parent Mobile Portal', 'Custom Grading System', 'Online Fee Gateway', 'Priority Support'],
    },
    {
      id: 'professional',
      name: 'Professional',
      monthly_price: 14999,
      student_limit: 2500,
      staff_limit: 180,
      description: 'Comprehensive tier for large competitive academies',
      features: ['Advanced Analytics', 'Automated Substitution', 'Payroll & HR', 'Dedicated Manager'],
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      monthly_price: 24999,
      student_limit: 6000,
      staff_limit: 400,
      description: 'Custom quotas, multi-branch control & SLA warranty',
      features: ['Multi-Campus Sharding', 'Custom Domain & SSO', '24/7 SLA Guarantee', 'On-Prem / Dedicated DB'],
    },
  ];

  const planList = plans && plans.length > 0 ? plans : defaultPlans;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Subscription & Pricing Plans
              </h3>
              <p className="text-xs text-slate-400">
                Multi-tenant pricing tiers, student thresholds, and feature allocation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Plan Cards Grid */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {planList.map((plan: any) => {
            const isPopular = plan.id === 'professional';
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-5 border relative flex flex-col justify-between transition-all ${
                  isPopular
                    ? 'border-indigo-500 bg-indigo-50/20 shadow-md ring-1 ring-indigo-500'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {isPopular && (
                  <span className="absolute -top-3 right-4 px-2 py-0.5 text-[10px] font-bold text-white bg-indigo-600 rounded-full shadow-sm flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Popular
                  </span>
                )}

                <div>
                  <h4 className="text-sm font-bold text-slate-900 capitalize">{plan.name}</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                    {plan.description || 'Configured plan tier'}
                  </p>

                  <div className="my-3 pb-3 border-b border-slate-100">
                    <span className="text-xl font-bold text-slate-900">
                      ₹{parseFloat(plan.monthly_price).toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-400 font-normal"> / month</span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 mb-4">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Student Quota:</span>
                      <span className="font-semibold text-slate-800">
                        {plan.student_limit?.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Staff Quota:</span>
                      <span className="font-semibold text-slate-800">
                        {plan.staff_limit?.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Feature items */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    {(plan.features || [
                      'Institutional Dashboard',
                      'Role Permissions',
                      'Automated Backups',
                    ]).map((feat: string, idx: number) => (
                      <div key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 flex-shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100">
                  <span className="w-full block py-1.5 text-center text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors cursor-pointer">
                    Configured Active
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
