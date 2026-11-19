/** A request to make, before cookies and `LegService`'s own defaults. */
export interface Hop {
  url: string;
  method: 'GET' | 'POST';
  data?: URLSearchParams;
  headers?: Record<string, string>;
}

/**
 * One leg of the login: a request, every redirect it turned into, and the
 * response that ended it.
 *
 * `chain` is where the flow's results are read from — the authorisation code
 * and `DNSID` arrive as query parameters on a hop rather than in a body.
 */
export interface Leg {
  chain: URL[];
  status: number;
  data: unknown;
}

/** The URL the leg ended on. */
export function lastUrl({ chain }: Leg): URL {
  return chain[chain.length - 1];
}

/**
 * The first value of `name` on any hop of the leg.
 *
 * Read as a parameter rather than matched out of a `location` header: this
 * cannot confuse `code` with `errorCode`, and cannot throw on a pattern that
 * did not match.
 */
export function findParam({ chain }: Leg, name: string): string | null {
  for (const url of chain) {
    const value = url.searchParams.get(name);

    if (value) return value;
  }

  return null;
}

/** The raw `set-cookie` values of a response, which may be one or many. */
export function readSetCookie(
  headers: Record<string, unknown> | undefined,
): string[] {
  const raw = headers?.['set-cookie'];

  if (Array.isArray(raw)) return raw as string[];

  return typeof raw === 'string' ? [raw] : [];
}
