import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { useTRPC } from '@/lib/trpc';

/** `items` in the order of `ids`; the ones that aren't there (a group just joined) go first. */
export function inOrder<T extends { id: string }>(items: T[], ids: string[] | null): T[] {
  if (!ids) return items;
  return items.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

/**
 * My order of "Mis grupos": optimistic, saved in the account. `order` is the one just dropped, until
 * the API answers: the cache is written a moment after the drop (`onMutate` waits for the queries in
 * flight) and the card would jump back to its old place meanwhile.
 */
export function useGroupOrder() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [order, setOrder] = useState<string[] | null>(null);
  const listKey = trpc.groups.list.queryKey({ includeArchived: false });
  // Another drop may be on its way: only the last one says how the list ends up.
  const isLast = () =>
    queryClient.isMutating({ mutationKey: trpc.groups.reorder.mutationKey() }) <= 1;

  const reorder = useMutation(
    trpc.groups.reorder.mutationOptions({
      // One at a time, in the order they were made.
      scope: { id: 'groups.reorder' },
      onMutate: async ({ groupIds }) => {
        await queryClient.cancelQueries({ queryKey: listKey });
        const previous = queryClient.getQueryData(listKey);
        queryClient.setQueryData(listKey, (old) => old && inOrder(old, groupIds));
        return { previous };
      },
      onError: (err, _input, context) => {
        if (context && isLast()) queryClient.setQueryData(listKey, context.previous);
        toast.error(`No se guardó el orden: ${err.message}`);
      },
      onSettled: () => {
        if (!isLast()) return;
        setOrder(null);
        void queryClient.invalidateQueries(trpc.groups.list.pathFilter());
      },
    }),
  );

  return {
    order,
    save(groupIds: string[]) {
      setOrder(groupIds);
      reorder.mutate({ groupIds });
    },
  };
}
