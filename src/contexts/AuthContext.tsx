import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import { clampString, mapAuthErrorMessage } from '../lib/authValidation.ts';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  canSyncCloud: boolean;
  authBusy: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthMessages: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (
    displayName: string,
    email: string,
    password: string
  ) => Promise<boolean>;
  resendVerificationEmail: () => Promise<void>;
  refreshAccountStatus: () => Promise<void>;
  signOutAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function syncPrivateUserProfile(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) {
    return;
  }

  const profilePath = `users/${user.uid}/private/profile`;
  const profileRef = doc(db, 'users', user.uid, 'private', 'profile');
  const displayName = clampString(user.displayName || '', 80);
  const email = clampString(user.email, 254);

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (displayName) {
        payload.displayName = displayName;
      }
      await setDoc(profileRef, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        email,
        updatedAt: serverTimestamp(),
      };
      if (displayName) {
        updatePayload.displayName = displayName;
      }
      await updateDoc(profileRef, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        void syncPrivateUserProfile(nextUser).catch((err) => {
          console.error('Failed to sync profile:', err);
        });
      }
    });
    return unsubscribe;
  }, []);

  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      if (cred.user.emailVerified) {
        void syncPrivateUserProfile(cred.user).catch(() => {});
      }
      return true;
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (cred.user.emailVerified) {
        void syncPrivateUserProfile(cred.user).catch(() => {});
      } else {
        setAuthNotice(
          'Signed in! Verify your email address from your inbox to turn on cross-device cloud sync.'
        );
      }
      return true;
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      setAuthError(null);
      setAuthNotice(null);
      setAuthBusy(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (displayName) {
          await updateProfile(cred.user, { displayName });
        }
        await sendEmailVerification(cred.user).catch(() => {});
        setAuthNotice(
          'Account created! Check your inbox to verify your email and enable cloud queue sync.'
        );
        return true;
      } catch (err) {
        setAuthError(mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('Verification email sent. Open the link in your inbox, then click Refresh Status.');
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshAccountStatus = useCallback(async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    try {
      await reload(auth.currentUser);
      setUser(auth.currentUser ? ({ ...auth.currentUser } as User) : null);
      if (auth.currentUser.emailVerified) {
        setAuthNotice('Email verified. Your download queue is now syncing across devices.');
        void syncPrivateUserProfile(auth.currentUser).catch(() => {});
      } else {
        setAuthNotice('Email is still unverified. Click the link in your inbox and check again.');
      }
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutAccount = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    }
  }, []);

  const canSyncCloud = Boolean(user && user.emailVerified);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        canSyncCloud,
        authBusy,
        authError,
        authNotice,
        clearAuthMessages,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        refreshAccountStatus,
        signOutAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
