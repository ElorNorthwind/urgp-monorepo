import { BookingRecord, RawBookingRecord } from '@urgp/shared/entities';
import {
  booringReportAdditionalFields,
  getAdditionalField,
} from './getAdditionalField';
import { transformEmptyToNull } from './transformEmptyToNull';
import { RawDatalenseReportRecord } from '../datalense.service';

export function formatDatalenseRecord(
  r: RawDatalenseReportRecord,
): BookingRecord {
  return transformEmptyToNull({
    org: r?.['branch_name'],
    date: r?.['date_of_session'],
    time: r?.['time_of_session']?.replace(/-\d{4}-\d{2}-\d{2}\s+/, '-'), // 10:00:00-2026-11-18 10:20:00 >>> 10:00:00-10:20:00
    serviceId: r?.['service_id'],
    serviceName: r?.['service'],

    status: r?.['status'],
    caseCount: r?.['08c6f1f0-ab82-11f1-a4a4-d7c5f6d19b70'],

    bookingId: r?.['booking_id'],
    bookingDate: r?.['created'],
    bookingCode: r?.['code'],
    bookingSource: r?.['dc889b60-bc03-11f1-8b33-a55b7236d18a'],
    bookingResource: r?.['cc9eaeb0-c0ae-11f1-9f24-65ae57a6385e'],

    tiketNum: r?.['ticket_number'],
    tiketCallTime: r?.['2437e5d0-ab81-11f1-a4a4-d7c5f6d19b70'],
    tiketCancelUserTime: r?.['cancelled_by_user_at'],
    tiketCancelOivTime: r?.['cancelled_by_oiv_at'],
    // tiketAdditionalFields: r?.['Дополнительные поля'],

    deputyFio: r?.['representative_name'],
    phone: r?.['phone'],
    email: r?.['email'],

    ...Object.keys(booringReportAdditionalFields).reduce((obj, key) => {
      return {
        ...obj,
        [key]: getAdditionalField(
          r?.['additional_fields'],
          key as keyof typeof booringReportAdditionalFields,
          'datalense',
        ),
      };
    }, {}),

    clientId: parseInt(
      (r?.['applicant_type'] === 'Физическое лицо'
        ? '1' + r?.['snils']?.match(/\d/g)?.join('') || ''
        : '2' + r?.['ogrn'] || '') || '0',
    ),
  }) as BookingRecord;
}

//  {
//         "branch_name": "Департамент городского имущества города Москвы",
//         "created": "2026-11-11T10:09:25",
//         "date_of_session": "2026-11-18",
//         "time_of_session": "12:30:00-2026-11-18 12:50:00",
//         "booking_id": 17255194,
//         "service_id": 1065,
//         "service": "Онлайн-консультация по вопросам: «Предварительное согласование предоставления земельного участка», «Перераспределение земель и (или) земельных участков, находящихся в государственной или муниципальной собственности, и земельных участков, находящихся в частной собственности», «Изменение разрешенного использования земельного участка»",
//         "status": "обслужен",
//         "08c6f1f0-ab82-11f1-a4a4-d7c5f6d19b70": 1,
//         "applicant_type": "Юридическое лицо",
//         "last_name": null,
//         "first_name": null,
//         "middle_name": null,
//         "organization_name": "ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ УЧРЕЖДЕНИЕ КУЛЬТУРЫ \"РОССИЙСКАЯ ГОСУДАРСТВЕННАЯ БИБЛИОТЕКА ДЛЯ МОЛОДЕЖИ\"",
//         "representative_name": "",
//         "code": "0539-2965645",
//         "dc889b60-bc03-11f1-8b33-a55b7236d18a": "Портал государственных и муниципальных услуг города Москвы",
//         "cc9eaeb0-c0ae-11f1-9f24-65ae57a6385e": "Онлайн консультации Управления по формированию земельных участков",
//         "phone": "(499) 670-80-01",
//         "email": "info@rgub.ru",
//         "snils": null,
//         "ogrn": "1027700104497",
//         "inn": "7718109462",
//         "ticket_number": null,
//         "2437e5d0-ab81-11f1-a4a4-d7c5f6d19b70": null,
//         "cancelled_by_user_at": null,
//         "cancelled_by_oiv_at": null,
//         "additional_fields": "ФИО участника=Зайцева Елена Юрьевна, Ссылка оператора=http://conference.mos.ru/s01-eb5c88f2-57eb-4ff2-925f-7687e66ee280"
//     },
