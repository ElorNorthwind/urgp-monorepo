import { HttpService } from '@nestjs/axios';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '@urgp/server/database';
import { firstValueFrom, map } from 'rxjs';
import { generateSudirPoW } from './util/generateSudirPoW';
import { CookieJar } from 'tough-cookie';

import { parse, valid } from 'node-html-parser';
import { EdoAuthData } from './model/types';
import { LegService } from './leg.service';
import {
  SUO_AUTHORIZE_URL,
  hintSudirProvider,
  suoSessionCookie,
} from './config/suo';
import { Hop, Leg, findParam, lastUrl } from './util/leg';
import { isLoginPage, readLoginForm } from './util/loginPage';
import { safeUrl } from './util/redact';

type Rewrite = (target: URL) => URL;

/** What EDO accepts on a later request: a query parameter and a cookie header. */
export interface EdoExternalSession {
  DNSID: string;
  cookie: string;
}

/** What SUO accepts on a later request: the gateway's session cookie. */
export interface SuoExternalSession {
  cookie: string;
}

@Injectable()
export class SudirService {
  constructor(
    private readonly dbServise: DatabaseService,
    private readonly configService: ConfigService,
    private readonly axios: HttpService,
    private readonly leg: LegService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  public async generateSudirPoW(input: string): Promise<string> {
    return generateSudirPoW(input);
  }
  public async loginEdo(login: string, password: string): Promise<EdoAuthData> {
    const cachedData: EdoAuthData | undefined = await this.cacheManager.get(
      `edo-session-${login}-${password}`,
    );
    if (cachedData) {
      return cachedData;
    }
    const cacheTtlMinutes =
      parseInt(this.configService.get<string>('EDO_SESSION_TTL') || '5') || 5;

    const firstUrl = await firstValueFrom(
      this.axios
        .request({
          url: 'https://mosedo.mos.ru/auth.php?DNSID=openid&openid',
          method: 'GET',
          maxRedirects: 0,
          validateStatus: (status: number) => [200, 302, 303].includes(status),
        })
        .pipe(map((response) => response?.headers?.['location'])),
    );

    const { 'set-cookie': cookies, location: secondLocation } =
      await firstValueFrom(
        this.axios
          .request({
            url: firstUrl,
            method: 'GET',
            maxRedirects: 0,
            validateStatus: (status: number) =>
              [200, 302, 303].includes(status),
          })
          .pipe(map((response) => response?.headers)),
      );

    const { data, headers } = await firstValueFrom(
      this.axios.request({
        baseURL: 'https://sudir.mos.ru',
        url: secondLocation,
        headers: { cookie: cookies },
        method: 'GET',
        maxRedirects: 0,
        validateStatus: (status: number) => [200, 302, 303].includes(status),
      }),
    );

    Logger.debug(data);

    // Невалидный HTML (невозможно распарсить в принципе)
    // if (!valid(data))
    //   throw new HttpException('Invalid document HTML', HttpStatus.BAD_REQUEST);

    // const body = parse(data);

    // const powTask = body?.getElementById('pow')?.getAttribute('value');

    const formData = new URLSearchParams();
    // formData.append('proofOfWork', await this.generateSudirPoW(powTask || ''));
    formData.append('isDelayed', 'false');
    formData.append('login', login);
    formData.append('password', password);
    formData.append('bfp', 'bd011dddb4109fbc788a59def5283fd8');

    const thirdLocation = await firstValueFrom(
      this.axios
        .request({
          baseURL: 'https://sudir.mos.ru',
          url: '/blitz/login/methods/password',
          method: 'POST',
          data: formData,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            cookie: cookies,
          },
          maxRedirects: 0,
          validateStatus: (status: number) => [200, 302, 303].includes(status),
        })
        .pipe(map((response) => response?.headers?.['location'])),
    );

    // Logger.debug(formData);

    if (!thirdLocation)
      throw new UnauthorizedException(
        'Не удалось войти в СЭДО (проверьте логин и пароль)',
      );

    const DNSID = thirdLocation.match(/DNSID=([a-zA-Z\d\-\_]*)/)[1];
    const code = thirdLocation.match(/code=([a-zA-Z\d\-\_]*)/)[1];
    const state = thirdLocation.match(/state=([a-zA-Z\d]*)/)[1];

    // Logger.debug(`DNSID: ${DNSID} code: ${code} state: ${state}`);

    const backToEdo = await firstValueFrom(
      this.axios
        .request({
          baseURL: 'https://mosedo.mos.ru',
          url: `auth.php?DNSID=${DNSID}&keep_session=1&code=${code}&state=${state}`,
          method: 'GET',
          maxRedirects: 0,
          validateStatus: (status: number) => [200, 302, 303].includes(status),
        })
        .pipe(map((response) => response?.headers)),
    );

    const backToEdo2 = await firstValueFrom(
      this.axios
        .request({
          url: backToEdo?.['location'],
          method: 'GET',
          maxRedirects: 0,
          validateStatus: (status: number) => [200, 302, 303].includes(status),
        })
        .pipe(map((response) => response?.headers)),
    );
    const authCookie = backToEdo2?.['set-cookie']?.find((s) =>
      s.startsWith('auth_token_s_'),
    );

    const authCode =
      authCookie?.match(/(auth_token_s_[a-zA-Z\d\%\=\-\_]*);/)?.[1] || null;

    if (!authCode || !DNSID || DNSID === '')
      throw new UnauthorizedException(
        'Не удалось войти в СЭДО (проверьте логин и пароль)',
      );

    await this.cacheManager.set(
      `edo-session-${login}-${password}`,
      {
        DNSID,
        authCode,
      },
      60 * 1000 * cacheTtlMinutes, // Cache for 5 minutes
    );
    return {
      DNSID,
      authCode,
    };
  }

