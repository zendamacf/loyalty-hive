import { useQuery } from "@tanstack/react-query";

import { getApiV1CardsOptions } from "@/lib/api-client";
import { useCardSort } from "@/lib/card-sort";
import {
  loadCachedCards,
  saveCachedCards,
  useOfflineFallback,
} from "@/lib/offline-cache";

/**
 * The card list in the user's sort order, with the saved copy while offline.
 * Every screen that shows cards reads this one query, so they stay in step.
 */
export function useCards() {
  const { sort, hydrated } = useCardSort();

  const query = useQuery({
    ...getApiV1CardsOptions({ query: { sort } }),
    enabled: hydrated,
    // While offline, keep retrying so the list refreshes once back online.
    refetchInterval: (q) => (q.state.status === "error" ? 15_000 : false),
    refetchIntervalInBackground: false,
  });

  const { data: cards, isOffline } = useOfflineFallback(
    query,
    {
      key: sort,
      load: () => loadCachedCards(sort),
      save: (value) => saveCachedCards(sort, value),
    },
    hydrated,
  );

  return { query, cards, isOffline };
}
