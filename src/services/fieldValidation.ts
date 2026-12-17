import type { RequesterInfo, ReservationFormConfig } from '../types/keyVault';

export type FieldValidationResult =
  | { valid: true }
  | { valid: false; message: string };

export type RequesterFieldErrors = Partial<Record<keyof RequesterInfo, string>>;

const KEYBOARD_MASHES = [
  'asdf',
  'qwer',
  'zxcv',
  'hjkl',
  'uiop',
  'fghj',
  'sdfg',
  'jklç',
  'teste',
  'test',
  'abcde',
  'qwerty',
  'asdfg',
  'zxcvb',
  'nao sei',
  'não sei',
  'nenhum',
  'sem nome',
  'fulano',
  'qualquer',
];

const SEQUENTIAL_DIGITS = '01234567890';
const REVERSE_DIGITS = '98765432109';
const PORTUGUESE_CONNECTORS = new Set(['e', 'da', 'de', 'do', 'das', 'dos', 'di']);

function normalizeCheck(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isUniformChars(value: string): boolean {
  const compact = value.replace(/[^a-z0-9\p{L}]/giu, '').toLowerCase();
  if (!compact) return true;
  return new Set(compact.split('')).size <= 1;
}

function hasRepeatedLetterRun(value: string): boolean {
  return /(\p{L})\1{2,}/iu.test(value);
}

function hasRepeatedDigitRun(value: string, minRun = 4): boolean {
  const regex = new RegExp(`(\\d)\\1{${minRun - 1},}`);
  return regex.test(value);
}

function hasVowel(word: string): boolean {
  return /[aeiouyáéíóúâêôãõàü]/iu.test(word);
}

function isKeyboardMash(value: string): boolean {
  const norm = normalizeCheck(value).replace(/[^a-z0-9]/g, '');
  if (!norm) return true;
  if (KEYBOARD_MASHES.some((m) => norm === m || (norm.length <= 8 && norm.includes(m)))) {
    return true;
  }
  return false;
}

function isSequentialDigits(digits: string): boolean {
  if (digits.length < 4) return false;
  return SEQUENTIAL_DIGITS.includes(digits) || REVERSE_DIGITS.includes(digits);
}

export function formatBrazilianPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length > 11 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);

  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function validateFullName(value: string): FieldValidationResult {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { valid: false, message: 'Informe o nome completo.' };
  }

  if (!/^[\p{L}\s'.-]+$/u.test(trimmed)) {
    return {
      valid: false,
      message: 'O nome deve conter apenas letras (sem números ou símbolos).',
    };
  }

  const lettersOnly = trimmed.replace(/[^\p{L}]/gu, '');
  if (lettersOnly.length < 5 || isUniformChars(lettersOnly) || hasRepeatedLetterRun(lettersOnly)) {
    return {
      valid: false,
      message: 'Informe um nome real, sem letras repetidas ou aleatórias.',
    };
  }

  const parts = trimmed.split(' ').filter(Boolean);
  if (parts.length < 2) {
    return {
      valid: false,
      message: 'Informe nome e sobrenome completos.',
    };
  }

  const mainWords = parts.filter((p) => !PORTUGUESE_CONNECTORS.has(p.toLowerCase()));
  if (mainWords.length < 2 || mainWords.some((w) => w.replace(/[^\p{L}]/gu, '').length < 2)) {
    return {
      valid: false,
      message: 'Informe nome e sobrenome com pelo menos 2 letras cada.',
    };
  }

  for (const word of mainWords) {
    const cleanWord = word.replace(/[^\p{L}]/gu, '');
    if (cleanWord.length >= 3 && !hasVowel(cleanWord)) {
      return {
        valid: false,
        message: 'Informe um nome válido (verifique abreviações ou letras aleatórias).',
      };
    }
    if (isKeyboardMash(cleanWord)) {
      return {
        valid: false,
        message: 'Informe um nome e sobrenome reais.',
      };
    }
  }

  return { valid: true };
}

