'use client';

import React from 'react';
import { Award, Bell, BookOpen, CalendarCheck, FileCheck, Users } from 'lucide-react';

const capabilities = [
  { title: 'Student and staff records', description: 'Maintain institutional records with role-based access.', icon: Users },
  { title: 'Attendance workflows', description: 'Record and review attendance using saved institutional data.', icon: CalendarCheck },
  { title: 'Academic management', description: 'Organize classes, subjects, examinations and results.', icon: BookOpen },
  { title: 'Institutional communication', description: 'Manage notices and communication for the school community.', icon: Bell },
  { title: 'Operational reporting', description: 'Build reports from records available in your database.', icon: FileCheck },
];

export default function TestimonialsSection() {
  return (
    <section id="testimonials" className="relative overflow-hidden bg-gradient-to-b from-[#f8fbff] via-white to-[#f8fbff] py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-[#0B72E7]">
            <Award className="h-3.5 w-3.5" />
            PLATFORM CAPABILITIES
          </div>
          <h2 className="text-3xl font-black tracking-tight text-[#0A1344] sm:text-4xl">Tools for institutional operations</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">Explore the core workflows available in Alpha Edu Hub. No customer counts, testimonials or performance claims are displayed without verified source records.</p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(({ title, description, icon: Icon }) => (
            <article key={title} className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
