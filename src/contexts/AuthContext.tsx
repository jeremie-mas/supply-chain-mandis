import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User as SupabaseUser, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { UserRole } from '@/types/auth';

interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  paysId?: string;
  avatarUrl?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signup: (email: string, password: string, firstName: string, lastName: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  selectedPaysId: string;
  setSelectedPaysId: (id: string) => void;
  canAccessAllCountries: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  const { data: profileData } = await supabase.rpc('get_user_profile', { _user_id: userId });
  const { data: roleData } = await supabase.rpc('get_user_role', { _user_id: userId });
  const { data: avatarData } = await supabase.from('profiles').select('avatar_url').eq('user_id', userId).single();

  if (!profileData || profileData.length === 0) return null;
  const p = profileData[0];
  
  return {
    id: userId,
    email: p.email || '',
    firstName: p.first_name || '',
    lastName: p.last_name || '',
    role: (roleData as UserRole) || 'client_direct',
    isActive: p.is_active ?? true,
    createdAt: new Date(),
    paysId: p.pays_id || undefined,
    avatarUrl: avatarData?.avatar_url || undefined,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPaysId, setSelectedPaysId] = useState<string>('all');

  const canAccessAllCountries = !!user && ['manager_general', 'directeur_operations', 'administrateur'].includes(user.role);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        // Use setTimeout to avoid potential deadlock with Supabase client
        setTimeout(async () => {
          const profile = await fetchUserProfile(session.user.id);
          if (profile) {
            setUser(profile);
            if (profile.paysId && !['manager_general', 'directeur_operations', 'administrateur'].includes(profile.role)) {
              setSelectedPaysId(profile.paysId);
            }
          }
          setIsLoading(false);
        }, 0);
      } else {
        setUser(null);
        setSelectedPaysId('all');
        setIsLoading(false);
      }
    });

    // THEN check existing session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        const profile = await fetchUserProfile(session.user.id);
        if (profile) {
          setUser(profile);
          if (profile.paysId && !['manager_general', 'directeur_operations', 'administrateur'].includes(profile.role)) {
            setSelectedPaysId(profile.paysId);
          }
        }
      }
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { success: false, error: error.message };
    return { success: true };
  };

  const signup = async (email: string, password: string, firstName: string, lastName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) return { success: false, error: error.message };

    // Update profile with name
    if (data.user) {
      await supabase.from('profiles').update({
        first_name: firstName,
        last_name: lastName,
      }).eq('user_id', data.user.id);
    }

    return { success: true };
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSelectedPaysId('all');
  };

  const refreshProfile = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const profile = await fetchUserProfile(session.user.id);
      if (profile) setUser(profile);
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      signup,
      logout,
      selectedPaysId,
      setSelectedPaysId,
      canAccessAllCountries,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
