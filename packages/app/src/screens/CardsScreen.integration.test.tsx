import { beforeEach, describe, expect, it } from "bun:test";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, waitFor } from "@testing-library/react-native";

import {
  CARD_CODE_FROM_CARDS_PARAM,
  CARD_CODE_FROM_CARDS_VALUE,
  Routes,
} from "@/constants/routes.constants";
import type { GetApiV1CardsResponse } from "@/lib/api-client/gen";
import { CARD_SORT_STORAGE_KEY } from "@/lib/card-sort";
import { saveCachedCards } from "@/lib/offline-cache";
import { savePendingShareToken } from "@/lib/pending-share";
import { THEME_STORAGE_KEY } from "@/theme/theme.constants";
import { lightTheme } from "@/theme/themes";
import { defaultCardsResponse, testCards } from "../../test/fixtures/cards";
import {
  getApiV1CardsMock,
  getApiV1SharesIncomingInvitesMock,
  resolveApiMock,
} from "../../test/mocks/api-client";
import { getExpoRouterMocks } from "../../test/mocks/expo-router";
import {
  changeText,
  press,
  renderWithProviders,
  renderWithSharedQueryClient,
} from "../../test/render";

const expoRouterMocks = getExpoRouterMocks();

const mockCardsSuccess = () =>
  getApiV1CardsMock.mockImplementation(() =>
    Promise.resolve(defaultCardsResponse),
  );

mockCardsSuccess();

const { CardsScreen } = await import("./CardsScreen");

