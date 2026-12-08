import type { ReactNode } from "react";

import { formatDateTime } from "./format";
import { PAGE_SIZE, type PagedList } from "./useLoad";

export type Option<V extends string> = { value: V; label: string };

export function FilterSelect<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly Option<V>[];
  onChange: (value: V) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as V)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DateTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}

/** `status` picks the color (`.status-<status>` in styles.css). */
export function StatusBadge({
  status,
  label = status,
  title,
}: {
  status: string;
  label?: string;
  title?: string;
}) {
  return (
    <span className={`status status-${status}`} title={title}>
      {label}
    </span>
  );
}

function Pager({
  list: { data, loading, offset, previousPage, nextPage },
}: {
  list: PagedList<unknown>;
}) {
  const total = data?.total ?? 0;
  const first = total === 0 ? 0 : offset + 1;
  const last = Math.min(offset + PAGE_SIZE, total);

  return (
    <nav className="pager" aria-label="Pages">
      <span>
        {loading && !data ? "Loading…" : `${first}–${last} of ${total}`}
      </span>
      <button
        type="button"
        disabled={loading || offset === 0}
        onClick={previousPage}
      >
        Previous
      </button>
      <button
        type="button"
        disabled={loading || offset + PAGE_SIZE >= total}
        onClick={nextPage}
      >
        Next
      </button>
    </nav>
  );
}

/** A page with a title, filters, one table per page of results and a pager. */
export function ListPage<T extends { id: string }>({
  title,
  filters,
  columns,
  noun,
  list,
  cells,
}: {
  title: string;
  filters: ReactNode;
  columns: string[];
  /** Plural, lower case, for the empty and error messages, like "users". */
  noun: string;
  list: PagedList<T>;
  /** The `<td>` cells of one row. */
  cells: (item: T) => ReactNode;
}) {
  const { data, failed, loading } = list;

  return (
    <section>
      <div className="toolbar">
        <h2>{title}</h2>
        <div className="filters">{filters}</div>
      </div>

      {failed && (
        <p className="error" role="alert">
          Could not load {noun}.
        </p>
      )}

      {data && data.items.length === 0 && !loading && (
        <p className="empty">No {noun}.</p>
      )}

      {data && data.items.length > 0 && (
        <table aria-busy={loading}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.id}>{cells(item)}</tr>
            ))}
          </tbody>
        </table>
      )}

      <Pager list={list} />
    </section>
  );
}
