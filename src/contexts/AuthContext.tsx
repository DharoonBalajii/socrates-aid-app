import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { functionError } from '@/lib/functionError';
import { useNavigate } from 'react-router-dom';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: any | null;
  loading: boolean;
  signUp: (email: string, password: string, role: 'student' | 'teacher', fullName: string, classNumber: string, subjects: string[]) => Promise<{ error: any; needsCode?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: any; needsCode?: boolean }>;
  /** Finishes sign-up with the code from the email, and signs in. */
  confirmEmail: (email: string, password: string, code: string) => Promise<{ error?: string }>;
  sendCode: (email: string, password: string) => Promise<{ error?: string; sent: boolean; wait: number }>;
  /** Emails a code for choosing a new password, if there is an account. */
  sendResetCode: (email: string) => Promise<{ error?: string; wait: number }>;
  resetPassword: (email: string, code: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          // Fetch profile data
          setTimeout(async () => {
            const { data: profileData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single();
            
            setProfile(profileData);
          }, 0);
        } else {
          setProfile(null);
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single()
          .then(({ data }) => {
            setProfile(data);
            setLoading(false);
          });
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, role: 'student' | 'teacher', fullName: string, classNumber: string, subjects: string[]) => {
    // Only the server can make a teacher account.
    if (role === 'teacher') {
      const { data, error } = await supabase.functions.invoke('teacher-signup', {
        body: { email, password, fullName, classNumber, subjects }
      });
      if (error) return { error: { message: await functionError(error) } };
      // There is no session yet when the email has to be confirmed first.
      return data.session ? await supabase.auth.setSession(data.session) : { error: null, needsCode: true };
    }

    // The database saves the profile and the subjects from this data.
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          class_number: classNumber,
          subjects
        }
      }
    });

    return { error, needsCode: !error && !data.session };
  };

  // For the server's answers that sign someone in.
  const signInWith = async (action: string, body: Record<string, string>) => {
    const { data, error } = await supabase.functions.invoke(action, { body });
    if (error) return { error: await functionError(error) };
    const signedIn = await supabase.auth.setSession(data.session);
    return { error: signedIn.error?.message };
  };

  const confirmEmail = (email: string, password: string, code: string) => signInWith('confirm-email', { email, password, code });
  const resetPassword = (email: string, code: string, password: string) => signInWith('reset-password', { email, code, password });

  const sendResetCode = async (email: string) => {
    const { data, error } = await supabase.functions.invoke('forgot-password', { body: { email } });
    return error ? { error: await functionError(error), wait: 0 } : data;
  };

  const sendCode = async (email: string, password: string) => {
    const { data, error } = await supabase.functions.invoke('send-code', { body: { email, password } });
    return error ? { error: await functionError(error), sent: false, wait: 0 } : data;
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    return error?.code === 'email_not_confirmed' ? { error: null, needsCode: true } : { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate('/auth');
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signUp, signIn, confirmEmail, sendCode, sendResetCode, resetPassword, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
