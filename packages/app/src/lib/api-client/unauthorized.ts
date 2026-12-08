import type { Client } from "./gen/client";
import type { ResolvedRequestOptions } from "./gen/client/types.gen";
import { client } from "./gen/client.gen";
import type { Auth } from "./gen/core/auth.gen";

type UnauthorizedHandler = () => void | Promise<void>;

let onUnauthorized: UnauthorizedHandler | undefined;
let handlingUnauthorized = false;

const installedClients = new WeakSet<Client>();

export function requestUsesBearerAuth(
  options: Pick<ResolvedRequestOptions, "security">,
): boolean {
  return (
    options.security?.some(
      (auth: Auth) => auth.type === "http" && auth.scheme === "bearer",
    ) ?? false
  );
}

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | undefined,
): void {
  onUnauthorized = handler;
  if (handler === undefined) {
    handlingUnauthorized = false;
  }
}

/** Runs the handler once, even when several requests get a 401 at the same time. */
export async function handleUnauthorized(): Promise<void> {
  if (handlingUnauthorized || !onUnauthorized) {
    return;
  }

  handlingUnauthorized = true;
  try {
    await onUnauthorized();
  } finally {
    handlingUnauthorized = false;
  }
}

export function installUnauthorizedInterceptor(
  targetClient: Client = client,
): void {
  if (installedClients.has(targetClient)) {
    return;
  }

  installedClients.add(targetClient);

  targetClient.interceptors.response.use((response, request, options) => {
    // Only a token the API rejected means the session expired. Requests sent
    // without one, such as a screen refetching just after sign-out, do not.
    if (
      response.status === 401 &&
      requestUsesBearerAuth(options) &&
      request.headers.get("Authorization")?.startsWith("Bearer ")
    ) {
      void handleUnauthorized();
    }

    return response;
  });
}
