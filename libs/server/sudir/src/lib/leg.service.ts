import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { type AxiosRequestConfig } from 'axios';
import { firstValueFrom } from 'rxjs';
import { CookieJar } from 'tough-cookie';
import { readSetCookie, type Hop, type Leg } from './util/leg';
import { describeFailure, describeTarget } from './util/redact';

const STEP_TIMEOUT_MS = 10_000;
const MAX_HOPS_PER_LEG = 10;

/**
 * Walking one leg of the login: a request and every redirect it turns into.
 *
 * The hops are counted rather than named, so a Sudir that inserts an
 * interstitial — a consent page, a canonical-host bounce, a load balancer — is
 * a hop rather than a break. The jar is what makes that safe: it knows which
 * host a cookie may go to, so Sudir's session cookie cannot follow a redirect
 * to EDO.
 */
@Injectable()
export class LegService {
  // Logger is not a Nest provider in this module.
  private readonly logger = new Logger(LegService.name);

  constructor(private readonly axios: HttpService) {}

  /**
   * Follow redirects while keeping cookies scoped by host. The leg ends at the
   * first response that is not a redirect.
   *
   * `rewrite` is the one place a caller may interfere with a hop rather than
   * merely follow it.
   */
  public async follow(
    jar: CookieJar,
    leg: string,
    start: Hop,
    rewrite: (target: URL) => URL = (target) => target,
  ): Promise<Leg> {
    const chain: URL[] = [];
    let hop = start;

    for (let count = 1; ; count++) {
      const url = new URL(hop.url);
      chain.push(url);

      const cookie = jar.getCookieStringSync(url.toString());

      const response = await this.request(`${leg} hop ${count}`, {
        url: url.toString(),
        method: hop.method,
        data: hop.data,
        headers: cookie ? { ...hop.headers, cookie } : hop.headers,
        // Preserve redirect targets carrying the authorisation code.
        maxRedirects: 0,
        validateStatus: (status: number) => status < 400,
      });

      for (const raw of readSetCookie(response.headers)) {
        // A cookie this jar will not store is one nothing needed; a login that
        // then fails for want of it fails visibly.
        jar.setCookieSync(raw, url.toString(), { ignoreError: true });
      }

      const location: string | undefined = response.headers?.['location'];

      if (response.status < 300 || !location)
        return { chain, status: response.status, data: response.data };

      if (count === MAX_HOPS_PER_LEG)
        throw new Error(
          `${leg}: still redirecting after ${MAX_HOPS_PER_LEG} hops`,
        );

      // Resolved against the URL that issued it, so a relative `location`
      // works as well as an absolute one.
      const target = rewrite(new URL(location, url));

      hop =
        // 307 and 308 keep the method and the body; every other redirect turns
        // into the GET a browser would make.
        response.status === 307 || response.status === 308
          ? { ...hop, url: target.toString() }
          : { url: target.toString(), method: 'GET' };
    }
  }

  /**
   * The one place a request is logged and the one place it is given a
   * deadline, so a hop added later gets both by existing.
   */
  private async request(step: string, config: AxiosRequestConfig) {
    const target = describeTarget(config);

    try {
      const response = await firstValueFrom(
        this.axios.request({ timeout: STEP_TIMEOUT_MS, ...config }),
      );

      this.logger.debug(`${step}: ${target} -> ${response.status}`);

      return response;
    } catch (error) {
      const failure = `${step}: ${target} failed - ${describeFailure(error)}`;

      this.logger.error(failure);

      // Not the `AxiosError`, and not as its `cause`: it carries the request on
      // `config`, which on the password hop is the form body in the clear, and
      // whatever catches this is outside `lib/redact`'s reach.
      throw new Error(failure);
    }
  }
}
