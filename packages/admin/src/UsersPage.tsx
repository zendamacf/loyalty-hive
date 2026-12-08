import { useEffect, useState } from "react";

import { type AdminUser, listUsers, type UserStatus } from "./api";
import { formatDateTime } from "./format";
import { DateTime, FilterSelect, ListPage, StatusBadge } from "./ListPage";
import { usePagedList } from "./useLoad";

/** Wait time after the last key press before the search runs. */
export const SEARCH_DEBOUNCE_MS = 300;

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "pending_deletion", label: "Pending deletion" },
] as const;

const VERIFIED_OPTIONS = [
  { value: "", label: "All" },
  { value: "true", label: "Verified" },
  { value: "false", label: "Unverified" },
] as const;

function UserCells({ user }: { user: AdminUser }) {
  return (
    <>
      <td>{user.email}</td>
      <td>
        <DateTime iso={user.createdAt} />
      </td>
      <td>{user.emailVerifiedAt ? "Yes" : "No"}</td>
      <td>
        {user.deletedAt ? (
          <StatusBadge
            status="pending_deletion"
            label="pending deletion"
            title={`Deleted at ${formatDateTime(user.deletedAt)}`}
          />
        ) : (
          <StatusBadge status="active" />
        )}
      </td>
    </>
  );
}

export function UsersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [verified, setVerified] = useState<"true" | "false" | "">("");

  useEffect(() => {
    const timer = setTimeout(
      () => setSearch(searchInput.trim()),
      SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [searchInput]);

  const list = usePagedList(listUsers, { search, status, verified });

  return (
    <ListPage
      title="Users"
      noun="users"
      filters={
        <>
          <label>
            Search email
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </label>
          <FilterSelect
            label="Status"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
          <FilterSelect
            label="Verified"
            value={verified}
            options={VERIFIED_OPTIONS}
            onChange={setVerified}
          />
        </>
      }
      columns={["Email", "Signed up", "Verified", "Status"]}
      list={list}
      cells={(user) => <UserCells user={user} />}
    />
  );
}