export function validateRegistration(value: string): FieldValidationResult {
  const trimmed = value.trim().toUpperCase();
  if (!trimmed) {
    return { valid: false, message: 'Informe a matrícula.' };
  }

  if (!/^[A-Z0-9][A-Z0-9\-/]{2,19}$/.test(trimmed)) {
    return {
      valid: false,
      message: 'Use entre 3 e 20 caracteres válidos (letras, números ou hífen).',
    };
  }

  const alphanumeric = trimmed.replace(/[^A-Z0-9]/g, '');
  const digits = trimmed.replace(/\D/g, '');

  if (
    alphanumeric.length < 4 ||
    digits.length < 2 ||
    isUniformChars(alphanumeric) ||
    isUniformChars(digits) ||
    hasRepeatedDigitRun(digits, 4) ||
    hasRepeatedLetterRun(trimmed)
  ) {
    return {
      valid: false,
      message: 'Informe uma matrícula válida (ex: MAT-84512 ou mínimo 4 caracteres sem repetição).',
    };
  }

  if (digits.length >= 4 && isSequentialDigits(digits)) {
    return {
      valid: false,
      message: 'Matrícula não pode ser uma sequência numérica simples (ex: 12345).',
    };
  }

  if (isKeyboardMash(alphanumeric)) {
    return {
      valid: false,
      message: 'Informe uma matrícula válida, sem caracteres aleatórios.',
    };
  }

  return { valid: true };
}

export function validateDepartment(value: string): FieldValidationResult {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { valid: false, message: 'Informe o setor ou departamento.' };
  }

  if (trimmed.length < 2 || trimmed.length > 60) {
    return { valid: false, message: 'O setor deve ter entre 2 e 60 caracteres.' };
  }

  if (!/^[\p{L}0-9\s&/.\-ºª()]+$/u.test(trimmed)) {
    return { valid: false, message: 'O setor contém caracteres inválidos.' };
  }

  const lettersOnly = trimmed.replace(/[^\p{L}]/gu, '');
  if (lettersOnly.length < 2 || isUniformChars(lettersOnly) || hasRepeatedLetterRun(lettersOnly)) {
    return {
      valid: false,
      message: 'Informe um setor válido (ex: Operações, Engenharia, TI, RH).',
    };
  }

  if (isKeyboardMash(trimmed)) {
    return {
      valid: false,
      message: 'Informe um setor válido, sem textos aleatórios.',
    };
  }

  const words = trimmed.split(' ').filter(Boolean);
  for (const word of words) {
    const clean = word.replace(/[^\p{L}]/gu, '');
    if (clean.length >= 4 && !hasVowel(clean)) {
      return {
        valid: false,
        message: 'Informe um nome de setor válido (ex: Operações, Engenharia, Logística).',
      };
    }
  }

  return { valid: true };
}

export function validateEmail(value: string): FieldValidationResult {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, message: 'Informe o e-mail corporativo.' };
  }

  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
  if (!emailRegex.test(trimmed) || trimmed.includes('..')) {
    return {
      valid: false,
      message: 'Informe um e-mail válido (ex: nome.sobrenome@empresa.com.br).',
    };
  }

  const [localPart, domainPart] = trimmed.split('@');
  const tld = domainPart.split('.').pop() ?? '';
  const localAlphaNum = localPart.replace(/[^a-z0-9]/g, '');

  if (localAlphaNum.length < 2 || isUniformChars(localAlphaNum) || !/^[a-z]{2,}$/.test(tld)) {
    return {
      valid: false,
      message: 'Informe um endereço de e-mail válido.',
    };
  }

  return { valid: true };
}

export function validateTeamsContact(value: string): FieldValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, message: 'Informe seu usuário ou contato do Microsoft Teams.' };
  }

  if (trimmed.includes('@') && !trimmed.startsWith('@')) {
    return validateEmail(trimmed);
  }

  const normalizedHandle = trimmed.replace(/^@+/, '').trim();
  if (normalizedHandle.length < 3) {
    return {
      valid: false,
      message: 'Informe um usuário Teams válido (ex: @nome.sobrenome ou nome@empresa.com.br).',
    };
  }

  if (/\s{2,}/.test(normalizedHandle) || !/^[a-zA-Z0-9._\-\s]+$/.test(normalizedHandle)) {
    return {
      valid: false,
      message: 'Use apenas letras, números, ponto, hífen ou sublinhado para o contato do Teams.',
    };
  }

  return { valid: true };
}

