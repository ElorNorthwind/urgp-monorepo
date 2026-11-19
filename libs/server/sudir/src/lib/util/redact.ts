import { isAxiosError, type AxiosRequestConfig } from 'axios';

/**
 * A URL cut down to what may be written down: origin and path, no query.
 *
 * The flow's own secrets ride in query strings — the authorisation code, the
 * state — so the whole query goes rather than named parameters, which is what
 * makes this hold for parameters nobody has read about yet.
 */
export function safeUrl(url?: string | URL, baseURL?: string): string {
  if (url instanceof URL) return `${url.origin}${url.pathname}`;
  if (!url) return baseURL ?? '(no url)';

  try {
    const { origin, pathname } = new URL(url, baseURL);

    return `${origin}${pathname}`;
  } catch {
    return url.split('?')[0];
  }
}

/** A request as a log line: verb and target, nothing it carries. */
export function describeTarget({
  method,
  url,
  baseURL,
}: AxiosRequestConfig): string {
  const verb = method?.toUpperCase() ?? 'GET';

  return `${verb} ${safeUrl(url, baseURL)}`;
}

/**
 * A failure as a status or a code.
 *
 * An `AxiosError` carries the whole request on `config` — on the password hop
 * that is the form body, in the clear — so the error itself never reaches the
 * logger. "No response" and "answered 500" are different faults and this line
 * is the only place the difference survives.
 */
export function describeFailure(error: unknown): string {
  if (isAxiosError(error)) {
    return error.response
      ? `HTTP ${error.response.status}`
      : (error.code ?? 'no response');
  }

  return error instanceof Error ? error.name : 'unknown error';
}
