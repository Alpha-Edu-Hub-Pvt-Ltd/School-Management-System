'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Institution } from '@/types';

interface InstitutionStats {
  studentCount: number;
  staffCount: number;
  classesCount: number;
  todayAttendance: string;
  feeCollected: string;
}

interface InstitutionContextValue {
  institution: Institution | null;
  stats: InstitutionStats;
  loading: boolean;
  refresh: () => Promise<void>;
}

const defaultStats: InstitutionStats = {
  studentCount: 0,
  staffCount: 0,
  classesCount: 0,
  todayAttendance: '100%',
  feeCollected: '₹0',
};

const InstitutionContext = createContext<InstitutionContextValue>({
  institution: null,
  stats: defaultStats,
  loading: true,
  refresh: async () => {},
});

let cachedClientInstitution: Institution | null = null;
let cachedClientStats: InstitutionStats | null = null;

export function clearInstitutionClientCache(): void {
  cachedClientInstitution = null;
  cachedClientStats = null;
}

export const InstitutionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [institution, setInstitution] = useState<Institution | null>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedClientInstitution?.id !== urlInstId) {
        return null;
      }
    }
    return cachedClientInstitution;
  });
  const [stats, setStats] = useState<InstitutionStats>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedClientInstitution?.id !== urlInstId) {
        return defaultStats;
      }
    }
    return cachedClientStats || defaultStats;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedClientInstitution?.id !== urlInstId) {
        return true;
      }
    }
    return !cachedClientInstitution;
  });

  const fetchInstitutionData = async () => {
    try {
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const urlInstId = urlParams?.get('institutionId') || urlParams?.get('institution_id');
      if (urlInstId && typeof document !== 'undefined') {
        document.cookie = `alpha_active_institution_id=${urlInstId}; path=/; max-age=2592000; SameSite=Lax`;
      }
      const endpoint = urlInstId ? `/api/institution/data?institutionId=${encodeURIComponent(urlInstId)}` : '/api/institution/data';
      const res = await fetch(endpoint);
      const data = await res.json();
      if (data.success && data.institution) {
        cachedClientInstitution = data.institution;
        setInstitution(data.institution);
        if (data.stats) {
          cachedClientStats = data.stats;
          setStats(data.stats);
        }
      } else {
        cachedClientInstitution = null;
        setInstitution(null);
        cachedClientStats = defaultStats;
        setStats(defaultStats);
      }
    } catch (err) {
      console.error('Failed to load institution context:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInstitutionData();

    const handleDataChanged = () => {
      fetchInstitutionData();
    };

    window.addEventListener('platform-data-changed', handleDataChanged);
    return () => {
      window.removeEventListener('platform-data-changed', handleDataChanged);
    };
  }, []);

  return (
    <InstitutionContext.Provider
      value={{
        institution,
        stats,
        loading,
        refresh: fetchInstitutionData,
      }}
    >
      {children}
    </InstitutionContext.Provider>
  );
};

export const useInstitution = () => useContext(InstitutionContext);
