import type { AppRouter } from '@kachingga/api';
import { createTRPCClient, httpBatchLink, type TRPCLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import superjson from 'superjson';

import { getAccessToken } from '@/lib/auth';
import { renewSession } from '@/lib/supabase';

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

/**
 * UNAUTHORIZED with a session: it may have ended somewhere else (signing out is everywhere) while
 * this device's token looks fine for up to an hour. Renews it and repeats the request once (one that
 * was UNAUTHORIZED never ran). If the session is over, `renewSession` ends it here and `RequireAuth`
 * goes to the login.
 */
const renewSessionLink: TRPCLink<AppRouter> =
  () =>
  ({ op, next }) =>
    observable((observer) => {
      let stopped = false;
      let current = next(op).subscribe({
        next: (value) => observer.next(value),
        complete: () => observer.complete(),
        error(error) {
          if (error.data?.code !== 'UNAUTHORIZED') return observer.error(error);
          void renewSession()
            .catch(() => false)
            .then((renewed) => {
              if (stopped) return;
              if (renewed) current = next(op).subscribe(observer);
              else observer.error(error);
            });
        },
      });
      return () => {
        stopped = true;
        current.unsubscribe();
      };
    });

export function createApiClient() {
  return createTRPCClient<AppRouter>({
    links: [
      renewSessionLink,
      httpBatchLink({
        url: `${import.meta.env.VITE_API_URL}/trpc`,
        transformer: superjson,
        // Supabase session token on every request; without it, everything but health.ping is UNAUTHORIZED.
        async headers() {
          const token = await getAccessToken();
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    ],
  });
}
