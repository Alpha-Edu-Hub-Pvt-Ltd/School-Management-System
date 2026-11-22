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

export const InstitutionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [stats, setStats] = useState<InstitutionStats>(defaultStats);
  const [loading, setLoading] = useState(true);

  const fetchInstitutionData = async () => {
    try {
      const res = await fetch('/api/institution/data');
      const data = await res.json();
      if (data.success && data.institution) {
        setInstitution(data.institution);
        if (data.stats) {
          setStats(data.stats);
        }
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
