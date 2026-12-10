import { HttpService } from '@nestjs/axios';
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '@urgp/server/database';
import {
  AnketologQuery,
  BookingClient,
  ClientSurveyResponse,
  OperatorSurveyResponse,
  QmsQuery,
  RawBookingRecord,
  // UpdateDgiVksSurveyHousingForm,
  vksUpdateQueryReturnValue,
  VksCase,
  VksCasesQuery,
  VksCaseDetails,
  NestedClassificatorInfo,
  NestedClassificatorInfoString,
  VksTimelinePoint,
  VksDashbordPageSearch,
  VksDepartmentStat,
  VksServiceStat,
  VksStatusStat,
  VkaSetBooleanFlag,
  VksDailySlotStats,
  VksUserStats,
  UpdateStatus,
  UPDATE_STATES,
  ManualSurveyResponse,
} from '@urgp/shared/entities';
import { AxiosRequestConfig } from 'axios';
import { AnketologSurveyTypes } from 'libs/shared/entities/src/vks/config';
import {
  BehaviorSubject,
  Observable,
  concatMap,
  firstValueFrom,
  from,
  lastValueFrom,
  map,
  retry,
  tap,
} from 'rxjs';
import * as XLSX from 'xlsx';
import {
  ANKETOLOG_HTTP_OPTIONS,
  QMS_HTTP_OPTIONS,
  SUO3_HTTP_OPTIONS,
} from '../config/constants';
import { formatBookingClient } from './util/formatBookingClient';
import { formatBookingRecord } from './util/formatBookingRecord';
import { formatSurvey } from './util/fotmatSurvey';
import { Cron } from '@nestjs/schedule';
import { format, min, parse, startOfYesterday } from 'date-fns';
import { DgiAnalyticsService } from '@urgp/server/dgi-analytics';
import * as stream from 'stream';
import { SudirService } from 'libs/server/sudir/src/lib/sudir.service';
import {
  DatalenseService,
  RawDatalenseReportRecord,
} from './datalense.service';
import { formatDatalenseRecord } from './util/formatDalatenseRecord';
import { formatDatalenseClient } from './util/formatDatalenseClient';

@Injectable()
export class VksService implements OnModuleInit {
  private statusSubject = new BehaviorSubject<UpdateStatus>({
    name: 'vks',
    state: UPDATE_STATES['IDLE'],
    progress: 0,
    message: 'Загрузка статуса...',
  });
  private currentUpdatePromise: Promise<void> | null = null;

  constructor(
    private readonly dbServise: DatabaseService,
    private readonly dgiAnalytics: DgiAnalyticsService,
    private readonly axios: HttpService,
    private readonly configService: ConfigService,
    private readonly sudir: SudirService,
    private readonly datalense: DatalenseService,
  ) {}
  async onModuleInit() {
    try {
      const savedStatus = await this.dgiAnalytics.db.dm.getUpdateStatus('vks');
      if (savedStatus) {
        this.setUpdateStatus({
          ...savedStatus,
          name: 'vks',
          state: UPDATE_STATES['IDLE'],
          progress: 0,
          message: 'Сервер готов к запуску обновлений',
        });
      } else {
        this.setUpdateStatus({
          name: 'vks',
          state: UPDATE_STATES['IDLE'],
          progress: 0,
          message: 'Сервер готов к запуску обновлений',
        });
      }
    } catch (error) {
      Logger.error('Faled to load DM update status from DB: ', error);
      this.statusSubject.next({
        name: 'vks',
        state: UPDATE_STATES['IDLE'],
        progress: 0,
        message:
          'Не удалось получить статус из базы данных, загружен стандартный',
      });
    }
  }

  private async setUpdateStatus(status: UpdateStatus): Promise<void> {
    this.statusSubject.next(status);
    await this.dgiAnalytics.db.dm.setUpdateStatus(status);
  }

  getStatusStream(): Observable<UpdateStatus> {
    return this.statusSubject.asObservable();
  }

  getStatus(): UpdateStatus {
    return this.statusSubject.getValue();
  }

  async startUpdate(): Promise<void> {
    if (this.getStatus()?.state === 'running') {
      throw new ConflictException('Обновление уже выполняется');
    }

    await this.setUpdateStatus({
      ...this.getStatus(),
      name: 'vks',
      state: UPDATE_STATES['RUNNING'],
      progress: 0,
      message: 'Обновление запущено',
      startedAt: new Date(),
    });
    this.currentUpdatePromise = this.performUpdate();

    try {
      await this.currentUpdatePromise;
    } catch (error) {
      await this.setUpdateStatus({
        ...this.getStatus(),
        name: 'vks',
        state: UPDATE_STATES['FAILED'],
        progress: this.getStatus()?.progress || 0,
        message: 'При обновлении произошла ошибка',
      });
      throw error;
    } finally {
      this.currentUpdatePromise = null;
    }
  }

