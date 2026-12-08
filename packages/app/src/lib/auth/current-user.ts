import { type GetApiV1AuthMeResponse, getApiV1AuthMe } from "@/lib/api-client";

export type CurrentUser = GetApiV1AuthMeResponse;

export type CurrentUserResult =
  | { user: CurrentUser; unreachable: false }
  /** `unreachable`: no response, for example offline. The session may still be valid. */
  | { user: null; unreachable: boolean };

export async function fetchCurrentUser(): Promise<CurrentUserResult> {
  const { data, error, response } = await getApiV1AuthMe();

  if (error || !data) {
    return { user: null, unreachable: !response };
  }

  return { user: data, unreachable: false };
}
