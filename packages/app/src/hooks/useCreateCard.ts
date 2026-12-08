import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { Routes } from "@/constants/routes.constants";
import { trackCardAdd } from "@/lib/analytics";
import {
  getApiV1CardsQueryKey,
  type PostApiV1CardsData,
  postApiV1CardsMutation,
} from "@/lib/api-client";
import { getErrorMessage } from "@/lib/getErrorMessage";

type NewCard = PostApiV1CardsData["body"];

/**
 * Saves a new card once, even when called again while saving, then returns to
 * the card list. A failure is kept in `saveError`.
 */
export function useCreateCard(method: "scan" | "manual") {
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const lockRef = useRef(false);

  const { mutateAsync } = useMutation({
    ...postApiV1CardsMutation(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: getApiV1CardsQueryKey() });
    },
  });

  /** Resolves to whether the card was saved. */
  const createCard = useCallback(
    async (card: NewCard, isCustomCard: boolean): Promise<boolean> => {
      if (lockRef.current) return false;
      lockRef.current = true;
      setIsSaving(true);
      setSaveError(null);

      try {
        await mutateAsync({ body: card });
        trackCardAdd({
          method,
          isCustomCard,
          brandId: card.brandId ?? null,
          view: card.view,
        });
        router.dismissTo(Routes.CARDS);
        return true;
      } catch (err) {
        setSaveError(getErrorMessage(err));
        return false;
      } finally {
        lockRef.current = false;
        setIsSaving(false);
      }
    },
    [method, mutateAsync],
  );

  return { createCard, isSaving, saveError };
}
