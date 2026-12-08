import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, waitFor } from "@testing-library/react-native";

import {
  CARD_CODE_FROM_CARDS_PARAM,
  CARD_CODE_FROM_CARDS_VALUE,
  Routes,
} from "@/constants/routes.constants";
import type { GetApiV1CardsResponse } from "@/lib/api-client";
import {
  deleteApiV1CardsByIdMock,
  getApiV1CardsMock,
  networkErrorResult,
  patchApiV1CardsByIdMock,
  postApiV1CardsByIdViewMock,
  resetApiMocks,
} from "../../test/mocks/api-client";
import { getExpoBrightnessMocks } from "../../test/mocks/expo-brightness";
import { getExpoRouterMocks } from "../../test/mocks/expo-router";
import { getNavigationFocusMocks } from "../../test/mocks/navigation-focus";
import { press, renderWithProviders } from "../../test/render";

const expoRouterMocks = getExpoRouterMocks();
const brightnessMocks = getExpoBrightnessMocks();
const focusMocks = getNavigationFocusMocks();

const { CardCodeScreen } = await import("./CardCodeScreen");

type Card = GetApiV1CardsResponse[number];

const CARD_ID = "00000000-0000-4000-8000-000000000001";

const baseCard: Card = {
  id: CARD_ID,
  userId: "00000000-0000-4000-8000-000000000001",
  cardNumber: "1234567890",
  label: null,
  view: "1D",
  brand: {
    id: "brand-1",
    name: "ASOS",
    logoUrl: "https://logo.clearbit.com/asos.com",
    backgroundColor: "#FFFFFF",
  },
  viewCount: 0,
  lastViewedAt: null,
  ownership: "owned",
  sharedBy: null,
  createdAt: "2020-01-01T00:00:00.000Z",
};

/** What GET /cards returns. Tests that save a change update it too. */
let listedCard: Card = baseCard;

function listCard(overrides: Partial<Card>) {
  listedCard = { ...baseCard, ...overrides };
}

/** Saves the PATCH result as the listed card, as the API would. */
function patchReturns(overrides: Partial<Card>) {
  patchApiV1CardsByIdMock.mockImplementationOnce(async () => {
    listCard(overrides);
    return { data: listedCard, error: undefined };
  });
}

async function renderCardCode() {
  const result = await renderWithProviders(<CardCodeScreen />);
  await result.findByTestId("barcode");
  return result;
}