  async loginUserEdo(userId: number) {
    const credentials =
      await this.dbServise.db.sudir.getUserCredentials(userId);
    if (!credentials) {
      throw new BadRequestException(
        `Пользователь с id ${userId} не найден в БД`,
      );
    }
    if (!credentials.login || !credentials.password) {
      throw new BadRequestException(
        `Логин и пароль пользователя c id ${userId} не внесены в БД`,
      );
    }
    // Logger.debug(credentials);
    return this.loginEdo(credentials.login, credentials.password);
  }

  async loginEdoByEdoId(edoUserId: number) {
    const credentials =
      await this.dbServise.db.sudir.getUserCredentialsByEdoId(edoUserId);
    if (!credentials) {
      throw new BadRequestException(
        `Пользователь с edo_id ${edoUserId} не найден в БД`,
      );
    }
    if (!credentials.login || !credentials.password) {
      throw new BadRequestException(
        `Логин и пароль пользователя c edo_id ${edoUserId} не внесены в БД`,
      );
    }
    // Logger.debug(credentials);
    return this.loginEdo(credentials.login, credentials.password);
  }

  async loginMasterEdo() {
    const masterUserId =
      parseInt(this.configService.get<string>('EDO_MASTER_USER_ID') || '22') ||
      22;
    return this.loginUserEdo(masterUserId);
  }

  async loginEdoOrMasterUser(edoUserId?: number | null) {
    if (edoUserId) {
      return this.loginEdoByEdoId(edoUserId);
    } else {
      return this.loginMasterEdo();
    }
  }

  public async loginSuo(
    login: string,
    password: string,
  ): Promise<SuoExternalSession> {
    const jar = new CookieJar();

    await this.signIn(
      jar,
      { url: SUO_AUTHORIZE_URL, method: 'GET' },
      { first: hintSudirProvider },
      'СУО',
      login,
      password,
    );

    const cookie = suoSessionCookie(jar);

    // Not a wrong password: that was accepted a hop ago.
    if (!cookie)
      throw new Error(
        'SUO accepted the authorisation code without opening a session (cookie missing)',
      );

    return { cookie };
  }

  /**
   * The part of a Sudir login that does not depend on the system being signed
   * in to: follow the first leg to Sudir's login page, post its form, and
   * require an authorisation code. Returns the finished second leg; reading
   * anything system-specific out of it is the caller's job.
   */
  private async signIn(
    jar: CookieJar,
    start: Hop,
    rewrite: { first?: Rewrite; second?: Rewrite },
    system: string,
    login: string,
    password: string,
  ): Promise<Leg> {
    const arrival = await this.leg.follow(
      jar,
      'Sudir login page',
      start,
      rewrite.first,
    );

    const form = readLoginForm(arrival.data, lastUrl(arrival));

    form.fields.set(form.loginField, login);
    form.fields.set(form.passwordField, password);

    const submitted = await this.leg.follow(
      jar,
      'Sudir password',
      {
        url: form.action,
        method: 'POST',
        data: form.fields,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      },
      rewrite.second,
    );

    // A refusal is "no authorisation code arrived", which a refusal that
    // redirects also looks like — not "no `location` header".
    if (!findParam(submitted, 'code')) {
      if (isLoginPage(submitted.data))
        throw new UnauthorizedException(
          `Не удалось войти в ${system} (проверьте логин и пароль)`,
        );

      // An unrecognised response is an upstream failure, not a bad password.
      throw new Error(
        `Sudir answered the password with a page this flow does not recognise (${safeUrl(lastUrl(submitted))} HTTP ${submitted.status})`,
      );
    }

    return submitted;
  }

  public async loginMasterSuo(): Promise<SuoExternalSession> {
    const login = this.configService.get<string>('EMAIL_USER');
    const password = this.configService.get<string>('EMAIL_PASSWORD');

    if (!login || !password) throw new Error('no master credentials provided');
    return this.loginSuo(login, password);
  }
}