  private async performUpdate() {
    await this.setUpdateStatus({
      ...this.getStatus(),
      progress: 3,
      message: 'Обновляем данные опросов',
    });
    await this.updateSurveyData({
      dateFrom: format(startOfYesterday(), 'dd.MM.yyyy'),
      dateTo: format(new Date(), 'dd.MM.yyyy'),
    });

    this.statusSubject.next({
      ...this.getStatus(),
      progress: 98,
      message: 'Добавляем пустые слоты',
    });
    await this.addEmptyVksSlots({
      dateFrom: format(startOfYesterday(), 'dd.MM.yyyy'),
      dateTo: format(new Date(), 'dd.MM.yyyy'),
    });
    await this.setUpdateStatus({
      ...this.getStatus(),
      state: UPDATE_STATES['COMPLETED'],
      progress: 100,
      message: 'Обновление успешно завершено',
      completedAt: new Date(),
    });
  }

  public async getVksCases(
    q: VksCasesQuery,
    isAuthorized: boolean = false,
  ): Promise<VksCase[]> {
    return this.dgiAnalytics.db.vks.getVksCases(q, isAuthorized);
  }

  public async getVksCaseById(
    caseId: number,
    isAuthorized: boolean = false,
  ): Promise<VksCase | null> {
    return this.dgiAnalytics.db.vks.getVksCaseById(caseId, isAuthorized);
  }

  public async getVksCaseDetails(
    id: number,
    isAuthorized: boolean = false,
  ): Promise<VksCaseDetails> {
    return this.dgiAnalytics.db.vks.getVksCaseDetailes(id, isAuthorized);
  }

  private async getKnownServiceIds(): Promise<number[]> {
    return this.dgiAnalytics.db.vks.getKnownServiceIds();
  }

  public async setIsTechnical(q: VkaSetBooleanFlag): Promise<boolean | null> {
    return this.dgiAnalytics.db.vks.setIsTechnical(q);
  }

  public async setIsSentToYandex(
    q: VkaSetBooleanFlag,
  ): Promise<boolean | null> {
    return this.dgiAnalytics.db.vks.setIsSentToYandex(q);
  }

  private async insertNewService(id: number, fullName: string): Promise<null> {
    return this.dgiAnalytics.db.vks.insertNewService(id, fullName);
  }

