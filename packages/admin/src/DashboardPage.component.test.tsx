import { afterEach, describe, expect, it, mock } from "bun:test";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import {
  errorResponse,
  jsonResponse,
  mockFetch,
  restoreFetch,
} from "../test/fetch-mock";
import { adminStats } from "../test/fixtures";
import { DashboardPage } from "./DashboardPage";

afterEach(() => {
  cleanup();
  restoreFetch();
});

function tile(label: string) {
  const term = screen.getByText(label, { selector: "dt" });
  const container = term.closest(".stat-tile");
  if (!(container instanceof HTMLElement)) throw new Error("Tile not found");
  return container;
}

function chart(caption: string) {
  const figure = screen.getByText(caption).closest("figure");
  if (!figure) throw new Error("Chart not found");
  return figure;
}

function meter(label: string) {
  const row = screen.getByText(label).closest("li");
  if (!row) throw new Error("Meter not found");
  return row;
}

async function renderDashboard() {
  mockFetch(() => jsonResponse(adminStats()));
  render(<DashboardPage onUnauthorized={mock()} />);
  await screen.findByRole("heading", { name: "Dashboard" });
  await screen.findByText("Users", { selector: "dt" });
}

describe("[Component] DashboardPage", () => {
  it("shows the totals", async () => {
    await renderDashboard();

    expect(within(tile("Users")).getByText("1,284")).toBeDefined();
    expect(
      within(tile("Active in the last 30 days")).getByText(
        "300 in the last 7 days",
      ),
    ).toBeDefined();
    expect(within(tile("Shares")).getByText("52")).toBeDefined();
    expect(
      within(tile("Shares")).getByText("40 individual, 12 account"),
    ).toBeDefined();
    expect(
      within(tile("Users sharing")).getByText("5 pending invites"),
    ).toBeDefined();
  });

  it("charts signups and cards added for each week, with the newest value labeled", async () => {
    await renderDashboard();

    const signups = chart("Signups per week, last 2 weeks");
    // Week labels depend on the locale, so only the values are checked.
    expect(
      within(signups)
        .getAllByRole("button")
        .map((column) => column.getAttribute("aria-label")?.split(": ")[1]),
    ).toEqual(["20 signups", "8 signups"]);
    expect(signups.querySelector(".column-value")?.textContent).toBe("8");

    const cardsAdded = chart("Cards added per week, last 2 weeks");
    expect(
      within(cardsAdded).getByRole("button", {
        name: /: 55 cards added$/,
      }),
    ).toBeDefined();
  });

  it("shows the value of a column on focus", async () => {
    await renderDashboard();
    const signups = chart("Signups per week, last 2 weeks");

    fireEvent.focus(
      within(signups).getByRole("button", { name: /: 20 signups$/ }),
    );

    const tooltip = signups.querySelector(".chart-tooltip");
    expect(tooltip?.querySelector("strong")?.textContent).toBe("20");
    expect(tooltip?.textContent).toContain("signups, ");
  });

  it("shows user and card ratios as meters", async () => {
    await renderDashboard();

    expect(within(meter("Verified email")).getByText("78%")).toBeDefined();
    expect(
      within(meter("Have a card")).getByText("900 of 1,284 users"),
    ).toBeDefined();
    expect(within(meter("With a brand")).getByText("75%")).toBeDefined();
    expect(
      within(meter("Opened at least once")).getByText("3,750 of 4,000 cards"),
    ).toBeDefined();
  });

  it("ranks the top brands", async () => {
    mockFetch(() =>
      jsonResponse(
        adminStats({
          topBrands: [
            { id: "brand-1", name: "Coffee Club", cards: 120 },
            { id: "brand-2", name: "Fresh Mart", cards: 98 },
          ],
        }),
      ),
    );
    render(<DashboardPage onUnauthorized={mock()} />);

    const row = (await screen.findByText("Fresh Mart")).closest("li");
    if (!row) throw new Error("Row not found");
    expect(row.textContent).toBe("Fresh Mart98 cards");
  });

  it("shows a dash for a percentage of zero", async () => {
    mockFetch(() =>
      jsonResponse(
        adminStats({
          users: { total: 0, verified: 0, pendingDeletion: 0, withCards: 0 },
        }),
      ),
    );
    render(<DashboardPage onUnauthorized={mock()} />);

    await screen.findByText("Verified email");
    expect(within(meter("Verified email")).getByText("—")).toBeDefined();
  });

  it("shows an error when loading fails", async () => {
    mockFetch(() => errorResponse(500));
    render(<DashboardPage onUnauthorized={mock()} />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not load the dashboard.",
    );
  });

  it("calls onUnauthorized on 401", async () => {
    mockFetch(() => errorResponse(401));
    const onUnauthorized = mock();
    render(<DashboardPage onUnauthorized={onUnauthorized} />);

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
  });
});
