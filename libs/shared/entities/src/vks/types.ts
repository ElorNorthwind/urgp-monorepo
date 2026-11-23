import { z } from 'zod';
import {
  VksDgiSurveyConsultationTypeValues,
  VksDgiSurveyInfoSourceValues,
  VksDgiSurveyMoodValues,
  VksDgiSurveyProblemValues,
  VksDgiSurveyQuestionRelevanceValues,
  VksDgiSurveyQuestionTypeValues,
} from './config';

export type AnketologSurveyResponse = {
  id: number;
  survey_id: number;
  revision_id: number;
  start_date: number;
  finish_date: number;
  status: string;
  ip_hash: string;
  ua_hash: string;
  respondent: null;
  collector: {
    swagger_type: 'SurveyExtralinkCollector';
    extralink_id: number;
    type: string;
    name: string;
    extralink_title: string;
    extralink_url: string;
    extralink_url_tiny: string;
    is_unique: boolean;
    params: unknown[];
  };
  additional_params: unknown[];
  answer: Array<{
    question_id: number;
    question_type: 'free' | 'select' | 'multiselect' | 'date';
    question_name: string;
    question_answer:
      | {
          swagger_type: 'SurveyReportDetailTextAnswer';
          answer: { answer_text: string };
          answer_unable: boolean;
        }
      | {
          swagger_type: 'SurveyReportDetailScaleAnswer';
          answer: {
            ranges: Array<{
              range_id: number;
              options: Array<{
                option_id: number;
                option_name?: string;
                answer_value: boolean;
              }>;
            }>;
          };
          answer_unable: boolean;
        }
      | {
          swagger_type:
            | 'SurveyReportDetailSelectAnswer'
            | 'SurveyReportDetailMultiselectAnswer';
          answer: {
            options: Array<{
              option_id: number;
              option_name?: string;
              option_point?: number;
              answer_value: boolean;
              answer_text?: string | null;
            }>;
          };
          answer_unable: boolean;
        };
  }>;
};

export type RawBookingRecord = {
  '№': number;
  Отделение: string;
  'Дата и время создания брони': string;
  'Дата записи': string;
  'Время записи': string;
  Услуга: string;
  Статус: string;
  'Количество дел': string;
  'Тип заявителя': string;
  'Фамилия заявителя': string;
  'Имя заявителя': string;
  'Отчество заявителя': string;
  'Название организации(для юридических лиц)': string;
  'ФИО представителя': string;
  'Код бронирования': string;
  'Запись произведена': string;
  'Ресурс предварительной записи': string;
  'Телефон заявителя/представителя': string;
  'Адрес электронной почты заявителя/представителя': string;
  'СНИЛС заявителя': string;
  'ОГРН (ю.л.)': string;
  'ИНН (ю.л.)': string;
  'Номер талона': string;
  'Время вызова талона': string;
  'Время отмены записи пользователем': string;
  'Время отмены записи ОИВ': string;
  'Дополнительные поля': string;
  booking_id: string;
  'id услуги': string;
};

export const bookingClientSchema = z.object({
  id: z.number().positive().int(),
  type: z.enum(['Физическое лицо', 'Юридическое лицо']),
  Surname: z.string().nullable(),
  FirstName: z.string().nullable(),
  LastName: z.string().nullable(),
  OrgName: z.string().nullable(),
  snils: z
    .string()
    .regex(/^\d{3}-\d{3}-\d{3} \d{2}$/, 'Неверный формат СНИЛС')
    .nullable(),
  ogrn: z.string().regex(/^\d+$/, 'Неверный формат ОГРН').nullable(),
  inn: z.string().regex(/^\d+$/, 'Неверный формат ИНН').nullable(),
});
export type BookingClient = z.infer<typeof bookingClientSchema>;