export function validatePhone(value: string): FieldValidationResult {
  const rawTrimmed = value.trim();
  if (!rawTrimmed) {
    return { valid: false, message: 'Informe o telefone ou WhatsApp com DDD.' };
  }

  let digits = rawTrimmed.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }

  if (digits.length !== 10 && digits.length !== 11) {
    return {
      valid: false,
      message: 'Informe um telefone completo com DDD (10 ou 11 dígitos, ex: (31) 99815-4420).',
    };
  }

  const ddd = Number.parseInt(digits.slice(0, 2), 10);
  if (ddd < 11 || ddd > 99 || digits[0] === '0' || digits[1] === '0') {
    return {
      valid: false,
      message: 'Informe um DDD brasileiro válido (ex: 11, 21, 31).',
    };
  }

  const subscriber = digits.slice(2);
  if (
    isUniformChars(digits) ||
    isUniformChars(subscriber) ||
    hasRepeatedDigitRun(subscriber, 6) ||
    isSequentialDigits(subscriber)
  ) {
    return {
      valid: false,
      message: 'Informe um número de telefone válido, sem dígitos repetidos ou sequenciais.',
    };
  }

  if (digits.length === 11 && digits[2] !== '9') {
    return {
      valid: false,
      message: 'Celular com 11 dígitos deve começar com 9 após o DDD (ex: (31) 99815-4420).',
    };
  }

  return { valid: true };
}

export function validateRequesterInfo(
  requester: RequesterInfo,
  formConfig?: Partial<ReservationFormConfig>,
): {
  valid: boolean;
  errors: RequesterFieldErrors;
  firstError?: string;
} {
  const showRegistration = formConfig?.showRegistration ?? true;
  const showDepartment = formConfig?.showDepartment ?? true;
  const showTeams = formConfig?.showTeams ?? true;
  const showPhone = formConfig?.showPhone ?? true;

  const errors: RequesterFieldErrors = {};

  const nameRes = validateFullName(requester.fullName);
  if (!nameRes.valid) errors.fullName = nameRes.message;

  if (showRegistration) {
    const regRes = validateRegistration(requester.registration);
    if (!regRes.valid) errors.registration = regRes.message;
  }

  if (showDepartment) {
    const deptRes = validateDepartment(requester.department);
    if (!deptRes.valid) errors.department = deptRes.message;
  }

  if (showTeams) {
    const teamsRes = validateTeamsContact(requester.email);
    if (!teamsRes.valid) errors.email = teamsRes.message;
  }

  if (showPhone) {
    const phoneRes = validatePhone(requester.phone);
    if (!phoneRes.valid) errors.phone = phoneRes.message;
  }

  const firstError =
    errors.fullName ?? errors.registration ?? errors.department ?? errors.email ?? errors.phone;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    firstError,
  };
}

const PASSWORD_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PASSWORD_LOWER = 'abcdefghjkmnpqrstuvwxyz';
const PASSWORD_DIGITS = '23456789';
const PASSWORD_SYMBOLS = '@#$%&*';
const PASSWORD_ALL = `${PASSWORD_UPPER}${PASSWORD_LOWER}${PASSWORD_DIGITS}${PASSWORD_SYMBOLS}`;

/**
 * Generates an 8-character random operator password containing uppercase, lowercase, digit, and symbol.
 */
export function generateOperatorPassword(length = 8): string {
  const pick = (charset: string) => charset[Math.floor(Math.random() * charset.length)] ?? 'A';
  const chars = [
    pick(PASSWORD_UPPER),
    pick(PASSWORD_LOWER),
    pick(PASSWORD_DIGITS),
    pick(PASSWORD_SYMBOLS),
  ];
  while (chars.length < Math.max(6, length)) {
    chars.push(pick(PASSWORD_ALL));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function validateOperatorPassword(value: string): FieldValidationResult {
  const trimmed = value.trim();
  if (trimmed.length < 4 || trimmed.length > 32) {
    return { valid: false, message: 'A senha deve conter entre 4 e 32 caracteres.' };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, message: 'A senha não pode conter espaços.' };
  }
  if (isUniformChars(trimmed) || (/^\d+$/.test(trimmed) && isSequentialDigits(trimmed))) {
    return { valid: false, message: 'A senha não pode ser composta por caracteres repetidos ou sequenciais.' };
  }
  return { valid: true };
}

export const validateOperatorPin = validateOperatorPassword;

export function validateKeyCode(value: string): FieldValidationResult {
  const trimmed = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9\-]{1,19}$/.test(trimmed) || trimmed.length < 3) {
    return { valid: false, message: 'Informe um código válido para a chave (ex: CH-045).' };
  }
  if (isUniformChars(trimmed) || hasRepeatedLetterRun(trimmed) || isKeyboardMash(trimmed)) {
    return { valid: false, message: 'Informe um código válido, sem caracteres repetidos ou aleatórios.' };
  }
  return { valid: true };
}

