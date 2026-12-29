import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { supabase } from '@/lib/supabase';
import { createApiClient } from '@/lib/trpc';

// The real library and client, with the network faked: what the API and Supabase answer.
const SESSION_KEY = 'sb-test-auth-token';
let n = 0;

function saveSession() {
  n += 1; // another refresh token each time: the library remembers the ones that failed
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      access_token: 'old',
      refresh_token: `refresh-${n}`,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'u1' },
    }),
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** The API only takes the token "new"; `refresh` is what Supabase answers when asked for another. */
function fakeNetwork(refresh: () => Response) {
  const api: (string | null)[] = [];
  let refreshes = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('/auth/v1/logout')) return new Response(null, { status: 204 });
      if (url.includes('/auth/v1/token')) {
        refreshes += 1;
        return refresh();
      }
      const token = new Headers(init?.headers).get('Authorization');
      api.push(token);
      if (token === 'Bearer new') return json([{ result: { data: { json: 3 } } }]);
      const data = { code: 'UNAUTHORIZED', httpStatus: 401 };
      return json([{ error: { json: { message: 'Tu sesión…', code: -32001, data } } }], 401);
    }),
  );
  return { api, refreshes: () => refreshes };
}

const events: string[] = [];
let stop = () => {};
beforeEach(() => {
  localStorage.clear();
  saveSession();
  const { data } = supabase.auth.onAuthStateChange((event) => {
    events.push(event);
  });
  stop = () => data.subscription.unsubscribe();
});
afterEach(() => {
  vi.useRealTimers();
  stop();
  events.length = 0;
  vi.unstubAllGlobals();
});

describe('a 401 from the API', () => {
  it('gets a new token and repeats the request', async () => {
    const network = fakeNetwork(() =>
      json({
        access_token: 'new',
        refresh_token: 'next',
        token_type: 'bearer',
        expires_in: 3600,
        user: { id: 'u1' },
      }),
    );
    expect(await createApiClient().notifications.unreadCount.query()).toBe(3);
    expect(network.api).toEqual(['Bearer old', 'Bearer new']);
  });

  it('with the session closed on another device, ends it here too (→ login)', async () => {
    const network = fakeNetwork(() =>
      json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400),
    );
    await expect(createApiClient().notifications.unreadCount.query()).rejects.toThrow();
    expect(network.api).toEqual(['Bearer old']);
    expect(network.refreshes()).toBe(1);
    expect(events).toContain('SIGNED_OUT');
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it.each([500, 429])('Supabase answers %i: the session stays (it may be fine)', async (status) => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); // the library retries a 500 for ~25 s
    fakeNetwork(() => json({ message: 'no' }, status));
    const request = expect(createApiClient().notifications.unreadCount.query()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(60_000);
    await request;
    expect(events).not.toContain('SIGNED_OUT');
    expect(localStorage.getItem(SESSION_KEY)).not.toBeNull();
  });

  it('several requests failing together renew it once', async () => {
    const network = fakeNetwork(() =>
      json({
        access_token: 'new',
        refresh_token: 'next',
        token_type: 'bearer',
        expires_in: 3600,
        user: { id: 'u1' },
      }),
    );
    const [a, b] = [createApiClient(), createApiClient()];
    await Promise.all([a.notifications.unreadCount.query(), b.notifications.unreadCount.query()]);
    expect(network.refreshes()).toBe(1);
  });

  it('without a session, asks for nothing', async () => {
    localStorage.clear();
    const network = fakeNetwork(() => json({}, 500));
    await expect(createApiClient().notifications.unreadCount.query()).rejects.toThrow();
    expect(network.api).toEqual([null]);
    expect(network.refreshes()).toBe(0);
  });
});