const bookingRecordSchema = z.object({
  org: z.string(),
  date: z
    .string()
    .regex(/^\d{2}\.\d{2}\.\d{4}$/, 'Неверный формат даты (DD.MM.YYYY)'),
  time: z
    .string()
    .regex(
      /^\d{2}:\d{2}:\d{2}-\d{2}:\d{2}:\d{2}$/,
      'Неверный формат времени (HH:MM:SS-HH:MM:SS)',
    ),
  serviceId: z.number().int(),
  serviceName: z.string(),
  status: z.string(),
  caseCount: z.number().int().nonnegative().default(0),
  bookingId: z.number().int().nonnegative(),
  bookingDate: z
    .string()
    .regex(
      /^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$/,
      'Неверный формат даты и времени',
    ),
  bookingCode: z.string(),
  bookingSource: z.string().nullable(),
  bookingResource: z.string().nullable(),

  deputyFio: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  tiketNum: z.string().nullable(),
  tiketCallTime: z.string().nullable(),
  tiketCancelUserTime: z.string().nullable(),
  tiketCancelOivTime: z.string().nullable(),

  problemAudio: z.string().nullable(),
  problemVideo: z.string().nullable(),
  problemConnection: z.string().nullable(),
  problemTech: z.string().nullable(),
  vksSearchSpeed: z.string().nullable(),
  onlineGrade: z.string().nullable(),
  onlineGradeComment: z.string().nullable(),
  operatorLink: z.string().url('Invalid URL format').nullable(),
  participantFio: z.string().nullable(),
  problemSummary: z.string().nullable(),
  address: z.string().nullable(),
  contractNumber: z.string().nullable(),
  letterNumber: z.string().nullable(),
  flsNumber: z.string().nullable(),

  clientId: z.number().int().nonnegative(),
});
export type BookingRecord = z.infer<typeof bookingRecordSchema>;

const surveyResponseSchema = z.object({
  id: z.number(),
  surveyId: z.number(),
  date: z.string().regex(/^\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}:\d{2}$/),
  status: z.string().length(1),
  bookingCode: z.string().regex(/^\d{4}-\d{7}$/),
  extralinkId: z.number(),
  extralinkUrl: z.string().url(),
});

const operatorSurveyFields = z.object({
  operatorFio: z.string().nullable(),
  consultationType: z.string().nullable(),
  isHousingQuestion: z.coerce.boolean().nullable(),
  isClient: z.coerce.boolean().nullable(),
  registrationAddress: z.string().nullable(),
  relationsToMoscow: z.string().nullable(),
  documentType: z.string().nullable(),
  documentDate: z.string().nullable(),
  documentNumber: z.string().nullable(),
  department: z.string().nullable(),
  questionSummary: z.string().nullable(),
  mood: z.string().nullable(),
  needsAnswer: z.coerce.boolean().nullable(),
  problems: z.array(z.string()),
  informationSource: z.string().nullable(),
  sentToYandex: z.coerce.boolean().nullable(),
});

const operatorSurveyResponseSchema = surveyResponseSchema.extend(
  operatorSurveyFields.shape,
);
export type OperatorSurveyResponse = z.infer<
  typeof operatorSurveyResponseSchema
>;

export const manualSurveyResponseSchema = operatorSurveyFields.extend({
  id: z.number(),
});

export type ManualSurveyResponse = z.infer<typeof manualSurveyResponseSchema>;

const clientSurveyResponseSchema = surveyResponseSchema.extend({
  operatorJoined: z.coerce.boolean().nullable(),
  consultationReceived: z.coerce.boolean().nullable(),
  operatorGrade: z.coerce.number().int().nonnegative().nullable(),
  commentPositive: z.string().nullable(),
  commentNegative: z.string().nullable(),
});
export type ClientSurveyResponse = z.infer<typeof clientSurveyResponseSchema>;