export function validateRfidTag(value: string): FieldValidationResult {
  const trimmed = value.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{4,24}$/.test(trimmed)) {
    return { valid: false, message: 'Informe uma Tag RFID válida (mínimo 4 caracteres).' };
  }
  if (isUniformChars(trimmed) || hasRepeatedLetterRun(trimmed) || isKeyboardMash(trimmed)) {
    return { valid: false, message: 'Informe uma Tag RFID válida, sem caracteres repetidos ou aleatórios.' };
  }
  return { valid: true };
}

export function validateRoomName(value: string): FieldValidationResult {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 3 || trimmed.length > 80) {
    return { valid: false, message: 'O nome/descrição da sala deve ter entre 3 e 80 caracteres.' };
  }
  const letters = trimmed.replace(/[^\p{L}]/gu, '');
  if (letters.length < 3 || isUniformChars(letters) || hasRepeatedLetterRun(letters) || isKeyboardMash(trimmed)) {
    return { valid: false, message: 'Informe uma descrição válida para a chave ou sala.' };
  }
  const words = trimmed.split(' ').filter(Boolean);
  for (const word of words) {
    // Allow technical acronyms / abbreviations (e.g., DML'S, QGBT, CFTV, SPDA)
    if (word === word.toUpperCase() && /[\p{L}]/u.test(word)) continue;
    const clean = word.replace(/[^\p{L}]/gu, '');
    if (clean.length >= 6 && !hasVowel(clean)) {
      return { valid: false, message: 'Informe uma descrição real para a chave ou sala (ex: Sala de Reuniões A).' };
    }
  }
  return { valid: true };
}

export function validateOccurrenceReason(value: string): FieldValidationResult {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 5 || trimmed.length > 240) {
    return { valid: false, message: 'Descreva o motivo da ocorrência com pelo menos 5 caracteres.' };
  }
  const letters = trimmed.replace(/[^\p{L}]/gu, '');
  const hasLongLetterRun = /(\p{L})\1{3,}/iu.test(letters);
  if (letters.length < 4 || isUniformChars(letters) || hasLongLetterRun || isKeyboardMash(trimmed)) {
    return { valid: false, message: 'Informe um motivo válido e real para a ocorrência.' };
  }
  return { valid: true };
}

export function validateCompanyName(value: string): FieldValidationResult {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2 || trimmed.length > 60) {
    return { valid: false, message: 'O nome da empresa deve ter entre 2 e 60 caracteres.' };
  }
  const letters = trimmed.replace(/[^\p{L}0-9]/gu, '');
  if (letters.length < 2 || isUniformChars(letters) || hasRepeatedLetterRun(letters) || isKeyboardMash(trimmed)) {
    return { valid: false, message: 'Informe um nome de empresa válido.' };
  }
  return { valid: true };
}

export type OperatorFieldErrors = Partial<
  Record<'fullName' | 'registration' | 'pin' | 'email', string>
>;

export function validateOperatorForm(input: {
  fullName: string;
  registration: string;
  pin: string;
  email: string;
}): { valid: boolean; errors: OperatorFieldErrors; firstError?: string } {
  const errors: OperatorFieldErrors = {};

  const nameRes = validateFullName(input.fullName);
  if (!nameRes.valid) errors.fullName = nameRes.message;

  const regRes = validateRegistration(input.registration);
  if (!regRes.valid) errors.registration = regRes.message;

  const pinRes = validateOperatorPin(input.pin);
  if (!pinRes.valid) errors.pin = pinRes.message;

  if (input.email.trim()) {
    const emailRes = validateEmail(input.email);
    if (!emailRes.valid) errors.email = emailRes.message;
  }

  const firstError = errors.fullName ?? errors.registration ?? errors.pin ?? errors.email;
  return { valid: Object.keys(errors).length === 0, errors, firstError };
}

export type KeyFieldErrors = Partial<
  Record<'code' | 'rfidTag' | 'slot' | 'name' | 'sector', string>
>;

