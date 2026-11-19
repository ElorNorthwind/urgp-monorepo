import { CookieJar } from 'tough-cookie';

/**
 * What is assumed about SUO, in one place beside `edo.ts`. Each is marked where
 * it is made, because none can be checked offline.
 */

const SUO_ORIGIN = 'https://asusuo.mos.ru';

/** Where a login starts: the gateway's authorisation endpoint. */
export const SUO_AUTHORIZE_URL = `${SUO_ORIGIN}/oauth2/authorization/gateway`;

/** The Keycloak hop that answers with a page unless it is given the hint. */
const KEYCLOAK_AUTHORIZE_PATH = '/auth/realms/suo/protocol/openid-connect/auth';

/**
 * ASSUMPTION: Keycloak honours `kc_idp_hint=sudir` by redirecting straight to
 * its Sudir broker instead of rendering the "sign in with Sudir" page. Not
 * verified live; the fallback is in the README's known problems.
 */
const PROVIDER_HINT = 'kc_idp_hint=sudir';

/**
 * ASSUMPTION: the gateway's session cookie is called `SESSION`, the name a
 * Spring-based gateway uses. The HAR this flow was drawn from has its cookies
 * stripped, so the name has not been seen. A wrong name fails loudly, as "an
 * authorisation code arrived but no session cookie".
 */
const SUO_SESSION_COOKIE = 'SESSION';

/**
 * Asks Keycloak to skip its provider page. Recognised by host and path, so any
 * other hop and any other host are left alone, and an address that already
 * carries the hint is not given it twice.
 *
 * Appended as a string because `searchParams.set` re-serialises the whole
 * query, and `state`, `nonce` and the PKCE challenge are opaque values Keycloak
 * expects back unchanged.
 */
export function hintSudirProvider(target: URL): URL {
  const address = target.toString();

  if (
    target.origin !== SUO_ORIGIN ||
    target.pathname !== KEYCLOAK_AUTHORIZE_PATH ||
    /[?&]kc_idp_hint=/.test(address)
  )
    return target;

  return new URL(`${address}${target.search ? '&' : '?'}${PROVIDER_HINT}`);
}

/** SUO's session cookie by name — it may arrive on any hop, beside others. */
export function suoSessionCookie(jar: CookieJar): string | null {
  const session = jar
    .getCookiesSync(`${SUO_ORIGIN}/`)
    .find((cookie) => cookie.key === SUO_SESSION_COOKIE);

  return session ? `${session.key}=${session.value}` : null;
}
