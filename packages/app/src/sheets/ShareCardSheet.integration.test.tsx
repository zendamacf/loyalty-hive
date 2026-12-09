import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, waitFor } from "@testing-library/react-native";
import { View } from "react-native";
import { SheetManager } from "react-native-actions-sheet";

import {
  getApiV1SharesOutgoingMock,
  postApiV1SharesMock,
  resolveApiMock,
} from "../../test/mocks/api-client";
import { changeText, press, renderWithProviders } from "../../test/render";
import { SheetIds } from "./sheetIds";

const CARD_ID = "00000000-0000-4000-8000-000000000001";
const defaultShare = postApiV1SharesMock.getMockImplementation();
const defaultOutgoing = getApiV1SharesOutgoingMock.getMockImplementation();

async function openSheet() {
  const result = await renderWithProviders(<View testID="sheet-host" />);
  await act(async () => {
    void SheetManager.show(SheetIds.SHARE_CARD, {
      payload: { cardId: CARD_ID },
    });
  });
  await result.findByLabelText("Their email");
  return result;
}

describe("[Integration] ShareCardSheet", () => {
  beforeEach(() => {
    postApiV1SharesMock.mockClear();
  });

  afterEach(() => {
    if (defaultShare) postApiV1SharesMock.mockImplementation(defaultShare);
    if (defaultOutgoing) {
      getApiV1SharesOutgoingMock.mockImplementation(defaultOutgoing);
    }
  });

  it("lists who already has this card, and hides other cards' shares", async () => {
    const createdAt = "2026-01-01T00:00:00.000Z";
    getApiV1SharesOutgoingMock.mockImplementation((options) =>
      resolveApiMock(
        {
          data: {
            shares: [
              {
                id: "s1",
                scope: "card",
                cardId: CARD_ID,
                email: "a@example.com",
                createdAt,
              },
              {
                id: "s2",
                scope: "card",
                cardId: "other",
                email: "b@example.com",
                createdAt,
              },
              {
                id: "s3",
                scope: "account",
                cardId: null,
                email: "c@example.com",
                createdAt,
              },
            ],
            invites: [
              {
                id: "i1",
                scope: "card",
                cardId: CARD_ID,
                email: "d@example.com",
                createdAt,
                expiresAt: createdAt,
              },
            ],
          },
        },
        options,
      ),
    );
    const { findByText, getByText, getAllByText, queryByText } =
      await openSheet();

    expect(await findByText("Already shared with")).toBeTruthy();
    expect(getByText("a@example.com")).toBeTruthy();
    expect(getByText("c@example.com")).toBeTruthy();
    expect(getByText("d@example.com")).toBeTruthy();
    expect(getAllByText("Shared")).toHaveLength(1);
    expect(getByText("All cards · Shared")).toBeTruthy();
    expect(getByText("Invite pending")).toBeTruthy();
    expect(queryByText("b@example.com")).toBeNull();
  });

  it("shows no list when the card is not shared", async () => {
    const { queryByText } = await openSheet();
    expect(queryByText("Already shared with")).toBeNull();
  });

  it("sends a card invite and shows the same message for every email", async () => {
    const { getByLabelText, getByText, findByText } = await openSheet();

    await changeText(getByLabelText("Their email"), " friend@example.com ");
    await press(getByText("Send invite"));

    await waitFor(() => {
      expect(postApiV1SharesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { scope: "card", cardId: CARD_ID, email: "friend@example.com" },
        }),
      );
    });
    expect(
      await findByText(
        "If there is a LoyaltyHive account with this email, we sent them an invite. The link expires in 7 days.",
      ),
    ).toBeTruthy();
  });

  it("shares all cards when there is no card id", async () => {
    const result = await renderWithProviders(<View testID="sheet-host" />);
    await act(async () => {
      void SheetManager.show(SheetIds.SHARE_CARD, { payload: {} });
    });
    await changeText(
      await result.findByLabelText("Their email"),
      "friend@example.com",
    );
    await press(result.getByText("Send invite"));

    await waitFor(() => {
      expect(postApiV1SharesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { scope: "account", email: "friend@example.com" },
        }),
      );
    });
  });

  it("shows the API error, for example a limit", async () => {
    postApiV1SharesMock.mockImplementation(() =>
      Promise.reject({ error: "Too many invites today" }),
    );
    const { getByLabelText, getByText, findByText } = await openSheet();

    await changeText(getByLabelText("Their email"), "friend@example.com");
    await press(getByText("Send invite"));

    expect(await findByText("Too many invites today")).toBeTruthy();
  });
});