  public async GetQmsReport(
    q: QmsQuery,
  ): Promise<{ clients: number; records: number }> {
    const authHeader = this.configService.get<string>('QMS_AUTH_HEADER');
    if (!authHeader) {
      throw new HttpException(
        'QMS auth data not found',
        HttpStatus.BAD_REQUEST,
      );
    }
    const reportTemplate =
      this.configService.get<string>('QMS_REPORT_TEMPLATE_ID') || 37;
    const dateRangeInputId =
      this.configService.get<string>('QMS_DATE_RANGE_INPUT_ID') || 226;
    const departmentInputId =
      this.configService.get<string>('QMS_DEPARTMENT_INPUT_ID') || 228;
    const departmentValue =
      this.configService.get<string>('QMS_DEPARTMENT_VALUE') ||
      '^Д^е^п^а^р^т^а^м^е^н^т ^г^о^р^о^д^с^к^о^г^о ^и^м^у^щ^е^с^т^в^а ^г^о^р^о^д^а ^М^о^с^к^в^ы';

    const reportId = await firstValueFrom(
      this.axios
        .request({
          ...QMS_HTTP_OPTIONS,
          method: 'post',
          url: '/create/' + reportTemplate,
          headers: {
            contentType: 'application/json',
            Authorization: authHeader,
          },
        })
        .pipe(
          retry(1),
          map((res) => res?.data?.data?.id),
        ),
    );

    Logger.log('Creating QMS report with id: ' + reportId);

    const saveSearchParamConfit: AxiosRequestConfig = {
      ...QMS_HTTP_OPTIONS,
      method: 'post',
      url: '/report/parameters/save',
      headers: { contentType: 'application/json', Authorization: authHeader },
    };

    const buildReportConfig: AxiosRequestConfig = {
      ...QMS_HTTP_OPTIONS,
      method: 'put',
      url: `/report/${reportId}/build/`,
      headers: { contentType: 'application/json', Authorization: authHeader },
    };

    const getReportXlsConfig: AxiosRequestConfig = {
      ...QMS_HTTP_OPTIONS,
      method: 'get',
      headers: { Authorization: authHeader },
      url: `/report/${reportId}/export/format/XLS/`,
      responseType: 'arraybuffer',
    };

    const dateRangeData = {
      id: reportId,
      inputId: dateRangeInputId,
      params: [
        { id: null, feature: 'first', value: q.dateFrom, customData: true },
        { id: null, feature: 'last', value: q.dateTo, customData: true },
      ],
    };

    const departmentData = {
      id: reportId,
      inputId: departmentInputId,
      params: [
        {
          id: '539',
          feature: null,
          value: departmentValue,
          customData: false,
        },
      ],
    };

    await lastValueFrom(
      from([
        { ...saveSearchParamConfit, data: dateRangeData },
        { ...saveSearchParamConfit, data: departmentData },
        { ...buildReportConfig, data: '' },
      ]).pipe(concatMap((config) => this.axios.request(config))),
    );

    const wb = await firstValueFrom(
      this.axios.request(getReportXlsConfig).pipe(
        retry(1),
        map((res) => XLSX.read(new Uint8Array(res?.data), { type: 'array' })),
      ),
    );

    const ws = wb?.Sheets?.[wb?.SheetNames?.[0]];

    const closeReport = await firstValueFrom(
      this.axios
        .request({
          ...QMS_HTTP_OPTIONS,
          method: 'delete',
          headers: {
            contentType: 'application/json',
            Authorization: authHeader,
          },
          url: `/session/close/${reportId}/`,
        })
        .pipe(retry(1)),
    );

    if (closeReport?.data?.status !== 'OK') {
      throw new HttpException(closeReport?.data?.error, HttpStatus.BAD_REQUEST);
    }

    const rawData: RawBookingRecord[] = XLSX.utils.sheet_to_json(ws, {
      range: 1,
    });

    const knownServiceIds = await this.getKnownServiceIds();

    const Clients = new Map<number, BookingClient>();
    const records = rawData
      .filter((r: RawBookingRecord) => r?.['Код бронирования']?.length > 1)
      .map(async (r: RawBookingRecord) => {
        if (!knownServiceIds.includes(parseInt(r?.['id услуги']))) {
          await this.insertNewService(
            parseInt(r?.['id услуги']),
            r?.['Услуга'],
          );
        }
        const formatted = formatBookingRecord(r);
        Clients.set(formatted.clientId, formatBookingClient(r));
        return formatted;
      });

    const clientsCount =
      Clients.size > 0
        ? await this.dgiAnalytics.db.vks.insertClients(
            Array.from(Clients.values()),
          )
        : 0;

    const recordCount =
      records?.length > 0
        ? await this.dgiAnalytics.db.vks.insertCases(await Promise.all(records))
        : 0;

    return { clients: clientsCount, records: recordCount };
  }

  public async UpdateManualSurveys(
    surveys: ManualSurveyResponse[],
  ): Promise<string> {
    try {
      this.dgiAnalytics.db.vks.updateManualSurveys(surveys);
      return 'Manual surveys updated successfully';
    } catch (error) {
      Logger.error('Error updating manual surveys: ', error);
      return 'Error updating manual surveys';
    }
  }

  public async GetAnketologSurvey(
    q: AnketologQuery,
  ): Promise<{ found: number; updated: number }> {
    const apiToken = this.configService.get<string>('ANKETOLOG_API_TOKEN');
    const isDev = this.configService.get<string>('NODE_ENV') === 'development';

    if (!apiToken) {
      throw new HttpException(
        'Anketolog api token not found',
        HttpStatus.BAD_REQUEST,
      );
    }

    const postSurveyCongig: AxiosRequestConfig = {
      ...ANKETOLOG_HTTP_OPTIONS,
      method: 'post',
      url: '/survey/report/detail',
      headers: { 'X-Anketolog-ApiKey': apiToken },
    };

    const surveyParams = {
      survey_id: q.surveyId,
      date_from: q.dateFrom,
      date_to: q.dateTo,
    };

    const data = await firstValueFrom(
      this.axios
        .request({
          ...postSurveyCongig,
          data: {
            survey_id: q.surveyId,
            date_from: q.dateFrom,
            date_to: q.dateTo,
          },
        })
        .pipe(
          retry(1),
          map((res) => res?.data),
        ),
    );

    const totalCount = data?.answer_count || 0;

    if (!totalCount || data?.answers?.length === 0) {
      return { found: 0, updated: 0 };
    }
    // Logger.debug(data?.answers?.[0]);

    let collectedCount = 0;
    let udatedCount = 0;
    let surveys = formatSurvey(data?.answers, q.surveyId) || [];

    do {
      collectedCount += data?.answers?.length || 0;
      udatedCount +=
        q.surveyId === AnketologSurveyTypes.operator
          ? (await this.dgiAnalytics.db.vks.updateOperatorSurveys(
              surveys as OperatorSurveyResponse[],
            )) || 0
          : (await this.dgiAnalytics.db.vks.updateClientSurveys(
              surveys as ClientSurveyResponse[],
            )) || 0;
      surveys = await firstValueFrom(
        this.axios
          .request({
            ...postSurveyCongig,
            data: { ...surveyParams, offset: collectedCount },
          })
          .pipe(
            retry(1),
            map((res) => formatSurvey(res?.data?.answers, q.surveyId) || []),
          ),
      );
      isDev &&
        Logger.warn(
          `totalCount: ${totalCount} collectedCount: ${collectedCount} udatedCount: ${udatedCount}`,
        );
    } while (collectedCount < totalCount);
    return { found: totalCount, updated: udatedCount };
  }