export const vksCaseSchema = z.object({
  id: z.coerce.number().int().nonnegative(),
  date: z.string().datetime(), // ISO 8601 date string
  time: z
    .string()
    .regex(
      /^\d{2}:\d{2}:\d{2}-\d{2}:\d{2}:\d{2}$/,
      'Неверный формат времени (HH:MM:SS-HH:MM:SS)',
    ),
  serviceId: z.coerce.number().int(),
  serviceName: z.string().nullable(),
  propertyType: z.string().nullable(),
  departmentId: z.coerce.number().int().nonnegative().nullable(),
  departmentName: z.string().nullable(),
  zamId: z.coerce.number().int().nonnegative(),
  zamName: z.string().nullable(),
  status: z.string(),
  bookingCode: z.string().nullable(),
  bookingSource: z.enum(['Онлайн', 'Календарь', 'Портал ГУ', 'Иной']),
  hasTechnicalProblems: z.boolean(),
  isTechnical: z.boolean(),
  gradeSource: z.enum(['survey', 'online', 'none']),
  grade: z.number().nullable(),
  gradeComment: z.string().nullable(),
  clientId: z.coerce.number().int().nonnegative(),
  clientFio: z.string().nullable(),
  clientType: z
    .enum([
      'Физическое лицо',
      'Индивидуальный предприниматель',
      'Юридическое лицо',
    ])
    .nullable(),
  operatorFio: z.string().nullable(),
  operatorLink: z.string().nullable(),
  operatorSurveyConsultationType: z.string(),
  operatorSurveySentToYandex: z.coerce.boolean().nullable(),
  serviceFullName: z.string().nullable(),

  operatorSurveyDate: z.string().datetime().nullable(), // ISO 8601 date string
  clientSurveyDate: z.string().datetime().nullable(), // ISO 8601 date string

  caseType: z.string(),
  consultCount: z.number().int().nonnegative(),
  firstConsultAt: z.string().datetime(),
});
export type VksCase = z.infer<typeof vksCaseSchema>;

export const vksCaseDetailsSchema = vksCaseSchema.extend({
  bookingId: z.coerce.number().int().nonnegative().nullable(),
  bookingDate: z.string().datetime().nullable(), // ISO 8601 date string
  bookingResource: z.string().nullable(),
  deputyFio: z.string().nullable(),
  participantFio: z.string().nullable(),
  orgName: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),

  problemAudio: z.string().nullable(),
  problemVideo: z.string().nullable(),
  problemConnection: z.string().nullable(),
  problemTech: z.string().nullable(),
  vksSearchSpeed: z.string().nullable(),
  operatorLink: z.string().nullable(),
  problemSummary: z.string().nullable(),
  privatizationAddress: z.string().nullable(),
  contractNumber: z.string().nullable(),
  letterNumber: z.string().nullable(),
  flsNumber: z.string().nullable(),

  operatorSurveyId: z.coerce.number().int().nonnegative().nullable(),
  operatorSurveyStatus: z.string().nullable(),
  operatorSurveyExtralinkId: z.coerce.number().int().nonnegative().nullable(),
  operatorSurveyExtralinkUrl: z.string().url().nullable(),

  operatorSurveyConsultationType: z.string(),
  operatorSurveyIsHousing: z.coerce.boolean().nullable(),
  operatorSurveyIsClient: z.coerce.boolean().nullable(),
  operatorSurveyAddress: z.string().nullable(),
  operatorSurveyRelation: z.string().nullable(),
  operatorSurveyDocType: z.string().nullable(),
  operatorSurveyDocDate: z.string().nullable(),
  operatorSurveyDocNum: z.string().nullable(),
  operatorSurveyDepartment: z.string().nullable(),
  operatorSurveySummary: z.string().nullable(),
  operatorSurveyMood: z.string().nullable(),
  operatorSurveyNeedsAnswer: z.coerce.boolean().nullable(),
  operatorSurveyProblems: z.array(z.string()).nullable(),
  operatorSurveyInfoSource: z.string().nullable(),

  clientSurveyId: z.coerce.number().int().nonnegative().nullable(),
  clientSurveyStatus: z.string().nullable(),
  clientSurveyExtralinkId: z.coerce.number().int().nonnegative().nullable(),
  clientSurveyExtralinkUrl: z.string().url().nullable(),
  clientSurveyJoined: z.coerce.boolean().nullable(),
  clientSurveyConsultationReceived: z.coerce.boolean().nullable(),

  serviceFullName: z.string().nullable(),
  departmentFullName: z.string().nullable(),
  zamFullName: z.string().nullable(),

  consultationDuration: z.number().int().nonnegative().nullable(),
  waitDuration: z.number().int().nonnegative().nullable(),
  holdDuration: z.number().int().nonnegative().nullable(),
  operatorSurveyQuestionType: z.string().nullable(),
  teletribeDisconnectDetails: z.string().nullable(),
  teletribeDisconnectInitiator: z.string().nullable(),
  teletribeSoundLink: z.string().nullable(),
});
export type VksCaseDetails = z.infer<typeof vksCaseDetailsSchema>;