describe("[Integration] CardCodeScreen", () => {
  beforeEach(() => {
    postApiV1CardsByIdViewMock.mockClear();
    deleteApiV1CardsByIdMock.mockClear();
    patchApiV1CardsByIdMock.mockClear();
    expoRouterMocks.dismissTo.mockClear();
    expoRouterMocks.back.mockClear();
    expoRouterMocks.push.mockClear();
    brightnessMocks.getBrightnessAsync.mockClear();
    brightnessMocks.setBrightnessAsync.mockClear();
    listedCard = baseCard;
    getApiV1CardsMock.mockClear();
    getApiV1CardsMock.mockImplementation(async () => ({
      data: [listedCard],
      error: undefined,
    }));
    expoRouterMocks.params = { id: CARD_ID };
  });

  afterEach(() => {
    resetApiMocks();
  });

  it("logs a card view when opened from the cards list", async () => {
    expoRouterMocks.params = {
      ...expoRouterMocks.params,
      [CARD_CODE_FROM_CARDS_PARAM]: CARD_CODE_FROM_CARDS_VALUE,
    };

    await renderCardCode();

    await waitFor(() => {
      expect(postApiV1CardsByIdViewMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: "00000000-0000-4000-8000-000000000001" },
        }),
      );
    });
  });

  it("logs the view once, even when the card list refreshes", async () => {
    expoRouterMocks.params = {
      ...expoRouterMocks.params,
      [CARD_CODE_FROM_CARDS_PARAM]: CARD_CODE_FROM_CARDS_VALUE,
    };

    await renderCardCode();

    // Logging the view refreshes the list, which gives a new card object.
    await waitFor(() => {
      expect(getApiV1CardsMock.mock.calls.length).toBeGreaterThan(1);
    });
    expect(postApiV1CardsByIdViewMock).toHaveBeenCalledTimes(1);
  });

  it("does not log a card view without the from-cards param", async () => {
    await renderCardCode();

    await waitFor(() => {
      expect(postApiV1CardsByIdViewMock).not.toHaveBeenCalled();
    });
  });

  it("renders a barcode for 1D view", async () => {
    const { getByTestId } = await renderCardCode();

    expect(getByTestId("barcode")).toBeTruthy();
    expect(getByTestId("qrcode")).toBeTruthy();
    expect(getByTestId("brand-strip")).toBeTruthy();
  });

  it("renders a QR code for 2D view", async () => {
    listCard({ view: "2D" });

    const { getByTestId } = await renderCardCode();

    expect(getByTestId("qrcode")).toBeTruthy();
    expect(getByTestId("barcode")).toBeTruthy();
  });

  it("defaults to barcode when view is missing", async () => {
    listCard({ view: null });

    const { getByTestId } = await renderCardCode();

    expect(getByTestId("barcode")).toBeTruthy();
    expect(getByTestId("qrcode")).toBeTruthy();
  });

  it("navigates back when close button is pressed", async () => {
    const { getByLabelText } = await renderCardCode();

    await press(getByLabelText("Close"));

    expect(expoRouterMocks.back).toHaveBeenCalled();
  });

  it("sets brightness to max when the screen is focused", async () => {
    await renderCardCode();

    await waitFor(() => {
      expect(brightnessMocks.getBrightnessAsync).toHaveBeenCalled();
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(1);
    });
  });

  it("restores brightness when the screen loses focus", async () => {
    await renderCardCode();

    await waitFor(() => {
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(1);
    });

    brightnessMocks.setBrightnessAsync.mockClear();
    focusMocks.blur();

    await waitFor(() => {
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(0.5);
    });
  });

  it("sets brightness to max again when the screen regains focus", async () => {
    await renderCardCode();

    await waitFor(() => {
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(1);
    });

    focusMocks.blur();
    brightnessMocks.setBrightnessAsync.mockClear();
    focusMocks.focus();

    await waitFor(() => {
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(1);
    });
  });

  it("restores brightness when the screen unmounts", async () => {
    const { unmount } = await renderCardCode();

    await waitFor(() => {
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(1);
    });

    brightnessMocks.setBrightnessAsync.mockClear();
    await unmount();

    await waitFor(() => {
      expect(brightnessMocks.setBrightnessAsync).toHaveBeenCalledWith(0.5);
    });
  });

  it("shows the manage section below the card code", async () => {
    const { getByText } = await renderCardCode();

    expect(getByText("Manage")).toBeTruthy();
    expect(getByText("Details")).toBeTruthy();
    expect(getByText("Edit card")).toBeTruthy();
    expect(getByText("Delete card")).toBeTruthy();
  });

  it("opens card details when Details is pressed", async () => {
    const { getByLabelText, getByText } = await renderCardCode();

    await press(getByLabelText("Details"));

    await act(async () => {
      await waitFor(() => {
        expect(getByText("Card details")).toBeTruthy();
        expect(getByText("1234567890")).toBeTruthy();
        expect(getByText("January 1, 2020")).toBeTruthy();
      });
    });
  });

  it("opens edit card when Edit card is pressed", async () => {
    const { getByLabelText, getByText } = await renderCardCode();

    await press(getByLabelText("Edit card"));

    await act(async () => {
      await waitFor(() => {
        expect(getByLabelText("Label")).toBeTruthy();
        expect(getByText("Save")).toBeTruthy();
      });
    });
  });

  it("updates display view when saved from edit sheet", async () => {
    patchReturns({ view: "2D" });

    const { getByLabelText, getByText } = await renderCardCode();

    await press(getByLabelText("Edit card"));

    await waitFor(() => {
      expect(getByLabelText("QR code")).toBeTruthy();
    });

    await press(getByLabelText("QR code"));
    await press(getByText("Save"), { flushLayout: false });

    await waitFor(() => {
      expect(patchApiV1CardsByIdMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: "00000000-0000-4000-8000-000000000001" },
          body: { label: null, view: "2D" },
        }),
      );
    });
  });

  it("reflects saved label and view on the card code screen", async () => {
    patchReturns({ label: "Personal", view: "2D" });

    const { getByLabelText, getByText, queryByText } = await renderCardCode();

    expect(queryByText("Personal")).toBeNull();

    await press(getByLabelText("Edit card"));

    await waitFor(() => {
      expect(getByLabelText("Label").props.value).toBe("");
    });

    await press(getByLabelText("QR code"));
    await press(getByText("Save"), { flushLayout: false });

    await waitFor(() => {
      expect(getByText("Personal")).toBeTruthy();
      expect(patchApiV1CardsByIdMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: "00000000-0000-4000-8000-000000000001" },
          body: { label: null, view: "2D" },
        }),
      );
    });
  });

  it("deletes the card from the delete sheet", async () => {
    const { getByLabelText, getByTestId } = await renderCardCode();

    await press(getByLabelText("Delete card"));

    await waitFor(() => {
      expect(getByTestId("confirm-delete-card")).toBeTruthy();
    });

    await press(getByTestId("confirm-delete-card"), { flushLayout: false });

    await waitFor(() =>
      expect(deleteApiV1CardsByIdMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: "00000000-0000-4000-8000-000000000001" },
        }),
      ),
    );

    await waitFor(() =>
      expect(expoRouterMocks.dismissTo).toHaveBeenCalledWith(Routes.CARDS),
    );
  });
  it("shows the owner and only Details for a card shared with you", async () => {
    listCard({ sharedBy: "owner@example.com", ownership: "shared" });
    const { getByText, getByLabelText, queryByLabelText } =
      await renderCardCode();

    expect(getByText("Shared by owner@example.com")).toBeTruthy();
    expect(getByLabelText("Details")).toBeTruthy();
    expect(queryByLabelText("Edit card")).toBeNull();
    expect(queryByLabelText("Share card")).toBeNull();
    expect(queryByLabelText("Delete card")).toBeNull();
  });

  it("opens the share sheet for a card you own", async () => {
    const { getByLabelText, findByText } = await renderCardCode();

    await press(getByLabelText("Share card"));

    expect(
      await findByText(
        "They will see this card in their wallet. They cannot change it. You can stop sharing at any time.",
      ),
    ).toBeTruthy();
  });

  it("says so when the card is not in the list", async () => {
    getApiV1CardsMock.mockImplementation(async () => ({
      data: [],
      error: undefined,
    }));

    const { findByText } = await renderWithProviders(<CardCodeScreen />);

    expect(
      await findByText("This card is no longer in your wallet."),
    ).toBeTruthy();
  });

  it("shows the error when the list cannot be loaded", async () => {
    getApiV1CardsMock.mockImplementation(networkErrorResult);

    const { findByText } = await renderWithProviders(<CardCodeScreen />);

    expect(
      await findByText(
        "You're offline. Connect to the internet to make changes.",
      ),
    ).toBeTruthy();
  });
});
