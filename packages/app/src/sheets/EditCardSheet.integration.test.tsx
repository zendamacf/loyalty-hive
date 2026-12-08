import { beforeEach, describe, expect, it } from "bun:test";
import { act, waitFor } from "@testing-library/react-native";
import { View } from "react-native";
import { SheetManager } from "react-native-actions-sheet";

import type { GetApiV1CardsResponse } from "@/lib/api-client";
import { testCards } from "../../test/fixtures/cards";
import {
  createCardMock,
  patchApiV1CardsByIdMock,
} from "../../test/mocks/api-client";
import {
  press,
  renderWithProviders,
  renderWithSharedQueryClient,
} from "../../test/render";
import { SheetIds } from "./sheetIds";

describe("[Integration] EditCardSheet", () => {
  beforeEach(async () => {
    await SheetManager.hide(SheetIds.EDIT_CARD);
  });

  it("shows Card name for custom cards without a brand", async () => {
    const { getByLabelText, getByText } = await renderWithProviders(
      <View testID="sheet-host" />,
    );

    await act(async () => {
      void SheetManager.show(SheetIds.EDIT_CARD, {
        payload: {
          cardId: "00000000-0000-4000-8000-000000000001",
          label: "Work card",
          defaultView: "1D",
        },
      });
    });

    await waitFor(() => {
      expect(getByText("Edit card")).toBeTruthy();
      expect(getByLabelText("Card name").props.value).toBe("Work card");
      expect(getByText("Save")).toBeTruthy();
    });
  });

  it("shows Label for branded cards", async () => {
    const { getByLabelText, getByText } = await renderWithProviders(
      <View testID="sheet-host" />,
    );

    await act(async () => {
      void SheetManager.show(SheetIds.EDIT_CARD, {
        payload: {
          cardId: "00000000-0000-4000-8000-000000000001",
          label: "Work card",
          defaultView: "1D",
          brandName: "ASOS",
        },
      });
    });

    await waitFor(() => {
      expect(getByText("Label")).toBeTruthy();
      expect(getByLabelText("Label").props.placeholder).toBe("Label");
      expect(getByLabelText("Label").props.value).toBe("Work card");
    });
  });

  it("patches the card and updates it in the card list", async () => {
    patchApiV1CardsByIdMock.mockImplementationOnce(async () => ({
      data: createCardMock({
        id: "00000000-0000-4000-8000-000000000001",
        label: "Updated label",
        view: "2D",
      }),
      error: undefined,
    }));

    const { getByText, queryClient } = await renderWithSharedQueryClient(
      <View testID="sheet-host" />,
    );
    // Bun 1.3.13 segfaults on load when this file imports a value from the
    // client statically. Type-only imports are fine, so keep this one dynamic.
    const { getApiV1CardsQueryKey } = await import("@/lib/api-client");
    const listKey = getApiV1CardsQueryKey({ query: { sort: "alphabetical" } });
    queryClient.setQueryData(listKey, testCards);

    let closed: Promise<unknown> = Promise.resolve();
    await act(async () => {
      closed = SheetManager.show(SheetIds.EDIT_CARD, {
        payload: {
          cardId: "00000000-0000-4000-8000-000000000001",
          label: "Work card",
          defaultView: "1D",
        },
      });
    });

    await waitFor(() => {
      expect(getByText("Save")).toBeTruthy();
    });

    await press(getByText("Save"), { flushLayout: false });

    await waitFor(() => {
      expect(patchApiV1CardsByIdMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: "00000000-0000-4000-8000-000000000001" },
          body: { label: "Work card", view: "1D" },
        }),
      );
    });
    await closed;

    const updated = queryClient
      .getQueryData<GetApiV1CardsResponse>(listKey)
      ?.find((card) => card.id === "00000000-0000-4000-8000-000000000001");
    expect(updated?.label).toBe("Updated label");
    expect(updated?.view).toBe("2D");
  });
});