export type vksUpdateQueryReturnValue = {
  qms: { clients: number; records: number };
  datalense: { clients: number; records: number };
  operator: { found: number; updated: number };
  client: { found: number; updated: number };
};

export const vksTimelinePointSchema = z.object({
  year: z.number().int().nonnegative(),
  month: z.number().int().nonnegative(),
  period: z.string(),
  housing: z.number().int().nonnegative(),
  nonHousing: z.number().int().nonnegative(),
});
export type VksTimelinePoint = z.infer<typeof vksTimelinePointSchema>;

export const vksStatusStatSchema = z.object({
  status: z.string(),
  count: z.number().int().nonnegative(),
});
export type VksStatusStat = z.infer<typeof vksStatusStatSchema>;

const vksStatSchema = z.object({
  total: z.number().int().nonnegative(),
  slotsTotal: z.number().int().nonnegative(),
  slotsUsed: z.number().int().nonnegative(),
  slotsReserved: z.number().int().nonnegative(),
  slotsAvailable: z.number().int().nonnegative(),
  surveyed: z.number().int().nonnegative(),
  unsurveyed: z.number().int().nonnegative(),
  surveyPercent: z.number().nonnegative(),
  graded: z.number().int().nonnegative(),
  ungraded: z.number().int().nonnegative(),
  grade: z.number().nonnegative(),
  gradedPercent: z.number().nonnegative(),
});

export const vksDepartmentStatSchema = vksStatSchema.extend({
  id: z.number().int().nonnegative(),
  department: z.string(),
});
export type VksDepartmentStat = z.infer<typeof vksDepartmentStatSchema>;

const vksDailySlotStatsSchema = z.object({
  weekday: z.string(),
  hour: z.string(),
  slotsUsed: z.number().int().nonnegative(),
  slotsReserved: z.number().int().nonnegative(),
  slotsAvaliable: z.number().int().nonnegative(),
  slotsTotal: z.number().int().nonnegative(),
});
export type VksDailySlotStats = z.infer<typeof vksDailySlotStatsSchema>;

const vksUserStatsSchema = z.object({
  operator: z.string(),
  total: z.number().int().nonnegative(),
  g1: z.number().int().nonnegative(),
  g2: z.number().int().nonnegative(),
  g3: z.number().int().nonnegative(),
  g4: z.number().int().nonnegative(),
  g5: z.number().int().nonnegative(),
  graded: z.number().nonnegative(),
  grade: z.number().nonnegative(),
  wd: z.number().int().nonnegative(),
  load: z.number().nonnegative(),
});
export type VksUserStats = z.infer<typeof vksUserStatsSchema>;

export const vksServiceStatSchema = vksStatSchema.extend({
  service: z.string(),
  name: z.string(),
});
export type VksServiceStat = z.infer<typeof vksServiceStatSchema>;

export type RawTeletribeReport = {
  reportFile: string;
  reportName: string;
  columns: {
    ID: string;
    ENG_NAME: string;
    RUS_NAME: string;
    SORT_ORDER: string;
    EXCEL_TYPE: string;
    show: string;
  }[];
  rows: Array<
    RawTeletribeHotlineRecord | RawTeletribeScoreRecord | Record<string, string>
  >;
  countAllRows: number;
  debug: null | any;
  idReport: number;
};

