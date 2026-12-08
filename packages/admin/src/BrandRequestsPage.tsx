import { useState } from "react";

import { type BrandRequestStatus, listBrandRequests } from "./api";
import { DateTime, FilterSelect, ListPage, StatusBadge } from "./ListPage";
import { usePagedList } from "./useLoad";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
] as const;

/** Shows a link only for http(s) URLs. Other values are user input, so show them as text. */
function RequestUrl({ url }: { url: string }) {
  let safe = false;
  try {
    const { protocol } = new URL(url);
    safe = protocol === "http:" || protocol === "https:";
  } catch {
    safe = false;
  }
  if (!safe) return <span>{url}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {url}
    </a>
  );
}

export function BrandRequestsPage() {
  const [status, setStatus] = useState<BrandRequestStatus | "">("pending");
  const list = usePagedList(listBrandRequests, { status });

  return (
    <ListPage
      title="Brand requests"
      noun="brand requests"
      filters={
        <FilterSelect
          label="Status"
          value={status}
          options={STATUS_OPTIONS}
          onChange={setStatus}
        />
      }
      columns={["Requested", "Name", "URL", "Notes", "Status", "Requested by"]}
      list={list}
      cells={(request) => (
        <>
          <td>
            <DateTime iso={request.createdAt} />
          </td>
          <td>{request.requestedName}</td>
          <td className="url">
            <RequestUrl url={request.url} />
          </td>
          <td>{request.notes ?? ""}</td>
          <td>
            <StatusBadge status={request.status} />
          </td>
          <td>{request.user.email}</td>
        </>
      )}
    />
  );
}
