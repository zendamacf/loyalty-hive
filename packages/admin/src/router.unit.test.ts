import { describe, expect, it } from "bun:test";
import { act, renderHook } from "@testing-library/react";

import { pathForRoute, routeFromPath, useRoute } from "./router";

describe("[Unit] router", () => {
  it("maps paths to routes", () => {
    expect(routeFromPath("/admin/users")).toBe("users");
    expect(routeFromPath("/admin/users/123")).toBe("users");
    expect(routeFromPath("/admin/brand-requests")).toBe("brand-requests");
    expect(routeFromPath("/admin/shares")).toBe("shares");
    expect(routeFromPath("/admin/dashboard")).toBe("dashboard");
    expect(routeFromPath("/admin/")).toBe("dashboard");
    expect(routeFromPath("/admin")).toBe("dashboard");
    expect(routeFromPath("/admin/unknown")).toBe("dashboard");
  });

  it("builds paths under /admin", () => {
    expect(pathForRoute("users")).toBe("/admin/users");
  });

  it("starts from the current URL and navigates with history", () => {
    window.history.replaceState(null, "", "/admin/users");
    const { result } = renderHook(() => useRoute());
    expect(result.current[0]).toBe("users");

    act(() => result.current[1]("brand-requests"));
    expect(result.current[0]).toBe("brand-requests");
    expect(window.location.pathname).toBe("/admin/brand-requests");
  });

  it("follows the browser back button", () => {
    const { result } = renderHook(() => useRoute());
    act(() => {
      window.history.pushState(null, "", "/admin/users");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current[0]).toBe("users");
  });
});