export type RawTeletribeHotlineRecord = {
  SESSION_ID: string; // ID звонка
  ABONENT: string; // АОН
  LINE_CALL: string; // Откуда поступил звоно
  CALL_DATE: string; // Дата поступления звонка в КЦ
  CALL_TIME: string; // Время поступления звонка в КЦ
  SPEAKINGTIME_OP: string; // Длительность разговора, сек
  WAITTIME: string; // Длительность ожидания в очереди, сек
  CNT_HOLD_ALL: string; // Кол-во постановок на HOLD
  HOLD_TIME: string; // Общее время HOLD, сек
  USER_LOGIN: string; // Логин оператора
  OPERATOR_FIO: string; // ФИО оператора
  KAK_OBRASCHATSYA: string; // Имя
  TEMATICA: string; // Тема вопроса
  KLIENT: string; // Клиент
  ADRES_REGISTRACII: string; // Адрес регистрации по м/ж
  OTNOSHENIYA_S_MOSKVOY: string; // Отношения с Москвой (№ учетного дела/договора
  KAKOY_DOCUMENT: string; // По содержанию какого документа вопрос
  DATA_DOCUMENTA: string; // Дата документа
  NOMER_DOCUMENTA: string; // Номер документа
  UPRAVLENIE: string; // Управление
  OTKUDA_UZNALI: string; // Откуда узнали о Горячей Линии ДГИ
  OPISANIE_VOPROSA: string; // Описание вопроса
  HARAKTER_VOPROSA: string; // Характер вопроса
  PERS_DANNYE: string; // Вопрос требует разглашения персональных данных
  VOPROS_NE_V_KOMPETENCII: string; // Вопрос не в компетенции
  OTPRAVLEN_NA_YANDEX: string; // Отправлен на Яндекс
  OBRATNIY_ZVONOK: string; // Обратный звонок
  DOSROCHNOE_PREKRASCHENIE: string; // Наличие причин для досрочного прекращения разговора
  ESLI_DA: string; // Если ответ да
  UCHASTNIK_SVO: string; // Участник СВО
  CHLEN_SEMYI_SVO: string; // Член семьи участника СВО
  FLG_CALL_DISCONNECTION: string; // Инициатор разрыва звонка
  SOUND_UUID: string; // Прослушать
};

export type RawTeletribeScoreRecord = {
  CALL_DATE_TIME: string; // Дата и время звонка
  OPERATOR_FIO: string; // ФИО оператора
  USER_LOGIN: string; // Логин оператора
  AON: string; // АОН
  RATING_1_QUESTION: string; // Вопрос 1
  TEXT_2_QUESTION: string; // Сообщение для контроля качества
  SESSION_ID: string; // ID звонка
  SOUND: string; // Прослушать
};

export const teletribeRecordSchema = z.object({
  case_type: z.literal('ГЛ').default('ГЛ'),
  booking_source: z.literal('Горячая линия').default('Горячая линия'),
  booking_resource: z
    .literal('Консультация по ГЛ (Teletribe)')
    .default('Консультация по ГЛ (Teletribe)'),
  status: z.string(),
  service_id: z.number().int(),
  operator_survey_consultation_type: z
    .literal('По телефону')
    .default('По телефону'),

  booking_code: z.string(),
  phone: z.string(),
  teletribe_dst: z.string().nullable(),
  date: z.string().nullable(),
  time: z.string().nullable(),
  consultation_duration: z.number().int().nonnegative().nullable(),
  wait_duration: z.number().int().nonnegative().nullable(),
  hold_count: z.number().int().nonnegative().nullable(),
  hold_duration: z.number().int().nonnegative().nullable(),
  teletribe_user_login: z.string().nullable(),
  operator_survey_fio: z.string().nullable(),

  problem_summary: z.string().nullable(),
  operator_survey_is_client: z.boolean().nullable(),
  operator_survey_address: z.string().nullable(),
  operator_survey_relation: z.string().nullable(),
  operator_survey_doc_type: z.string().nullable(),
  operator_survey_doc_date: z.string().nullable(),
  operator_survey_doc_num: z.string().nullable(),
  operator_survey_department: z.string().nullable(),

  operator_survey_info_source: z.string().nullable(),
  operator_survey_summary: z.string().nullable(),
  operator_survey_question_type: z.string().nullable(),
  operator_survey_sent_to_yandex: z.boolean().nullable(),
  teletribe_disconnect_details: z.string().nullable(),
  teletribe_disconnect_initiator: z.string().nullable(),
  teletribe_sound_link: z.string().nullable(),
  operator_survey_problems: z.array(z.string()).nullable(),
  client_id: z.number().int().nonnegative(),
});

