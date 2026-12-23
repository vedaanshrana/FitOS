import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createDemoSessionObject,
  demoStore,
  endDemoSession,
  isDemoSessionActive,
  startDemoSession,
} from '../services/demoStore';
import type { GymProfile } from '../types/fitness.types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: GymProfile | null;
  profiles: GymProfile[];
  loading: boolean;
  isDemo: boolean;
  signInDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<GymProfile | null>(null);
  const [profiles, setProfiles] = useState<GymProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDemo, setIsDemo] = useState<boolean>(() => isDemoSessionActive());

  const hydrateProfiles = useCallback(async (activeSession: Session | null) => {
    if (!activeSession || !isDemoSessionActive()) {
      setProfile(null);
      setProfiles([]);
      return;
    }

    const me = demoStore.getMe();
    setProfile(me.profile);
    setProfiles(me.profiles);
  }, []);

  const refreshProfiles = useCallback(async () => {
    await hydrateProfiles(session);
  }, [hydrateProfiles, session]);

  useEffect(() => {
    if (isDemoSessionActive()) {
      const demo = createDemoSessionObject();
      setIsDemo(true);
      setSession(demo.session);
      const me = demoStore.getMe();
      setProfile(me.profile);
      setProfiles(me.profiles);
    }
    setLoading(false);
  }, []);

  const signInDemo = useCallback(async () => {
    const demo = startDemoSession();
    setIsDemo(true);
    setSession(demo.session);
    const me = demoStore.getMe();
    setProfile(me.profile);
    setProfiles(me.profiles);
  }, []);

  const signOut = useCallback(async () => {
    endDemoSession();
    setIsDemo(false);
    setSession(null);
    setProfile(null);
    setProfiles([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        profiles,
        loading,
        isDemo,
        signInDemo,
        signOut,
        refreshProfiles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