  public async updateSurveyData(
    q: QmsQuery,
  ): Promise<vksUpdateQueryReturnValue> {
    // this.statusSubject.next({
    //   ...this.getStatus(),
    //   progress: 5,
    //   message: 'Обновляем данные из QMS',
    // });
    let qms = { clients: 0, records: 0 };

    // try {
    //   Logger.debug('Обновляем данные из QMS');
    //   qms = await this.GetQmsReport({
    //     dateFrom: q.dateFrom,
    //     dateTo: q.dateTo,
    //   });
    // } catch (e) {
    //   Logger.error('Error updating QMS report', e);
    // }

    await this.setUpdateStatus({
      ...this.getStatus(),
      progress: 20,
      message: 'Обновляем данные из Datalense',
    });

    let datalense = { clients: 0, records: 0 };
    try {
      Logger.debug('Обновляем данные из datalense');
      datalense = await this.updateDatalenseReport({
        // dateFrom: format(startOfYesterday(), 'dd.MM.yyyy'),
        // dateTo: format(new Date(), 'dd.MM.yyyy'),
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
      });
    } catch (e) {
      Logger.error('Error updating Dalanese report', e);
    }

    this.statusSubject.next({
      ...this.getStatus(),
      progress: 30,
      message: 'Обновляем Анкеты оператора (анкетолог)',
    });
    let operator = { found: 0, updated: 0 };
    try {
      Logger.debug('Обновляем Анкеты оператора (анкетолог)');
      operator = await this.GetAnketologSurvey({
        surveyId: AnketologSurveyTypes.operator,
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
      });
    } catch (e) {
      Logger.error('Error updating Operator Anketolog report', e);
    }

    this.statusSubject.next({
      ...this.getStatus(),
      progress: 80,
      message: 'Обновляем Анкеты клиентов (анкетолог)',
    });
    let client = { found: 0, updated: 0 };
    Logger.debug('Обновляем Анкеты клиентов (анкетолог)');
    try {
      client = await this.GetAnketologSurvey({
        surveyId: AnketologSurveyTypes.client,
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
      });
    } catch (e) {
      Logger.error('Error updating Client Anketolog report', e);
    }
    return {
      qms,
      operator,
      client,
      datalense,
    };
  }

  public async addEmptyVksSlots(q: QmsQuery): Promise<null> {
    return this.dgiAnalytics.db.vks.setEmptySlots({
      dateFrom: q.dateFrom,
      dateTo: format(
        min([parse(q.dateTo, 'dd.MM.yyyy', new Date()), new Date()]),
        'dd.MM.yyyy',
      ),
    });
  }

  @Cron('0 45 7,11,17,19 * * *')
  public async cronUpdateSurveyData(forced: boolean = false) {
    const isDev = this.configService.get<string>('NODE_ENV') === 'development';
    if (isDev && !forced) return;
    await this.startUpdate();
  }

  public async ReadVksServiceTypeClassificator(): Promise<
    NestedClassificatorInfoString[]
  > {
    return this.dgiAnalytics.db.vks.getServiceTypeClassificator();
  }

  public async ReadVksDepartmentClassificator(): Promise<
    NestedClassificatorInfo[]
  > {
    return this.dgiAnalytics.db.vks.getDepartmentsClassificator();
  }

