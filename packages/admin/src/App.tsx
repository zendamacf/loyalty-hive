import { type ComponentType, useCallback, useEffect, useState } from "react";
import { AppTitle } from "./AppTitle";
import {
  type Admin,
  getMe,
  isUnauthorized,
  logout,
  setUnauthorizedHandler,
} from "./api";
import { BrandRequestsPage } from "./BrandRequestsPage";
import { DashboardPage } from "./DashboardPage";
import { LoginPage } from "./LoginPage";
import { pathForRoute, ROUTES, type Route, useRoute } from "./router";
import { SharesPage } from "./SharesPage";
import { UsersPage } from "./UsersPage";

/** The navigation follows the order of ROUTES. */
const PAGES: Record<Route, { label: string; Page: ComponentType }> = {
  dashboard: { label: "Dashboard", Page: DashboardPage },
  users: { label: "Users", Page: UsersPage },
  "brand-requests": { label: "Brand requests", Page: BrandRequestsPage },
  shares: { label: "Shares", Page: SharesPage },
};

type Session =
  | { state: "loading" }
  | { state: "anonymous" }
  /** The session could not be checked, for example when the API is down. */
  | { state: "unknown" }
  | { state: "admin"; admin: Admin };

export function App() {
  const [session, setSession] = useState<Session>({ state: "loading" });
  const [logoutError, setLogoutError] = useState(false);
  const [route, navigate] = useRoute();

  const checkSession = useCallback(() => {
    setSession({ state: "loading" });
    getMe()
      .then((admin) => setSession({ state: "admin", admin }))
      .catch((error: unknown) =>
        setSession({ state: isUnauthorized(error) ? "anonymous" : "unknown" }),
      );
  }, []);

  useEffect(checkSession, [checkSession]);

  // Any 401 means the session has ended.
  useEffect(
    () => setUnauthorizedHandler(() => setSession({ state: "anonymous" })),
    [],
  );

  async function handleLogout() {
    setLogoutError(false);
    try {
      await logout();
      setSession({ state: "anonymous" });
    } catch {
      // The cookie may still be valid, so do not show the login page.
      setLogoutError(true);
    }
  }

  if (session.state === "loading") {
    return <p className="loading">Loading…</p>;
  }

  if (session.state === "unknown") {
    return (
      <main className="login">
        <div className="login-form">
          <AppTitle />
          <p className="error" role="alert">
            Could not reach the server.
          </p>
          <button type="button" onClick={checkSession}>
            Try again
          </button>
        </div>
      </main>
    );
  }

  if (session.state === "anonymous") {
    return (
      <LoginPage onLogin={(admin) => setSession({ state: "admin", admin })} />
    );
  }

  const { Page } = PAGES[route];

  return (
    <>
      <header className="app-header">
        <AppTitle />
        <nav className="main-nav" aria-label="Main">
          {ROUTES.map((item) => (
            <a
              key={item}
              href={pathForRoute(item)}
              aria-current={route === item ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault();
                navigate(item);
              }}
            >
              {PAGES[item].label}
            </a>
          ))}
        </nav>
        <span className="who">{session.admin.email}</span>
        <button type="button" onClick={handleLogout}>
          Log out
        </button>
      </header>
      {logoutError && (
        <p className="error banner" role="alert">
          Could not log out. Try again.
        </p>
      )}
      <main>
        <Page />
      </main>
    </>
  );
}
