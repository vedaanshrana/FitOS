import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { demoStore } from '../services/demoStore';
import type { GymProfile } from '../types/fitness.types';

/**
 * Session-scoped demo profile hook.
 */
export function useGymProfiles() {
  const { user, session, refreshProfiles } = useAuth();
  const [profiles, setProfiles] = useState<GymProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchProfiles = useCallback(async () => {
    if (!session) {
      setProfiles([]);
      return;
    }
    setLoading(true);
    try {
      setProfiles(demoStore.getMe().profiles);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void fetchProfiles();
  }, [fetchProfiles]);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!user?.id) throw new Error('Demo session required');
      demoStore.updateProfile({ display_name: displayName.trim() });
      await Promise.all([fetchProfiles(), refreshProfiles()]);
    },
    [fetchProfiles, refreshProfiles, user?.id],
  );

  return {
    profiles,
    loading,
    fetchProfiles,
    updateDisplayName,
  };
}
