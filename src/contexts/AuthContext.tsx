import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { AdminAccountSuspension, fetchMyAccountSuspension } from '../services/adminModerationService';

export type AuthModalMode = 'signin' | 'signup' | 'reset' | 'verify';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<User>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return 'This domain is not in Firebase Authorized Domains. Add your Render domain under Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication -> Sign-in method -> Email/Password).';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/user-disabled':
      return 'このアカウントは管理者により停止・無効化されています。';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed.';
  }
}

function formatSuspensionMessage(suspension: AdminAccountSuspension): string {
  const reasonSuffix = suspension.reason ? `（理由: ${suspension.reason}）` : '';
  return suspension.status === 'deleted'
    ? `このアカウントは管理者により削除されています${reasonSuffix}。`
    : `このアカウントは管理者により停止されています${reasonSuffix}。`;
}

async function syncUserProfile(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email.split('@')[0] || 'YuzuCode User').trim().slice(0, 64);
  const email = user.email.trim().slice(0, 254);
  const rawPhotoUrl = user.photoURL ? user.photoURL.trim().slice(0, 500) : '';
  const photoURL = /^https:\/\/.+$/i.test(rawPhotoUrl) ? rawPhotoUrl : '';

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(userRef, payload);
      return;
    }

    const existing = snap.data() as Record<string, unknown>;
    const needsUpdate =
      existing.displayName !== displayName ||
      existing.email !== email ||
      (photoURL ? existing.photoURL !== photoURL : Boolean(existing.photoURL));

    if (needsUpdate) {
      const updates: Record<string, unknown> = {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) {
        updates.photoURL = photoURL;
      }
      await updateDoc(userRef, updates);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userRevision, setUserRevision] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!nextUser) {
        if (active) {
          setUser(null);
          setAuthReady(true);
        }
        return;
      }
      void (async () => {
        const suspension = await fetchMyAccountSuspension(nextUser.uid).catch(() => null);
        if (!active) return;
        if (suspension) {
          const msg = formatSuspensionMessage(suspension);
          setAuthError(msg);
          setAuthModalMode('signin');
          setAuthModalOpen(true);
          setUser(null);
          setAuthReady(true);
          await firebaseSignOut(auth).catch(() => undefined);
          return;
        }

        setUser(nextUser);
        setAuthReady(true);
        if (nextUser.emailVerified) {
          void syncUserProfile(nextUser).catch((err) => {
            console.warn('User profile sync skipped/failed:', err);
          });
        }
      })();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const openAuthModal = useCallback((mode: AuthModalMode = 'signin') => {
    setAuthError(null);
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(false);
  }, []);

  const assertNotSuspended = useCallback(async (targetUser: User): Promise<void> => {
    const suspension = await fetchMyAccountSuspension(targetUser.uid).catch(() => null);
    if (!suspension) return;
    const msg = formatSuspensionMessage(suspension);
    setUser(null);
    setAuthError(msg);
    setAuthModalMode('signin');
    setAuthModalOpen(true);
    await firebaseSignOut(auth).catch(() => undefined);
    throw new Error(msg);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await assertNotSuspended(result.user);
      setAuthModalOpen(false);
      return result.user;
    } catch (error: unknown) {
      const code =
        error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      const msg = formatFirebaseAuthError(error);
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsSigningIn(false);
    }
  }, [assertNotSuspended]);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<User> => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      await assertNotSuspended(result.user);
      if (result.user.emailVerified) {
        setAuthModalOpen(false);
      } else {
        setAuthModalMode('verify');
      }
      return result.user;
    } catch (error: unknown) {
      const msg = formatFirebaseAuthError(error);
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsSigningIn(false);
    }
  }, [assertNotSuspended]);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string): Promise<User> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = displayName.trim().slice(0, 48);
        if (cleanName) {
          await updateProfile(result.user, { displayName: cleanName });
        }
        await sendEmailVerification(result.user);
        setUser(auth.currentUser);
        setAuthModalMode('verify');
        return result.user;
      } catch (error: unknown) {
        const msg = formatFirebaseAuthError(error);
        setAuthError(msg);
        throw new Error(msg);
      } finally {
        setIsSigningIn(false);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('Not signed in.');
    setAuthError(null);
    try {
      await sendEmailVerification(current);
    } catch (error: unknown) {
      const msg = formatFirebaseAuthError(error);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const refreshAuthUser = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthError(null);
    await current.reload();
    await current.getIdToken(true);
    const refreshed = auth.currentUser;
    if (refreshed) {
      await assertNotSuspended(refreshed);
    }
    setUser(refreshed);
    setUserRevision((v) => v + 1);
    if (refreshed?.emailVerified) {
      await syncUserProfile(refreshed).catch(() => undefined);
      setAuthModalOpen(false);
      return true;
    }
    return false;
  }, [assertNotSuspended]);

  const resetPassword = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error: unknown) {
      const msg = formatFirebaseAuthError(error);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isSigningIn,
      authError,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerificationEmail,
      refreshAuthUser,
      resetPassword,
      signOut,
    }),
    [
      user,
      userRevision,
      authReady,
      isSigningIn,
      authError,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerificationEmail,
      refreshAuthUser,
      resetPassword,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
