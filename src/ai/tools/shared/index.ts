import { query, fallbackOnOptionalError } from '@/lib/db';
import type { AITool, ToolExecutionResult } from '../types';

export const sharedTools: AITool[] = [
  {
    name: 'getSchoolCalendarEvents',
    description: 'Retrieves active academic calendar events, holidays, and school schedules.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT', 'TEACHER', 'PARENT', 'ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        if (!context.tenantId) {
          return { success: true, data: [] };
        }

        const events = await query<{
          title: string;
          subtitle: string | null;
          event_type: string | null;
          time_slot: string | null;
          scheduled_date: Date | null;
        }>(
          `SELECT title, subtitle, event_type, time_slot, scheduled_date
           FROM institutional_schedules
           WHERE institution_id::text = $1
           ORDER BY scheduled_date ASC NULLS LAST, created_at DESC
           LIMIT 6;`,
          [context.tenantId]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: events.map((e) => ({
            title: e.title,
            type: e.event_type || 'academic',
            timeSlot: e.time_slot || '',
            date: e.scheduled_date ? new Date(e.scheduled_date).toISOString().split('T')[0] : 'Scheduled',
            isHoliday: String(e.event_type || '').toLowerCase() === 'holiday',
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getEmergencyContacts',
    description: 'Retrieves school office administration contacts and primary campus support channels.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT', 'TEACHER', 'PARENT', 'ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        if (!context.tenantId) {
          return { success: true, data: [] };
        }

        const rows = await query<{
          name: string;
          contact_email: string | null;
          contact_phone: string | null;
          location: string | null;
        }>(
          `SELECT name, contact_email, contact_phone, location
           FROM institutions
           WHERE id::text = $1
           LIMIT 1;`,
          [context.tenantId]
        ).catch(fallbackOnOptionalError([]));

        const inst = rows[0];
        const contacts = inst
          ? [
              {
                name: inst.name,
                designation: 'Institution Front Desk',
                phone: inst.contact_phone || 'Not configured',
                email: inst.contact_email || 'Not configured',
                category: 'Administration',
              },
            ]
          : [];

        return {
          success: true,
          data: contacts,
          uiCard:
            contacts.length > 0
              ? {
                  type: 'generic',
                  title: 'Campus Administration Directory',
                  metrics: contacts.map((c) => ({
                    label: c.designation,
                    value: c.phone !== 'Not configured' ? c.phone : c.email,
                  })),
                }
              : undefined,
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },
];