  public async ReadVksUsersClassificator(): Promise<NestedClassificatorInfo[]> {
    return this.dgiAnalytics.db.vks.getUserClassificator();
  }

  public async ReadVksStatusClassificator(): Promise<
    NestedClassificatorInfoString[]
  > {
    return this.dgiAnalytics.db.vks.getStatusClassificator();
  }

  public async ReadVksTimeline(
    departmentIds?: number[],
  ): Promise<VksTimelinePoint[]> {
    return this.dgiAnalytics.db.vks.getVksTimeline(departmentIds);
  }

  public async ReadVksStatusStats(
    q: VksDashbordPageSearch,
  ): Promise<VksStatusStat[]> {
    return this.dgiAnalytics.db.vks.getVksStatusStats(q);
  }

  public async ReadVksDepartmentStats(
    q: VksDashbordPageSearch,
  ): Promise<VksDepartmentStat[]> {
    return this.dgiAnalytics.db.vks.getVksDepartmentStats(q);
  }

  public async ReadVksDailySlotStats(
    q: VksDashbordPageSearch,
  ): Promise<VksDailySlotStats[]> {
    return this.dgiAnalytics.db.vks.getVksDailySlotStats(q);
  }

  public async ReadVksServiceStats(
    q: VksDashbordPageSearch,
  ): Promise<VksServiceStat[]> {
    return this.dgiAnalytics.db.vks.getVksServiceStats(q);
  }

  public async ReadVksUserStats(
    q: VksDashbordPageSearch,
  ): Promise<VksUserStats[]> {
    return this.dgiAnalytics.db.vks.getVksUserStats(q);
  }

  public async GetDmUpdateStatus(): Promise<UpdateStatus> {
    const baseUrl = `http://localhost:${this.configService.get<string>('DM_API_PORT') || '3001'}/dm-api`;
    return await firstValueFrom(
      this.axios.get(baseUrl + '/dm/update/status'),
    ).then((r) => r.data);
  }

  public async GetDmUpdateStream(): Promise<stream.Readable> {
    const baseUrl = `http://localhost:${this.configService.get<string>('DM_API_PORT') || '3001'}/dm-api`;

    const upstreamResponse = await lastValueFrom(
      this.axios.get(baseUrl + '/dm/update/stream', { responseType: 'stream' }),
    );

    // 3. Extract the readable stream from the upstream response
    return upstreamResponse.data as stream.Readable;
  }

  public async LaunchDmUpdate(): Promise<void> {
    const baseUrl = `http://localhost:${this.configService.get<string>('DM_API_PORT') || '3001'}/dm-api`;
    return await firstValueFrom(
      this.axios.post(baseUrl + '/dm/update/manual'),
    ).then((r) => r.data);
  }

  public async getSuo3Report(): Promise<any> {
    const { cookie } = await this.sudir.loginMasterSuo();
    if (!cookie) throw new Error('SUO3 master login failed');

    const testSuoConfig: AxiosRequestConfig = {
      ...SUO3_HTTP_OPTIONS,
      method: 'get',
      url: '/showcase-service/api/booking',
      headers: { contentType: 'application/json', cookie },
      params: {
        dateFrom: '19.11.2026',
        dateTo: '19.11.2026',
        page: 0,
        branchId: 409,
        size: 500,
      },
    };

    return await firstValueFrom(
      this.axios.request(testSuoConfig).pipe(retry(1)),
    ).then((r) => r.data);
  }

  public async updateDatalenseReport(
    q: QmsQuery,
  ): Promise<{ clients: number; records: number }> {
    const rawData: RawDatalenseReportRecord[] =
      await this.datalense.getVksReport(q);

    const knownServiceIds = await this.getKnownServiceIds();

    const Clients = new Map<number, BookingClient>();
    const records = rawData
      .filter((r: RawDatalenseReportRecord) => r?.['code']?.length > 1)
      .map(async (r: RawDatalenseReportRecord) => {
        if (!knownServiceIds.includes(r?.['service_id'])) {
          await this.insertNewService(r?.['service_id'], r?.['service']);
        }
        const formatted = formatDatalenseRecord(r);
        Clients.set(formatted.clientId, formatDatalenseClient(r));
        return formatted;
      });

    const clientsCount =
      Clients.size > 0
        ? await this.dgiAnalytics.db.vks.insertClients(
            Array.from(Clients.values()),
          )
        : 0;

    const recordCount =
      records?.length > 0
        ? await this.dgiAnalytics.db.vks.insertCases(await Promise.all(records))
        : 0;

    return { clients: clientsCount, records: recordCount };
  }
}
