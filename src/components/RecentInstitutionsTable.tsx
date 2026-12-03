'use client';

import React, { useState } from 'react';
import {
  Building2,
  ArrowRight,
  MoreHorizontal,
  MapPin,
  CheckCircle,
  Clock,
  Sliders,
  Power,
  ShieldAlert,
  ExternalLink,
} from 'lucide-react';
import Link from 'next/link';
import { Institution } from '@/types';
import { cn, getInstitutionCredentialEmail } from '@/lib/utils';

interface RecentInstitutionsTableProps {
  institutions: Institution[];
  onViewAll: () => void;
  onSetCapacity: (inst: Institution) => void;
  onToggleStatus: (inst: Institution, newStatus: string) => void;
}

export const RecentInstitutionsTable: React.FC<RecentInstitutionsTableProps> = ({
  institutions,
  onViewAll,
  onSetCapacity,
  onToggleStatus,
}) => {
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const handleLaunchInstitution = async (instId: string) => {
    setActiveMenuId(null);
    if (typeof document !== 'undefined') {
      document.cookie = `alpha_active_institution_id=${instId}; path=/; max-age=2592000; SameSite=Lax`;
    }
    try {
      await fetch('/api/institution/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institutionId: instId }),
      });
    } catch {}
    window.location.href = `/institution?institutionId=${instId}`;
  };

  const getInstitutionIcon = (inst: Institution) => {
    return (
      <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center flex-shrink-0">
        <Building2 className="w-4 h-4" />
      </div>
    );
  };

  const getPlanBadge = (planId: string) => {
    const formatted = planId ? planId.charAt(0).toUpperCase() + planId.slice(1) : 'Standard';
    if (planId === 'professional' || planId === 'enterprise') {
      return (
        <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-sky-50 text-[#3e83f7] border border-sky-200/80">
          {formatted}
        </span>
      );
    }
    if (planId === 'growth') {
      return (
        <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-[#2563eb] border border-blue-200/80">
          {formatted}
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
        {formatted}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    if (status === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Active
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-500">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Pending
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        Inactive
      </span>
    );
  };

  // Display top 3 matching screenshot
  const displayInstitutions = institutions.slice(0, 3);

  return (
    <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-6 border border-slate-200/70 shadow-2xs hover:shadow-md transition-all duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center shadow-2xs flex-shrink-0">
            <Building2 className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 leading-tight">
              Recent Institutions
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Recently added or updated school tenants</p>
          </div>
        </div>

        <button
          onClick={onViewAll}
          className="text-xs font-semibold text-[#3e83f7] hover:text-[#2563eb] flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-sky-50/60 transition-colors cursor-pointer"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 font-mono text-[10px] uppercase tracking-wider border-b border-slate-200/60">
              <th className="py-2.5 pr-4 font-semibold">Institution</th>
              <th className="py-2.5 px-3 font-semibold">Location</th>
              <th className="py-2.5 px-3 font-semibold">Students</th>
              <th className="py-2.5 px-3 font-semibold">Plan</th>
              <th className="py-2.5 px-3 font-semibold">Status</th>
              <th className="py-2.5 pl-3 text-right font-semibold"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayInstitutions.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No institutions provisioned yet. Click &quot;Add Institution&quot; to provision a tenant.
                </td>
              </tr>
            ) : (
              displayInstitutions.map((inst) => (
              <tr key={inst.id} className="hover:bg-slate-50/70 transition-colors group">
                {/* Institution Column */}
                <td className="py-3.5 pr-4">
                  <div className="flex items-center gap-3">
                    {getInstitutionIcon(inst)}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 text-xs truncate">
                        {inst.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate font-mono">
                        {getInstitutionCredentialEmail(inst)}
                      </p>
                    </div>
                  </div>
                </td>

                {/* Location Column */}
                <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    <span>{inst.location}</span>
                  </div>
                </td>

                {/* Students Column */}
                <td className="py-3.5 px-3 font-mono font-medium text-slate-700 whitespace-nowrap">
                  {inst.student_count ? inst.student_count.toLocaleString() : '0'}
                  <span className="text-[10px] text-slate-400 ml-1">
                    / {inst.max_student_capacity ? inst.max_student_capacity.toLocaleString() : '1k'}
                  </span>
                </td>

                {/* Plan Column */}
                <td className="py-3.5 px-3 whitespace-nowrap">
                  {getPlanBadge(inst.plan_id)}
                </td>

                {/* Status Column */}
                <td className="py-3.5 px-3 whitespace-nowrap">
                  {getStatusBadge(inst.status)}
                </td>

                {/* Actions Dropdown */}
                <td className="py-3.5 pl-3 text-right relative whitespace-nowrap">
                  <button
                    onClick={() =>
                      setActiveMenuId(activeMenuId === inst.id ? null : inst.id)
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {activeMenuId === inst.id && (
                    <div className="absolute right-0 top-10 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 text-left text-xs">
                      {inst.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleLaunchInstitution(inst.id)}
                          className="w-full px-3.5 py-1.5 text-[#3e83f7] hover:bg-sky-50 flex items-center gap-2 font-medium cursor-pointer text-left"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#3e83f7]" /> Open Portal
                        </button>
                      )}

                      {inst.status === 'pending' && (
                        <button
                          onClick={() => {
                            onToggleStatus(inst, 'active');
                            setActiveMenuId(null);
                          }}
                          className="w-full px-3.5 py-1.5 text-emerald-600 hover:bg-emerald-50 flex items-center gap-2 font-medium"
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Approve & Activate
                        </button>
                      )}

                      <button
                        onClick={() => {
                          onSetCapacity(inst);
                          setActiveMenuId(null);
                        }}
                        className="w-full px-3.5 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium"
                      >
                        <Sliders className="w-3.5 h-3.5 text-slate-400" /> Set Capacity
                      </button>

                      {inst.status === 'active' ? (
                        <button
                          onClick={() => {
                            onToggleStatus(inst, 'inactive');
                            setActiveMenuId(null);
                          }}
                          className="w-full px-3.5 py-1.5 text-rose-600 hover:bg-rose-50 flex items-center gap-2 font-medium"
                        >
                          <Power className="w-3.5 h-3.5 text-rose-500" /> Deactivate
                        </button>
                      ) : (
                        inst.status !== 'pending' && (
                          <button
                            onClick={() => {
                              onToggleStatus(inst, 'active');
                              setActiveMenuId(null);
                            }}
                            className="w-full px-3.5 py-1.5 text-emerald-600 hover:bg-emerald-50 flex items-center gap-2 font-medium"
                          >
                            <Power className="w-3.5 h-3.5 text-emerald-500" /> Activate
                          </button>
                        )
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))
          )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
