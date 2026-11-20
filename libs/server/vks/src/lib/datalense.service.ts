import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DgiAnalyticsService } from '@urgp/server/dgi-analytics';
import { AxiosRequestConfig } from 'axios';
import { endOfTomorrow, format, parse, subDays } from 'date-fns';
import { firstValueFrom, map } from 'rxjs';

export interface DatalenseSession {
  cookie: string | null;
  csrf: string | null;
}

export interface ReportRequest {
  dateFrom?: string;
  dateTo?: string;
}

@Injectable()
export class DatalenseService {
  private readonly logger = new Logger(DatalenseService.name);
  constructor(
    private readonly dgiAnalytics: DgiAnalyticsService,
    private readonly axios: HttpService,
    private readonly configService: ConfigService,
  ) {}

  public async signIn(): Promise<DatalenseSession> {
    const login = this.configService.get<string>('DATALENSE_LOGIN');
    const password = this.configService.get<string>('DATALENSE_PASSWORD');
    if (!login || !password) throw new Error('no master credentials provided');
    try {
      const cookieConfig: AxiosRequestConfig = {
        baseURL: 'https://datamfc.mos.ru/',
        method: 'post',
        url: `/gateway/auth/auth/signin`,
        data: { login, password },
      };

      const cookieHeaders = await firstValueFrom(
        this.axios
          .request(cookieConfig)
          .pipe(map((response) => response?.headers)),
      );

      const cookie = cookieHeaders?.['set-cookie']?.join('; ');

      const csrfCongig: AxiosRequestConfig = {
        baseURL: 'https://datamfc.mos.ru/',
        method: 'get',
        url: ``,
        headers: {
          cookie,
        },
      };

      const csfrHeaders = await firstValueFrom(
        this.axios
          .request(csrfCongig)
          .pipe(map((response) => response?.headers)),
      );

      const csfrCookie =
        csfrHeaders?.['set-cookie']?.find((str: string) =>
          str.startsWith('CSRF-TOKEN='),
        ) || '';

      const csrf = (
        /^CSRF\-TOKEN\=(.*?)\;/.exec(csfrCookie)?.[1] || ''
      )?.replace('%3A', ':');

      if (!cookie || !csrf) throw new Error('Failed to login to Datalense');

      return { cookie, csrf };
    } catch (e) {
      this.logger.error('Failed to login to DataLense', e);
      return { cookie: null, csrf: null };
    }
  }

  public async getVksReport(q?: ReportRequest): Promise<any> {
    const dateFrom = format(
      q?.dateFrom
        ? parse(q?.dateFrom, 'dd.MM.yyyy', subDays(new Date(), 2))
        : subDays(new Date(), 2),
      'yyyy-MM-dd',
    );
    const dateTo = format(
      q?.dateTo
        ? parse(q?.dateTo, 'dd.MM.yyyy', endOfTomorrow())
        : endOfTomorrow(),
      'yyyy-MM-dd',
    );

    const { cookie, csrf } = await this.signIn();
    if (!cookie || !csrf)
      throw new Error('Faled to create DataLense session...');

    const reportConfig: AxiosRequestConfig = {
      baseURL: 'https://datamfc.mos.ru/',
      method: 'post',
      url: `/api/run`,
      headers: {
        cookie,
        'X-CSRF-Token': csrf,
      },
      data: {
        id: 'z3tkrga997y4i', // I smell trouble...
        params: {
          prebooking_resource: '',
          'a881afe0-adea-11f1-951a-adc325ece221': '',
          // branch_name: [
          //   '^ ^ ^ ^ ^ ^ ^ ^ ^ ^ ^  ^ ^ ^ ^ ^ ^ ^ ^ ^ ^  ^ ^ ^ ^ ^ ^ ^ ^ ^  ^ ^ ^ ^ ^ ^  ^ ^ ^ ^ ^ ^ ',
          // ],
          branch_name: ['Департамент городского имущества города Москвы'],
          branch_org: '',
          branch_ao: '',
          date_of_session: `__interval_${dateFrom}T00:00:00.000Z_${dateTo}T23:59:59.999Z`,
          created: '',
        },
        responseOptions: { includeConfig: false, includeLogs: false },
        workbookId: 'ae4v19gnsi26t',
      },
    };

    const reportData = await firstValueFrom(
      this.axios
        .request(reportConfig)
        .pipe(map((response) => response?.data?.data)),
    );

    return transformDatalenseReport(reportData);
  }
}

function transformDatalenseReport(
  data: any,
): Record<string, string | number>[] {
  return data?.rows?.map((row: any) => {
    return row?.cells?.reduce(
      (
        acc: Record<string, string | number>,
        cur: { fieldId: string; value: string | number },
      ) => ({ ...acc, [cur?.fieldId]: cur?.value }),
      {},
    );
  });
}
