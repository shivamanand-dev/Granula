"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from "@/lib/api/auth";
import { setCsrfToken } from "@/lib/api/csrf";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const router = useRouter();
  const [state, setState] = useState({
    user: null,
    context: null,
    status: "loading",
    error: null,
  });
  const epoch = useRef(0);
  const refreshPromise = useRef(null);
  const channel = useRef(null);

  const refreshUser = useCallback(async () => {
    if (refreshPromise.current) return refreshPromise.current;
    const version = epoch.current;
    const promise = getCurrentUser()
      .then((session) => {
        if (version === epoch.current)
          setState({ ...session, status: "authenticated", error: null });
        return session.user;
      })
      .catch((error) => {
        if (version === epoch.current) {
          if (error.status === 401) {
            setCsrfToken(null);
            setState({
              user: null,
              context: null,
              status: "guest",
              error: null,
            });
          } else {
            setState((previous) => ({ ...previous, status: "error", error }));
          }
        }
        if (error.status !== 401) throw error;
        return null;
      })
      .finally(() => {
        if (refreshPromise.current === promise) refreshPromise.current = null;
      });
    refreshPromise.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    refreshUser().catch(() => {});
    if (typeof BroadcastChannel === "undefined") return;
    const current = new BroadcastChannel("granula-auth");
    channel.current = current;
    current.onmessage = () => {
      epoch.current += 1;
      refreshPromise.current = null;
      setCsrfToken(null);
      setState({ user: null, context: null, status: "loading", error: null });
      router.refresh();
      refreshUser().catch(() => {});
    };
    return () => {
      current.close();
      channel.current = null;
    };
  }, [refreshUser, router]);

  const authenticate = useCallback(
    async (operation, data) => {
      const version = ++epoch.current;
      refreshPromise.current = null;
      try {
        const session = await operation(data);
        if (version !== epoch.current) {
          setCsrfToken(null);
          throw new Error("The session changed. Please try again.");
        }
        setState({ ...session, status: "authenticated", error: null });
        channel.current?.postMessage("changed");
        return session.user;
      } catch (error) {
        if (error.code === "CSRF_FAILED") setCsrfToken(null);
        // A failed or lost response may still have committed the session; never replay it.
        if (
          error.code === "NETWORK_ERROR" ||
          error.code === "INVALID_RESPONSE" ||
          error.code === "ALREADY_AUTHENTICATED"
        ) {
          await refreshUser().catch(() => {});
        }
        throw error;
      }
    },
    [refreshUser],
  );

  const login = useCallback(
    (data) => authenticate(loginUser, data),
    [authenticate],
  );
  const register = useCallback(
    (data) => authenticate(registerUser, data),
    [authenticate],
  );
  const logout = useCallback(async () => {
    const version = ++epoch.current;
    refreshPromise.current = null;
    try {
      await logoutUser(state.context);
    } catch (error) {
      if (error.code === "CSRF_FAILED") setCsrfToken(null);
      if (error.status !== 401) {
        if (
          error.code === "AUTH_CONTEXT_CHANGED" ||
          error.code === "AUTH_CONTEXT_REQUIRED"
        )
          refreshUser().catch(() => {});
        throw error;
      }
      setCsrfToken(null);
    }
    if (version !== epoch.current)
      throw new Error("The session changed. Please try again.");
    setState({ user: null, context: null, status: "guest", error: null });
    channel.current?.postMessage("changed");
  }, [refreshUser, state.context]);

  const value = useMemo(
    () => ({
      user: state.user,
      authContext: state.context,
      isAuthenticated: state.status === "authenticated",
      isLoading: state.status === "loading",
      error: state.error,
      status: state.status,
      login,
      register,
      logout,
      refreshUser,
    }),
    [state, login, register, logout, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