export type TeletribeRecord = z.infer<typeof teletribeRecordSchema>;

export const teletribeScoreSchema = z.object({
  booking_code: z.string(),
  date: z.string(),
  online_grade: z.number().int().nonnegative().nullable(),
  online_grade_comment: z.string().nullable(),
});
export type TeletribeScore = z.infer<typeof teletribeScoreSchema>;

export const teletribeClientSchema = z.object({
  id: z.number().int().nonnegative(),
  surname: z.string(),
  type: z.literal('Телефонный звонок').default('Телефонный звонок'),
});
export type TeletribeClient = z.infer<typeof teletribeClientSchema>;

const vksSurveyUserSchema = z.object({
  id: z.coerce.number().int().nonnegative(),
  fio: z.string(),
});

const vksSurveyDocumentSchema = z.object({
  type: z.string().nullable(),
  number: z.string().nullable(),
  date: z.string().datetime().nullable(),
  notes: z.string().nullable(),
});

const dgiVksSurveyBasicSchema = z.object({
  // Заполнение анкеты
  filledAt: z.string().datetime().nullable().optional(), // наверное нет смысла это передавать с клиента
  filledBy: vksSurveyUserSchema.nullable().optional(), // наверное нет смысла это передавать с клиента
  // Редактирование анкеты
  updatedAt: z.string().datetime().nullable().optional(), // наверное нет смысла это передавать с клиента
  updatedBy: vksSurveyUserSchema.nullable().optional(), // наверное нет смысла это передавать с клиента
  // Проводивший консультация
  operator: vksSurveyUserSchema,
  type: z.enum(VksDgiSurveyConsultationTypeValues).nullable(),
  relevance: z.enum(VksDgiSurveyQuestionRelevanceValues).nullable(),
  department: z.string().nullable(), // TBD: добавить выгружаемый классификатор?
  questionType: z.enum(VksDgiSurveyQuestionTypeValues).nullable(),
  // questionClassificator: z.string().nullable(), // TBD: добавить выгружаемый классификатор?
  summary: z.string().nullable(),
  // isClient: z.coerce.boolean().nullable(),
  // clientType: z.string().nullable(),
  // clientNumber: z.string().nullable(),
  address: z.string().nullable(),
  docs: z.array(vksSurveyDocumentSchema).nullable(),
  mood: z.enum(VksDgiSurveyMoodValues).nullable(),
  needsAnswer: z.coerce.boolean().nullable(),
  problems: z.array(z.enum(VksDgiSurveyProblemValues)).nullable(),
  infoSource: z.enum(VksDgiSurveyInfoSourceValues).nullable(),
  sentToYandex: z.coerce.boolean().nullable(),
});

export const dgiVksSurveyHousingSchema = dgiVksSurveyBasicSchema.extend({
  questionClassificator: z.string().nullable(), // TBD: добавить выгружаемый классификатор?
  isClient: z.coerce.boolean().nullable(),
  clientType: z.string().nullable(),
  clientNumber: z.string().nullable(),
});
export type DgiVksSurveyHousing = z.infer<typeof dgiVksSurveyHousingSchema>;
