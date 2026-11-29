import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
} from "react";
import { User as FirebaseUser } from "firebase/auth";
import {
  signUp as authSignUp,
  signIn as authSignIn,
  logOut as authLogOut,
  resetPassword as authResetPassword,
  getUserProfile,
  subscribeToAuthState,
} from "../services/auth";
import { User } from "../types";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface AuthContextValue {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  error: string | null;
  /** True until email OTP succeeds after signup/login */
  otpPending: boolean;
  setOtpPending: (v: boolean) => void;
  markOtpVerified: () => void;
  signUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  logOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const OTP_PENDING_KEY = "auth_otp_pending";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [otpPending, setOtpPending] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToAuthState(async (fbUser) => {
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setUser(null);
        setOtpPending(false);
        setLoading(false);
        return;
      }

      const fallbackUser: User = {
        uid: fbUser.uid,
        email: fbUser.email ?? "",
        displayName: fbUser.displayName ?? fbUser.email ?? "User",
        createdAt: null as any,
        updatedAt: null as any,
      };

      setUser(fallbackUser);

      try {
        const profile = await getUserProfile(fbUser.uid);
        if (profile) setUser(profile);
      } catch (e) {
        console.warn("Profile enrich failed", e);
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const markOtpVerified = useCallback(() => {
    setOtpPending(false);
    AsyncStorage.removeItem(OTP_PENDING_KEY).catch(() => {});
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToAuthState(async (fbUser) => {
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setUser(null);
        setOtpPending(false);
        await AsyncStorage.removeItem(OTP_PENDING_KEY);
        setLoading(false);
        return;
      }

      // Restore OTP gate after signup/login (and on reload mid-OTP)
      const pending = await AsyncStorage.getItem(OTP_PENDING_KEY);
      if (pending === "1") {
        setOtpPending(true);
      }

      const fallbackUser = {
        uid: fbUser.uid,
        email: fbUser.email ?? "",
        displayName: fbUser.displayName ?? fbUser.email ?? "User",
        createdAt: null as any,
        updatedAt: null as any,
      };
      setUser(fallbackUser);

      try {
        const profile = await getUserProfile(fbUser.uid);
        if (profile) setUser(profile);
      } catch (e) {
        console.warn("Profile enrich failed", e);
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signUp = async (
    email: string,
    password: string,
    displayName: string,
  ) => {
    setError(null);
    // Persist FIRST so onAuthStateChanged always sees pending
    console.log("signUp: set otp pending");
    await AsyncStorage.setItem(OTP_PENDING_KEY, "1");
    setOtpPending(true);
    try {
      const newUser = await authSignUp(email, password, displayName);
      setUser(newUser);
    } catch (e: any) {
      await AsyncStorage.removeItem(OTP_PENDING_KEY);
      setOtpPending(false);
      setError(e.message || "Sign up failed");
      throw e;
    }
  };

  const signIn = async (email: string, password: string) => {
    setError(null);
    console.log("signUp: set otp pending");
    await AsyncStorage.setItem(OTP_PENDING_KEY, "1");
    setOtpPending(true);
    try {
      await authSignIn(email, password);
    } catch (e: any) {
      await AsyncStorage.removeItem(OTP_PENDING_KEY);
      setOtpPending(false);
      setError(e.message || "Sign in failed");
      throw e;
    }
  };

  const logOut = async () => {
    setError(null);
    try {
      await authLogOut();
      setUser(null);
      setOtpPending(false);
      await AsyncStorage.removeItem(OTP_PENDING_KEY);
    } catch (e: any) {
      setError(e.message || "Log out failed");
      throw e;
    }
  };

  const resetPassword = async (email: string) => {
    setError(null);
    try {
      await authResetPassword(email);
    } catch (e: any) {
      setError(e.message || "Password reset failed");
      throw e;
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        loading,
        error,
        otpPending,
        setOtpPending,
        markOtpVerified,
        signUp,
        signIn,
        logOut,
        resetPassword,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