export function validateKeyForm(input: {
  code: string;
  rfidTag: string;
  slot?: number;
  name: string;
  sector: string;
  requireSlot?: boolean;
}): { valid: boolean; errors: KeyFieldErrors; firstError?: string } {
  const errors: KeyFieldErrors = {};

  const codeRes = validateKeyCode(input.code);
  if (!codeRes.valid) errors.code = codeRes.message;

  const rfidRes = validateRfidTag(input.rfidTag);
  if (!rfidRes.valid) errors.rfidTag = rfidRes.message;

  if (input.requireSlot) {
    if (typeof input.slot !== 'number' || !Number.isInteger(input.slot) || input.slot < 1 || input.slot > 2000) {
      errors.slot = 'Informe um número de slot válido entre 1 e 2000.';
    }
  }

  const nameRes = validateRoomName(input.name);
  if (!nameRes.valid) errors.name = nameRes.message;

  const sectorRes = validateDepartment(input.sector);
  if (!sectorRes.valid) errors.sector = sectorRes.message;

  const firstError = errors.code ?? errors.rfidTag ?? errors.slot ?? errors.name ?? errors.sector;
  return { valid: Object.keys(errors).length === 0, errors, firstError };
}

export function validateServerHost(value: string): FieldValidationResult {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, message: 'Informe o endereço do servidor SMTP (ex: smtp.empresa.com.br).' };
  }
  if (/\s/.test(trimmed) || trimmed.length < 4 || trimmed.length > 253) {
    return { valid: false, message: 'Host SMTP inválido. Informe um domínio ou IP válido.' };
  }
  if (
    trimmed === 'localhost' ||
    trimmed === '0.0.0.0' ||
    trimmed === '127.0.0.1' ||
    trimmed === '::1' ||
    trimmed.startsWith('169.254.')
  ) {
    return { valid: false, message: 'Endereços locais ou reservados não são permitidos como servidor SMTP.' };
  }
  const hostnameRegex =
    /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  const ipv4Regex =
    /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

  if (!hostnameRegex.test(trimmed) && !ipv4Regex.test(trimmed)) {
    return {
      valid: false,
      message: 'Informe um host SMTP válido (ex: smtp.office365.com ou smtp.empresa.com.br).',
    };
  }
  const compact = trimmed.replace(/[^a-z0-9]/g, '');
  if (isUniformChars(compact) || isKeyboardMash(compact)) {
    return { valid: false, message: 'Informe um servidor SMTP real.' };
  }
  return { valid: true };
}

export function validatePortNumber(value: number | string): FieldValidationResult {
  const num = typeof value === 'number' ? value : Number.parseInt(String(value).trim(), 10);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    return { valid: false, message: 'Informe uma porta válida entre 1 e 65535 (ex: 587 ou 465).' };
  }
  return { valid: true };
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const [a, b] = host.split('.').map((part) => Number.parseInt(part, 10));
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }
  return false;
}

export function validateHttpsEndpointUrl(
  value: string,
  label = 'URL do servidor',
): FieldValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, message: `Informe a ${label}.` };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, message: `${label} inválida. Use o formato https://...` };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, message: `Por segurança, a ${label} deve usar protocolo HTTPS.` };
  }
  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return { valid: false, message: `Informe um domínio completo válido para a ${label}.` };
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return {
      valid: false,
      message: 'Endereços locais ou de rede interna não são permitidos na URL externa.',
    };
  }
  return { valid: true };
}

export function validateNotificationText(
  value: string,
  fieldLabel: string,
  minLength = 4,
  maxLength = 1000,
): FieldValidationResult {
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    return {
      valid: false,
      message: `${fieldLabel} deve ter entre ${minLength} e ${maxLength} caracteres.`,
    };
  }
  const letters = trimmed.replace(/[^\p{L}]/gu, '');
  if (letters.length < 3 || isUniformChars(letters) || hasRepeatedLetterRun(letters) || isKeyboardMash(trimmed)) {
    return { valid: false, message: `Informe um texto válido para ${fieldLabel}.` };
  }
  return { valid: true };
}

export type ServerConfigFieldErrors = Record<string, string>;

