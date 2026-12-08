import { useState } from "react";

import { listShares, type ShareScope, type ShareStatus } from "./api";
import { DateTime, FilterSelect, ListPage, StatusBadge } from "./ListPage";
import { usePagedList } from "./useLoad";

const SCOPE_LABELS: Record<ShareScope, string> = {
  card: "Individual",
  account: "Account",
};

const SCOPE_OPTIONS = [
  { value: "", label: "All" },
  { value: "card", label: SCOPE_LABELS.card },
  { value: "account", label: SCOPE_LABELS.account },
] as const;

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "accepted", label: "Accepted" },
  { value: "pending", label: "Pending" },
] as const;

export function SharesPage() {
  const [scope, setScope] = useState<ShareScope | "">("");
  const [status, setStatus] = useState<ShareStatus | "">("");
  const list = usePagedList(listShares, { scope, status });

  return (
    <ListPage
      title="Shares"
      noun="shares"
      filters={
        <>
          <FilterSelect
            label="Type"
            value={scope}
            options={SCOPE_OPTIONS}
            onChange={setScope}
          />
          <FilterSelect
            label="Status"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
        </>
      }
      columns={["Shared", "Owner", "Recipient", "Type", "Status"]}
      list={list}
      cells={(share) => (
        <>
          <td>
            <DateTime iso={share.createdAt} />
          </td>
          <td>{share.ownerEmail}</td>
          <td>
            {share.recipientEmail ?? (
              <span title="Not shown for pending invites">—</span>
            )}
          </td>
          <td>{SCOPE_LABELS[share.scope]}</td>
          <td>
            <StatusBadge status={share.status} />
          </td>
        </>
      )}
    />
  );
}
