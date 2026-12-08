import { useCallback, useEffect, useState } from "react";

/** `base` in vite.config.ts, without the trailing slash. */
const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");

export const ROUTES = [
  "dashboard",
  "users",
  "brand-requests",
  "shares",
] as const;
export type Route = (typeof ROUTES)[number];

const DEFAULT_ROUTE: Route = "dashboard";

export function pathForRoute(route: Route): string {
  return `${BASE_PATH}/${route}`;
}

/** Unknown paths show the default page. */
export function routeFromPath(path: string): Route {
  const segment = path.slice(BASE_PATH.length).split("/")[1] ?? "";
  return (ROUTES as readonly string[]).includes(segment)
    ? (segment as Route)
    : DEFAULT_ROUTE;
}

/** The current page from the URL. `navigate` adds a history entry. */
export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() =>
    routeFromPath(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () => setRoute(routeFromPath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((next: Route) => {
    window.history.pushState(null, "", pathForRoute(next));
    setRoute(next);
  }, []);

  return [route, navigate];
}
