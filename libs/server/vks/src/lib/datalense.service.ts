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

export type RawDatalenseReportRecord = {
  branch_name: string;

  /** ISO datetime, e.g. "2026-11-11T10:26:28" */
  created: string;

  /** Date, e.g. "2026-11-18" */
  date_of_session: string;

  /** Time range string, e.g. "09:10:00-2026-11-18 09:30:00" */
  time_of_session: string;

  booking_id: number;
  service_id: number;
  service: string;
  status: string;

  /** Количество дел (всегда 1?) */
  '08c6f1f0-ab82-11f1-a4a4-d7c5f6d19b70': number;

  applicant_type: string;
  last_name: string;
  first_name: string;
  middle_name: string;
  organization_name: string | null;
  representative_name: string | null;
  code: string;

  /** Запись произведена (всегда "Портал государственных и муниципальных услуг города Москвы") */
  'dc889b60-bc03-11f1-8b33-a55b7236d18a': string | null;

  /** Ресурс предварительной записи */
  'cc9eaeb0-c0ae-11f1-9f24-65ae57a6385e': string | null;

  phone: string;
  email: string;
  snils: string;
  ogrn: string | null;
  inn: string | null;
  ticket_number: string | null;

  /** Время вызова талона (всегда null?) */
  '2437e5d0-ab81-11f1-a4a4-d7c5f6d19b70': unknown | null;

  cancelled_by_user_at: string | null;
  cancelled_by_oiv_at: string | null;

  /** String containing "key=value, key=value" pairs */
  additional_fields: string;

  /**
   * Optional index signature for dynamic UUID-like custom fields.
   * Remove this if you want to allow only the exact keys above.
   */
  [key: string]: unknown;
};

@Injectable()
export class DatalenseService {
  private readonly logger = new Logger(DatalenseService.name);
  constructor(
    private readonly axios: HttpService,
    private readonly configService: ConfigService,
  ) {}

  // Запрос на авторизацию в DataLense
  public async signIn(): Promise<DatalenseSession> {
    const login = this.configService.get<string>('DATALENSE_LOGIN');
    const password = this.configService.get<string>('DATALENSE_PASSWORD');
    if (!login || !password) throw new Error('no master credentials provided');

    try {
      // Шаг 1: Получаем cookie для авторизации в DataLense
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

      // Шаг 2: Получаем CSRF-токен для последующих запросов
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

      // Возвращаем объект с cookie и csrf-токеном
      return { cookie, csrf };
    } catch (e) {
      this.logger.error('Failed to login to DataLense', e);
      return { cookie: null, csrf: null };
    }
  }

  // Запрос на получение отчета из DataLense
  public async getVksReport(
    q?: ReportRequest,
  ): Promise<RawDatalenseReportRecord[]> {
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
        id: 'z3tkrga997y4i', // ID отчета в DataLense (кажется статичен)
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

// Вспомогательная функция для трансформации данных отчета из DataLense в массив объектов RawDatalenseReportRecord
function transformDatalenseReport(data: any): RawDatalenseReportRecord[] {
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
