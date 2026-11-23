import { transformEmptyToNull } from './transformEmptyToNull';
import { RawDatalenseReportRecord } from '../datalense.service';

export function formatDatalenseClient(r: RawDatalenseReportRecord): any {
  return transformEmptyToNull({
    id: parseInt(
      (r?.['applicant_type'] === 'Физическое лицо'
        ? '1' + r?.['snils']?.match(/\d/g)?.join('') || ''
        : '2' + r?.['ogrn'] || '') || '0',
    ),
    type: r?.['applicant_type'],
    surname: r?.['last_name'],
    firstName: r?.['first_name'],
    lastName: r?.['middle_name'],
    orgName: r?.['organization_name'],
    snils: r?.['snils'],
    ogrn: r?.['ogrn'],
    inn: r?.['inn'],
  });
}
