import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { authApi } from "../api/auth.js";
import { clearAuthSession, readAuthSession, writeAuthSession } from "../api/storage.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readAuthSession());
  const [loading, setLoading] = useState(Boolean(readAuthSession()?.access_token));
  const [sessionWarning, setSessionWarning] = useState("");

  useEffect(() => {
    const handleExpired = () => {
      clearAuthSession();
      setSession(null);
      setLoading(false);
      setSessionWarning("");
    };
    window.addEventListener("facetype:auth-expired", handleExpired);
    return () => window.removeEventListener("facetype:auth-expired", handleExpired);
  }, []);

  useEffect(() => {
    let active = true;
    const stored = readAuthSession();
    if (!stored?.access_token) return undefined;

    authApi
      .me()
      .then((user) => {
        if (!active) return;
        const next = { ...readAuthSession(), user };
        writeAuthSession(next);
        setSession(next);
        setSessionWarning("");
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401 || requestError.status === 403) {
          clearAuthSession();
          setSession(null);
        } else {
          setSessionWarning("FaceType could not verify your session because the API is unavailable. Your saved session is retained.");
        }
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user || null,
      loading,
      sessionWarning,
      clearSessionWarning: () => setSessionWarning(""),
      acceptAuth: (authResponse) => {
        const next = {
          access_token: authResponse.access_token,
          refresh_token: authResponse.refresh_token,
          token_type: authResponse.token_type,
          expires_in: authResponse.expires_in,
          user: authResponse.user,
        };
        writeAuthSession(next);
        setSession(next);
        setSessionWarning("");
      },
      logout: async () => {
        const refreshToken = readAuthSession()?.refresh_token;
        try {
          if (refreshToken) await authApi.logout(refreshToken);
        } finally {
          clearAuthSession();
          setSession(null);
        }
      },
      updateUser: (user) => {
        const current = readAuthSession();
        if (current) {
          const next = { ...current, user };
          writeAuthSession(next);
          setSession(next);
        }
      },
    }),
    [session, loading, sessionWarning],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
