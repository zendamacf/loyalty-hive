import { describe, expect, it } from "bun:test";
import {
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
  requestedQueries,
} from "../test/fetch-mock";
import { brandRequest, page } from "../test/fixtures";
import { BrandRequestsPage } from "./BrandRequestsPage";
import { PAGE_SIZE } from "./useLoad";

describe("[Component] BrandRequestsPage", () => {
  it("loads pending requests first and shows each row", async () => {
    const fetch = mockFetch(() => jsonResponse(page([brandRequest()])));
    render(<BrandRequestsPage />);

    const row = (await screen.findByText("Coffee Club")).closest("tr");
    if (!row) throw new Error("Row not found");
    const cells = within(row);
    expect(
      cells.getByRole("link", { name: "https://coffee.example.com" }),
    ).toBeDefined();
    expect(
      cells
        .getByRole("link", { name: "https://coffee.example.com" })
        .getAttribute("rel"),
    ).toBe("noopener noreferrer");
    expect(cells.getByText("Near my office")).toBeDefined();
    expect(cells.getByText("pending")).toBeDefined();
    expect(cells.getByText("user@example.com")).toBeDefined();
    expect(screen.getByText("1–1 of 1")).toBeDefined();

    expect(requestedQueries(fetch)).toEqual([
      { limit: String(PAGE_SIZE), offset: "0", status: "pending" },
    ]);
  });

  it("shows a URL that is not http(s) as text, not a link", async () => {
    mockFetch(() =>
      jsonResponse(page([brandRequest({ url: "javascript:alert(1)" })])),
    );
    render(<BrandRequestsPage />);

    expect(await screen.findByText("javascript:alert(1)")).toBeDefined();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows a value that is not a URL as text", async () => {
    mockFetch(() => jsonResponse(page([brandRequest({ url: "not a url" })])));
    render(<BrandRequestsPage />);

    expect(await screen.findByText("not a url")).toBeDefined();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows an empty state", async () => {
    mockFetch(() => jsonResponse(page([])));
    render(<BrandRequestsPage />);

    expect(await screen.findByText("No brand requests.")).toBeDefined();
    expect(screen.getByText("0–0 of 0")).toBeDefined();
  });

  it("changes the status filter and goes back to the first page", async () => {
    const fetch = mockFetch((url) =>
      jsonResponse(
        page([brandRequest()], {
          total: 120,
          offset: Number(url.searchParams.get("offset")),
        }),
      ),
    );
    render(<BrandRequestsPage />);
    await screen.findByText("1–50 of 120");

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("51–100 of 120");

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "" },
    });
    await screen.findByText("1–50 of 120");

    expect(requestedQueries(fetch)).toEqual([
      { limit: "50", offset: "0", status: "pending" },
      { limit: "50", offset: "50", status: "pending" },
      { limit: "50", offset: "0" },
    ]);
  });

  it("pages forward and back, and disables buttons at the ends", async () => {
    mockFetch((url) =>
      jsonResponse(
        page([brandRequest()], {
          total: 120,
          offset: Number(url.searchParams.get("offset")),
        }),
      ),
    );
    render(<BrandRequestsPage />);
    await screen.findByText("1–50 of 120");

    const previous = screen.getByRole("button", { name: "Previous" });
    const next = screen.getByRole("button", { name: "Next" });
    expect(previous.hasAttribute("disabled")).toBe(true);

    fireEvent.click(next);
    await screen.findByText("51–100 of 120");
    fireEvent.click(next);
    await screen.findByText("101–120 of 120");
    await waitFor(() => expect(next.hasAttribute("disabled")).toBe(true));

    fireEvent.click(previous);
    await screen.findByText("51–100 of 120");
  });

  it("shows no error when the session has ended", async () => {
    const fetch = mockFetch(() => errorResponse(401));
    render(<BrandRequestsPage />);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await screen.findByText("0–0 of 0");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an error when the list cannot load", async () => {
    mockFetch(() => errorResponse(500));
    render(<BrandRequestsPage />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not load brand requests.",
    );
  });

  it("ignores a response for filters that have changed", async () => {
    const responses: ((response: Response) => void)[] = [];
    mockFetch(
      () =>
        new Promise<Response>((resolve) => {
          responses.push(resolve);
        }),
    );
    render(<BrandRequestsPage />);
    await waitFor(() => expect(responses).toHaveLength(1));

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "" },
    });
    await waitFor(() => expect(responses).toHaveLength(2));

    responses[1]?.(
      jsonResponse(page([brandRequest({ requestedName: "New filter" })])),
    );
    await screen.findByText("New filter");
    responses[0]?.(
      jsonResponse(page([brandRequest({ requestedName: "Old filter" })])),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText("Old filter")).toBeNull();
  });
});
