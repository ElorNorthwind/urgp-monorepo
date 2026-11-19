import * as cheerio from 'cheerio';
import { safeUrl } from './redact';
import { generateSudirPoW } from './generateSudirPoW';

const SUDIR_PASSWORD_URL = 'https://sudir.mos.ru/blitz/login/methods/password';
const BROWSER_FINGERPRINT = 'bd011dddb4109fbc788a59def5283fd8';
const POW_TASK = /^\d+:\d+:/;

export interface LoginForm {
  action: string;
  fields: URLSearchParams;
  loginField: string;
  passwordField: string;
}

/**
 * Read the password form and solve its proof-of-work task.
 *
 * The password box identifies the form, and the form is whatever contains it —
 * not an `id`, not a class, not the first form on the page. Everything else
 * about the page is decoration Sudir is free to change.
 */
export function readLoginForm(html: unknown, pageUrl: URL): LoginForm {
  const $ = cheerio.load(typeof html === 'string' ? html : String(html));

  const password = $('input[type="password"]').first();
  const form = password.closest('form');

  if (password.length === 0 || form.length === 0)
    throw new Error(
      `No login form at ${safeUrl(pageUrl)} — Sudir's login page has changed shape`,
    );

  const fields = new URLSearchParams();

  form.find('input[name], select[name], textarea[name]').each((_, element) => {
    const field = $(element);
    const name = field.attr('name');
    const type = (field.attr('type') ?? 'text').toLowerCase();

    if (!name) return;
    if (['submit', 'button', 'reset', 'image'].includes(type)) return;
    if (['checkbox', 'radio'].includes(type) && field.attr('checked') == null)
      return;

    fields.set(name, field.attr('value') ?? '');
  });

  const task = findPowTask($, fields);

  if (!task)
    throw new Error(
      `No proof-of-work task at ${safeUrl(pageUrl)} — Sudir will refuse a password without one`,
    );

  fields.set(task.field, generateSudirPoW(task.value));

  if (!fields.get('bfp')) fields.set('bfp', BROWSER_FINGERPRINT);
  if (!fields.has('isDelayed')) fields.set('isDelayed', 'false');

  return {
    action: resolveAction(form.attr('action'), pageUrl),
    fields,
    loginField: findLoginField($, form) ?? 'login',
    passwordField: password.attr('name') ?? 'password',
  };
}

function findPowTask(
  $: cheerio.CheerioAPI,
  fields: URLSearchParams,
): { field: string; value: string } | null {
  for (const [field, value] of fields) {
    if (POW_TASK.test(value)) return { field, value };
  }

  const orphan = $('#pow').attr('value');

  return orphan && POW_TASK.test(orphan)
    ? { field: 'proofOfWork', value: orphan }
    : null;
}

type Nodes = ReturnType<cheerio.Cheerio<never>['closest']>;

function findLoginField(
  $: cheerio.CheerioAPI,
  form: Nodes,
): string | undefined {
  return form
    .find('input[name]')
    .filter((_, element) =>
      ['text', 'email', 'tel'].includes(
        ($(element).attr('type') ?? 'text').toLowerCase(),
      ),
    )
    .first()
    .attr('name');
}

function resolveAction(action: string | undefined, pageUrl: URL): string {
  const written = action?.trim();

  if (!written || written === '#') return SUDIR_PASSWORD_URL;

  try {
    const target = new URL(written, pageUrl);

    return target.protocol === 'https:' || target.protocol === 'http:'
      ? target.toString()
      : SUDIR_PASSWORD_URL;
  } catch {
    return SUDIR_PASSWORD_URL;
  }
}

/** Whether a body is (still) a login page — what a refused password answers. */
export function isLoginPage(html: unknown): boolean {
  const $ = cheerio.load(typeof html === 'string' ? html : String(html));

  return $('input[type="password"]').length > 0;
}
