import { useEffect, useState } from "react";

import { isUnauthorized, type Page, type PageParams } from "./api";

export const PAGE_SIZE = 50;

/**
 * Calls `fetcher(arg)` and loads again when `arg` changes by value. Keeps the
 * last data while a new load runs, and clears it when the load fails. A 401
 * is not a failure here: the API client sends the user back to login.
 */
export function useLoad<T, A = void>(fetcher: (arg: A) => Promise<T>, arg?: A) {
  // Compared by value, so callers can pass a new object on each render.
  const key = JSON.stringify(arg ?? null);
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    fetcher(JSON.parse(key) as A)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((error: unknown) => {
        if (cancelled || isUnauthorized(error)) return;
        setData(null);
        setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher, key]);

  return { data, failed, loading };
}

export type PagedList<T> = ReturnType<typeof usePagedList<T, object>>;

/** Loads one page of an admin list. A change to `filters` goes back to the first page. */
export function usePagedList<T, F extends object>(
  fetchPage: (params: F & PageParams) => Promise<Page<T>>,
  filters: F,
) {
  const filterKey = JSON.stringify(filters);
  const [offset, setOffset] = useState(0);
  const [loadedKey, setLoadedKey] = useState(filterKey);

  // Reset the page during render, so the old offset is never loaded with new filters.
  if (loadedKey !== filterKey) {
    setLoadedKey(filterKey);
    setOffset(0);
  }

  const { data, failed, loading } = useLoad(fetchPage, {
    limit: PAGE_SIZE,
    offset,
    ...filters,
  });

  return {
    data,
    failed,
    loading,
    offset,
    previousPage: () => setOffset(Math.max(0, offset - PAGE_SIZE)),
    nextPage: () => setOffset(offset + PAGE_SIZE),
  };
}
