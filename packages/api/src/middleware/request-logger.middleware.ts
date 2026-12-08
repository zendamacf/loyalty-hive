import type { MiddlewareHandler } from "hono";

import { getClientIp } from "../common/client-ip.js";

type PrintFunc = (str: string) => void;

function formatElapsed(start: number): string {
  const delta = Date.now() - start;
  return delta < 1000 ? `${delta}ms` : `${Math.round(delta / 1000)}s`;
}

export function requestLogger(fn: PrintFunc = console.log): MiddlewareHandler {
  return async (c, next) => {
    // The path only: the query string can hold a token from an email link.
    const { method, path } = c.req;
    const clientIp = getClientIp(c);

    fn(`<-- ${method} ${path} ${clientIp}`);
    const start = Date.now();
    await next();
    fn(
      `--> ${method} ${path} ${clientIp} ${c.res.status} ${formatElapsed(start)}`,
    );
  };
}
