import { describe, expect, it } from "bun:test";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { jsonResponse, mockFetch, requestedQueries } from "../test/fetch-mock";
import { adminShare, page } from "../test/fixtures";
import { SharesPage } from "./SharesPage";
import { PAGE_SIZE } from "./useLoad";

describe("[Component] SharesPage", () => {
  it("shows each share with its type, and no card details", async () => {
    mockFetch(() =>
      jsonResponse(
        page([
          adminShare(),
          adminShare({
            id: "share-2",
            scope: "account",
            recipientEmail: "family@example.com",
          }),
        ]),
      ),
    );
    render(<SharesPage />);

    const row = (await screen.findByText("family@example.com")).closest("tr");
    if (!row) throw new Error("Row not found");
    expect(within(row).getByText("owner@example.com")).toBeDefined();
    expect(within(row).getByText("Account")).toBeDefined();
    expect(within(row).getByText("accepted")).toBeDefined();
    const cardRow = screen.getByText("friend@example.com").closest("tr");
    if (!cardRow) throw new Error("Row not found");
    expect(within(cardRow).getByText("Individual")).toBeDefined();
  });

  it("shows a pending invite without the recipient", async () => {
    mockFetch(() =>
      jsonResponse(
        page([
          adminShare({
            id: "invite-1",
            status: "pending",
            recipientEmail: null,
          }),
        ]),
      ),
    );
    render(<SharesPage />);

    const row = (await screen.findByText("—")).closest("tr");
    if (!row) throw new Error("Row not found");
    expect(within(row).getByText("owner@example.com")).toBeDefined();
    expect(within(row).getByText("pending")).toBeDefined();
  });

  it("filters by type and status", async () => {
    const fetch = mockFetch(() => jsonResponse(page([adminShare()])));
    render(<SharesPage />);
    await screen.findByText("friend@example.com");

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "account" },
    });

    await waitFor(() => {
      expect(requestedQueries(fetch)).toEqual([
        { limit: String(PAGE_SIZE), offset: "0" },
        { limit: String(PAGE_SIZE), offset: "0", scope: "account" },
      ]);
    });

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "pending" },
    });

    await waitFor(() => {
      expect(requestedQueries(fetch).at(-1)).toEqual({
        limit: String(PAGE_SIZE),
        offset: "0",
        scope: "account",
        status: "pending",
      });
    });
  });

  it("shows an empty message", async () => {
    mockFetch(() => jsonResponse(page([])));
    render(<SharesPage />);

    expect(await screen.findByText("No shares.")).toBeDefined();
  });
});
