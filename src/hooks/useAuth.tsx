import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import { FIELD_LIMITS, UserProfile } from '../types/roomSense';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
  updateUserSettings: (patch: Partial<Pick<UserProfile, 'displayName' | 'theme' | 'language' | 'aiDetailLevel' | 'autoSavePhotos' | 'notificationsEnabled'>>) => Promise<void>;
  deleteCurrentUserAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('roomsense_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  // Sync .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('roomsense_theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser && firebaseUser.emailVerified) {
        const userPath = `users/${firebaseUser.uid}`;
        try {
          const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            setProfile(data);
            if (data.theme === 'dark' || data.theme === 'light') {
              setThemeState(data.theme);
            }
          } else {
            const safeName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'RoomSense User').slice(0, FIELD_LIMITS.displayNameMax);
            const newProfile: UserProfile = {
              uid: firebaseUser.uid,
              displayName: safeName,
              email: (firebaseUser.email || 'user@roomsense.local').slice(0, 254),
              ...(firebaseUser.photoURL && firebaseUser.photoURL.length <= 512
                ? { photoURL: firebaseUser.photoURL }
                : {}),
              theme,
              language: 'en',
              aiDetailLevel: 'balanced',
              autoSavePhotos: true,
              notificationsEnabled: false,
            };
            await setDoc(doc(db, 'users', firebaseUser.uid), {
              ...newProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setProfile(newProfile);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, userPath);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const setTheme = async (nextTheme: 'light' | 'dark') => {
    setThemeState(nextTheme);
    if (user && user.emailVerified && profile) {
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          theme: nextTheme,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, theme: nextTheme } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  };

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, {
        displayName: name.trim().slice(0, FIELD_LIMITS.displayNameMax),
      });
    }
    await sendEmailVerification(cred.user);
  };

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshAuthUser = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      setUser({ ...auth.currentUser } as User);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const updateUserSettings = async (
    patch: Partial<
      Pick<
        UserProfile,
        'displayName' | 'theme' | 'language' | 'aiDetailLevel' | 'autoSavePhotos' | 'notificationsEnabled'
      >
    >
  ) => {
    if (!user || !user.emailVerified) return;
    const sanitized = { ...patch };
    if (sanitized.displayName !== undefined) {
      sanitized.displayName = sanitized.displayName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'User';
    }
    if (sanitized.theme) {
      setThemeState(sanitized.theme);
    }
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, ...sanitized } : prev));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteCurrentUserAccount = async () => {
    if (!auth.currentUser) return;
    await deleteUser(auth.currentUser);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        theme,
        setTheme,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        requestPasswordReset,
        resendVerificationEmail,
        refreshAuthUser,
        logout,
        updateUserSettings,
        deleteCurrentUserAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