describe("[Integration] CardsScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.removeItem(THEME_STORAGE_KEY);
    await AsyncStorage.removeItem(CARD_SORT_STORAGE_KEY);
    expoRouterMocks.push.mockClear();
    expoRouterMocks.replace.mockClear();
    getApiV1CardsMock.mockClear();
    mockCardsSuccess();
  });

  it("renders search and loyalty cards", async () => {
    const { getByLabelText, getByPlaceholderText } = await renderWithProviders(
      <CardsScreen />,
    );

    expect(getByPlaceholderText("Search cards...")).toBeTruthy();
    await waitFor(() => {
      expect(getByLabelText("ASOS")).toBeTruthy();
    });
    expect(getByLabelText("Cotton On")).toBeTruthy();
  });

  it("renders sort icon beside the search bar", async () => {
    const { getByLabelText, getByPlaceholderText, getByText } =
      await renderWithProviders(<CardsScreen />);

    await waitFor(() => {
      expect(getByPlaceholderText("Search cards...")).toBeTruthy();
    });
    expect(getByLabelText("Sort by")).toBeTruthy();

    await press(getByLabelText("Sort by"));

    await waitFor(() => {
      expect(getByText("A-Z")).toBeTruthy();
    });
  });

  it("loads persisted sort preference on mount", async () => {
    await AsyncStorage.setItem(CARD_SORT_STORAGE_KEY, "most_viewed");

    await renderWithProviders(<CardsScreen />);

    await waitFor(() => {
      expect(getApiV1CardsMock).toHaveBeenCalledWith(
        expect.objectContaining({
          query: { sort: "most_viewed" },
        }),
      );
    });
  });

  it("refetches cards with sort query when sort option changes", async () => {
    const { getByLabelText, getByText } = await renderWithProviders(
      <CardsScreen />,
    );

    await waitFor(() => expect(getApiV1CardsMock).toHaveBeenCalled());
    const initialCall = getApiV1CardsMock.mock.calls[0]?.[0] as
      | { query?: { sort?: string } }
      | undefined;
    expect(initialCall?.query?.sort).toBe("alphabetical");

    await press(getByLabelText("Sort by"));
    await press(getByText("Most viewed"));

    await waitFor(() => {
      const lastCall = getApiV1CardsMock.mock.calls.at(-1)?.[0] as
        | { query?: { sort?: string } }
        | undefined;
      expect(lastCall?.query?.sort).toBe("most_viewed");
    });

    expect(await AsyncStorage.getItem(CARD_SORT_STORAGE_KEY)).toBe(
      "most_viewed",
    );
  });

  it("filters cards by search query", async () => {
    const { getByLabelText, getByPlaceholderText, queryByLabelText } =
      await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());

    await changeText(getByPlaceholderText("Search cards..."), "cotton");

    await waitFor(() => {
      expect(queryByLabelText("ASOS")).toBeNull();
      expect(getByLabelText("Cotton On")).toBeTruthy();
    });
  });

  it("navigates to select brand when add button is pressed", async () => {
    const { getByText } = await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByText("+")).toBeTruthy());

    await press(getByText("+"));

    expect(expoRouterMocks.push).toHaveBeenCalledWith(Routes.SELECT_BRAND);
  });

  it("uses theme card fallback background for brand-less cards", async () => {
    getApiV1CardsMock.mockImplementation(() =>
      Promise.resolve({
        data: [
          {
            id: "00000000-0000-4000-8000-0000000000c1",
            userId: "00000000-0000-4000-8000-000000000099",
            cardNumber: "333",
            label: "Gym membership",
            view: null,
            brand: null,
            viewCount: 0,
            lastViewedAt: null,
            ownership: "owned",
            sharedBy: null,
            createdAt: "2020-01-01T00:00:00.000Z",
          },
        ],
        error: undefined,
      }),
    );

    const { getByLabelText } = await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByLabelText("Gym membership")).toBeTruthy());

    await press(getByLabelText("Gym membership"));

    expect(expoRouterMocks.push).toHaveBeenCalledWith({
      pathname: Routes.CARD_CODE,
      params: {
        id: "00000000-0000-4000-8000-0000000000c1",
        cardNumber: "333",
        view: "1D",
        title: "Gym membership",
        brandName: "",
        label: "Gym membership",
        createdAt: "2020-01-01T00:00:00.000Z",
        logoUrl: "",
        backgroundColor: lightTheme.cardFallback,
        sharedBy: "",
        [CARD_CODE_FROM_CARDS_PARAM]: CARD_CODE_FROM_CARDS_VALUE,
      },
    });
  });

  it("shows label bar on a branded card when it has a label", async () => {
    const { getByLabelText, getByText } = await renderWithProviders(
      <CardsScreen />,
    );

    await waitFor(() => expect(getByLabelText("ASOS, Work card")).toBeTruthy());
    expect(getByText("Work card")).toBeTruthy();
  });

  it("navigates to card code when a loyalty card is pressed", async () => {
    const { getByLabelText } = await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());

    await press(getByLabelText("ASOS"));

    expect(expoRouterMocks.push).toHaveBeenCalledWith({
      pathname: Routes.CARD_CODE,
      params: {
        id: "00000000-0000-4000-8000-000000000001",
        cardNumber: "111",
        view: "1D",
        title: "ASOS",
        brandName: "ASOS",
        label: "",
        createdAt: "2020-01-01T00:00:00.000Z",
        logoUrl: "https://logo.clearbit.com/asos.com",
        backgroundColor: "#FFFFFF",
        sharedBy: "",
        [CARD_CODE_FROM_CARDS_PARAM]: CARD_CODE_FROM_CARDS_VALUE,
      },
    });
  });

  it("labels a shared card and passes the owner to the card screen", async () => {
    getApiV1CardsMock.mockImplementation(() =>
      Promise.resolve({
        data: [
          {
            ...testCards[0],
            ownership: "shared",
            sharedBy: "owner@example.com",
          },
        ],
        error: undefined,
      }),
    );

    const { findByLabelText } = await renderWithProviders(<CardsScreen />);

    await press(await findByLabelText("ASOS, shared by owner@example.com"));

    expect(expoRouterMocks.push).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: Routes.CARD_CODE,
        params: expect.objectContaining({ sharedBy: "owner@example.com" }),
      }),
    );
  });

  it("opens an invite that was saved before sign-in", async () => {
    await savePendingShareToken("share-token");

    await renderWithProviders(<CardsScreen />);

    await waitFor(() => {
      expect(expoRouterMocks.push).toHaveBeenCalledWith({
        pathname: Routes.ACCEPT_SHARE,
        params: { token: "share-token" },
      });
    });
  });

  it("passes 2D view when brand uses QR codes", async () => {
    getApiV1CardsMock.mockImplementation(() =>
      Promise.resolve({
        data: [{ ...testCards[0], view: "2D" }],
        error: undefined,
      }),
    );

    const { getByLabelText } = await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());

    await press(getByLabelText("ASOS"));

    expect(expoRouterMocks.push).toHaveBeenCalledWith({
      pathname: Routes.CARD_CODE,
      params: {
        id: "00000000-0000-4000-8000-000000000001",
        cardNumber: "111",
        view: "2D",
        title: "ASOS",
        brandName: "ASOS",
        label: "",
        createdAt: "2020-01-01T00:00:00.000Z",
        logoUrl: "https://logo.clearbit.com/asos.com",
        backgroundColor: "#FFFFFF",
        sharedBy: "",
        [CARD_CODE_FROM_CARDS_PARAM]: CARD_CODE_FROM_CARDS_VALUE,
      },
    });
  });

  it("shows a notice for invites to accept and opens sharing", async () => {
    const defaultInvites =
      getApiV1SharesIncomingInvitesMock.getMockImplementation();
    getApiV1SharesIncomingInvitesMock.mockImplementation(() =>
      Promise.resolve({
        data: [
          {
            id: "00000000-0000-4000-8000-0000000000aa",
            scope: "account" as const,
            cardId: null,
            email: "owner@example.com",
            createdAt: "2026-11-01T00:00:00.000Z",
            expiresAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      }),
    );
    try {
      const { findByText } = await renderWithProviders(<CardsScreen />);

      await press(
        await findByText("Cards have been shared with you. Tap to accept."),
      );

      expect(expoRouterMocks.push).toHaveBeenCalledWith(Routes.SHARING);
    } finally {
      if (defaultInvites) {
        getApiV1SharesIncomingInvitesMock.mockImplementation(defaultInvites);
      }
    }
  });

  it("shows no invite notice when there are no invites", async () => {
    const { findByTestId, queryByTestId } = await renderWithProviders(
      <CardsScreen />,
    );

    await findByTestId("cards-list");
    await waitFor(() =>
      expect(getApiV1SharesIncomingInvitesMock).toHaveBeenCalled(),
    );
    expect(queryByTestId("incoming-invites-notice")).toBeNull();
  });

  it("navigates to settings when settings button is pressed", async () => {
    const { getByLabelText } = await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getApiV1CardsMock).toHaveBeenCalled());

    await press(getByLabelText("Open settings"));

    expect(expoRouterMocks.push).toHaveBeenCalledWith(Routes.SETTINGS);
  });

  it("shows API error banner when fetch fails", async () => {
    getApiV1CardsMock.mockImplementation((options) =>
      resolveApiMock<GetApiV1CardsResponse>(
        {
          data: undefined,
          error: { error: "Could not load cards" },
        },
        options,
      ),
    );

    const { getByText, queryByLabelText } = await renderWithProviders(
      <CardsScreen />,
    );

    await waitFor(() => {
      expect(getByText("Could not load cards")).toBeTruthy();
    });
    expect(queryByLabelText("ASOS")).toBeNull();
  });

  it("shows saved cards and an offline notice when the fetch fails", async () => {
    await saveCachedCards("alphabetical", testCards);
    getApiV1CardsMock.mockImplementation(() =>
      Promise.reject(new TypeError("Network request failed")),
    );

    const { getByText, getByTestId, queryByText } = await renderWithProviders(
      <CardsScreen />,
    );

    await waitFor(() => {
      expect(getByTestId("offline-notice")).toBeTruthy();
    });
    expect(getByText("Work card")).toBeTruthy();
    expect(queryByText("Network request failed")).toBeNull();
  });

  it("shows empty state when user has no cards", async () => {
    getApiV1CardsMock.mockImplementation(() =>
      Promise.resolve({ data: [], error: undefined }),
    );

    const { getByText } = await renderWithProviders(<CardsScreen />);

    await waitFor(() => {
      expect(getByText("No loyalty cards yet")).toBeTruthy();
      expect(
        getByText("Tap the + button to add your first card."),
      ).toBeTruthy();
    });
  });

  it("shows no-match empty state when search has no results", async () => {
    const { getByLabelText, getByPlaceholderText, getByText } =
      await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());

    await changeText(
      getByPlaceholderText("Search cards..."),
      "nonexistent-brand",
    );

    await waitFor(() => {
      expect(getByText("No matching cards")).toBeTruthy();
      expect(getByText("Try a different search.")).toBeTruthy();
    });
  });

  it("filters cards by card number", async () => {
    const { getByLabelText, getByPlaceholderText, queryByLabelText } =
      await renderWithProviders(<CardsScreen />);

    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());

    await changeText(getByPlaceholderText("Search cards..."), "222");

    await waitFor(() => {
      expect(queryByLabelText("ASOS")).toBeNull();
      expect(getByLabelText("Cotton On")).toBeTruthy();
    });
  });

  it("refetches cards on pull-to-refresh", async () => {
    const { getByTestId, getByLabelText } = await renderWithProviders(
      <CardsScreen />,
    );

    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());
    expect(getApiV1CardsMock).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(getByTestId("cards-list")).toBeTruthy();
    });
    const flatList = getByTestId("cards-list");
    await act(async () => {
      await flatList.props.refreshControl.props.onRefresh();
    });

    await waitFor(() => expect(getApiV1CardsMock).toHaveBeenCalledTimes(2));
  });

  it("serves cached cards without refetching on remount within query client stale time", async () => {
    const { queryClient, unmount, getByLabelText } =
      await renderWithSharedQueryClient(<CardsScreen />);

    await waitFor(() => expect(getApiV1CardsMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(getByLabelText("ASOS")).toBeTruthy());
    await unmount();

    const remount = await renderWithSharedQueryClient(
      <CardsScreen />,
      queryClient,
    );
    await waitFor(() => expect(remount.getByLabelText("ASOS")).toBeTruthy());
    expect(getApiV1CardsMock).toHaveBeenCalledTimes(1);
  });
});
