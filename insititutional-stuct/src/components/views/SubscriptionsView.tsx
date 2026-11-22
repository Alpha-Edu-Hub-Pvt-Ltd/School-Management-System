'use client';

import React, { useState } from 'react';
import {
  GraduationCap,
  CheckCircle2,
  Sparkles,
  CreditCard,
  Building2,
  Shield,
  Layers,
} from 'lucide-react';
import { SubscriptionPlan, Institution } from '@/types';

interface SubscriptionsViewProps {
  plans: SubscriptionPlan[];
  institutions: Institution[];
}

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  plans,
  institutions,
}) => {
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
      features: ['Multi-Campus Sharding', 'Custom Domain & SSO', '24/7 SLA Guarantee', 'Dedicated DB'],
    },
  ];

  const planList = plans && plans.length > 0 ? plans : defaultPlans;

  // Active revenue calculation
  const totalMonthlyMRR = institutions
    .filter((i) => i.status === 'active')
    .reduce((sum, i) => sum + parseFloat(i.monthly_fee?.toString() || '0'), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-100 text-indigo-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
          SaaS Monetization
        </div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          Subscriptions & Billing Plans
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure multi-tenant pricing tiers, student/staff capacity caps, and feature entitlements
        </p>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Monthly Recurring Revenue (MRR)</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">
            ₹{totalMonthlyMRR.toLocaleString('en-IN')}
          </span>
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">
            {institutions.filter((i) => i.status === 'active').length} Active Paying Tenant
          </span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Active Subscription Tier</span>
          <span className="text-2xl font-bold text-indigo-600 block mt-1 capitalize">
            {institutions[0]?.plan_id || 'Professional'}
          </span>
          <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">
            {institutions[0]?.name
              ? `${institutions[0].name} (₹${parseFloat(institutions[0].monthly_fee.toString()).toLocaleString('en-IN')}/mo)`
              : 'Active tenant tier'}
          </span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Configured Tiers</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">4 Tiers</span>
          <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">Starter to Enterprise</span>
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {planList.map((plan: any) => {
          const isCurrentTier = plan.id === (institutions[0]?.plan_id || 'professional');
          const subscribersCount = institutions.filter(
            (i) => i.plan_id === plan.id && i.status === 'active'
          ).length;

          return (
            <div
              key={plan.id}
              className={`rounded-2xl p-5 border relative flex flex-col justify-between transition-all ${
                isCurrentTier
                  ? 'border-indigo-500 bg-indigo-50/20 shadow-md ring-1 ring-indigo-500'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              {isCurrentTier && (
                <span className="absolute -top-3 right-4 px-2.5 py-0.5 text-[10px] font-bold text-white bg-indigo-600 rounded-full shadow-sm flex items-center gap-1">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Selected Tier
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
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Active Tenants:</span>
                    <span className="font-semibold text-indigo-600">
                      {subscribersCount} institution{subscribersCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                {/* Features */}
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
                <span className="w-full block py-1.5 text-center text-xs font-semibold text-indigo-600 bg-indigo-50 rounded-xl">
                  {subscribersCount > 0 ? `${subscribersCount} Active Tenant` : 'Available Tier'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