export function validateNotificationServersConfig(config: {
  smtp: {
    enabled: boolean;
    host: string;
    port: number;
    username: string;
    fromName: string;
    fromEmail: string;
    subjectTemplate: string;
  };
  whatsapp: {
    enabled: boolean;
    endpointUrl: string;
    instanceOrPhoneId: string;
  };
  webhook: {
    enabled: boolean;
    endpointUrl: string;
    authHeaderName: string;
  };
  sms: {
    enabled: boolean;
    endpointUrl: string;
    senderId: string;
  };
  policy: {
    repeatIntervalMinutes: number;
    maxAutoCharges: number;
    messageTemplate: string;
  };
}): { valid: boolean; errors: ServerConfigFieldErrors; firstError?: string } {
  const errors: ServerConfigFieldErrors = {};

  if (config.smtp.enabled) {
    const hostCheck = validateServerHost(config.smtp.host);
    if (!hostCheck.valid) errors['smtp.host'] = hostCheck.message;

    const portCheck = validatePortNumber(config.smtp.port);
    if (!portCheck.valid) errors['smtp.port'] = portCheck.message;

    if (!config.smtp.username.trim() || isUniformChars(config.smtp.username) || isKeyboardMash(config.smtp.username)) {
      errors['smtp.username'] = 'Informe o usuário ou login de autenticação SMTP.';
    }

    if (config.smtp.fromName.trim()) {
      const fromNameCheck = validateNotificationText(config.smtp.fromName, 'o nome remetente', 2, 80);
      if (!fromNameCheck.valid) errors['smtp.fromName'] = fromNameCheck.message;
    }

    const fromEmailCheck = validateEmail(config.smtp.fromEmail);
    if (!fromEmailCheck.valid) errors['smtp.fromEmail'] = fromEmailCheck.message;

    const subjCheck = validateNotificationText(config.smtp.subjectTemplate, 'o assunto do e-mail', 5, 160);
    if (!subjCheck.valid) errors['smtp.subjectTemplate'] = subjCheck.message;
  }

  if (config.whatsapp.enabled) {
    const urlCheck = validateHttpsEndpointUrl(config.whatsapp.endpointUrl, 'URL da API WhatsApp');
    if (!urlCheck.valid) errors['whatsapp.endpointUrl'] = urlCheck.message;

    const inst = config.whatsapp.instanceOrPhoneId.trim();
    if (!inst || inst.length < 2 || isUniformChars(inst) || isKeyboardMash(inst)) {
      errors['whatsapp.instanceOrPhoneId'] = 'Informe o ID da instância ou Phone Number ID válido.';
    }
  }

  if (config.webhook.enabled) {
    const urlCheck = validateHttpsEndpointUrl(config.webhook.endpointUrl, 'URL do Webhook');
    if (!urlCheck.valid) errors['webhook.endpointUrl'] = urlCheck.message;

    const headerName = config.webhook.authHeaderName.trim();
    if (headerName && !/^[A-Za-z0-9\-]{2,40}$/.test(headerName)) {
      errors['webhook.authHeaderName'] = 'Nome de cabeçalho HTTP inválido (use apenas letras, números e hífen).';
    }
  }

  if (config.sms.enabled) {
    const urlCheck = validateHttpsEndpointUrl(config.sms.endpointUrl, 'URL do gateway SMS');
    if (!urlCheck.valid) errors['sms.endpointUrl'] = urlCheck.message;

    const sender = config.sms.senderId.trim();
    if (!sender || sender.length < 2 || sender.length > 20 || isUniformChars(sender) || isKeyboardMash(sender)) {
      errors['sms.senderId'] = 'Informe um remetente SMS válido (2 a 20 caracteres).';
    }
  }

  if (
    !Number.isInteger(config.policy.repeatIntervalMinutes) ||
    config.policy.repeatIntervalMinutes < 5 ||
    config.policy.repeatIntervalMinutes > 1440
  ) {
    errors['policy.repeatIntervalMinutes'] = 'Informe um intervalo entre 5 e 1440 minutos.';
  }

  if (
    !Number.isInteger(config.policy.maxAutoCharges) ||
    config.policy.maxAutoCharges < 1 ||
    config.policy.maxAutoCharges > 20
  ) {
    errors['policy.maxAutoCharges'] = 'Informe um limite entre 1 e 20 cobranças automáticas.';
  }

  const tplCheck = validateNotificationText(
    config.policy.messageTemplate,
    'o modelo da mensagem de cobrança',
    10,
    1200,
  );
  if (!tplCheck.valid) errors['policy.messageTemplate'] = tplCheck.message;

  const firstError = Object.values(errors)[0];
  return { valid: Object.keys(errors).length === 0, errors, firstError };
}


