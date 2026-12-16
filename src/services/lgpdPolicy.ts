export const LGPD_POLICY_VERSION = '2026.1';
export const DEFAULT_LGPD_RETENTION_DAYS = 180;
export const ANONYMIZED_PLACEHOLDER = 'Titular Anonimizado (LGPD)';

export interface LgpdPolicySection {
  id: string;
  title: string;
  articleRef: string;
  summary: string;
  items: string[];
}

export function buildLgpdPolicySections(controllerName: string): LgpdPolicySection[] {
  const org = controllerName.trim() || 'ClaviTech — Administração do Claviculário';
  return [
    {
      id: 'controller-purpose',
      title: '1. Controlador e Finalidade do Tratamento',
      articleRef: 'Art. 6º e Art. 9º da Lei nº 13.709/2018',
      summary: `Os dados pessoais coletados por ${org} são tratados exclusivamente para controle de acesso físico, rastreabilidade de retirada e devolução de chaves corporativas, segurança patrimonial e prevenção a extravios.`,
      items: [
        'Identificação do solicitante responsável pela retirada e guarda temporária da chave.',
        'Comunicação operacional sobre aprovações, vencimentos de prazo e cobranças de devolução.',
        'Registro de trilha de auditoria e ocorrências de perda ou substituição.',
      ],
    },
    {
      id: 'legal-basis',
      title: '2. Bases Legais',
      articleRef: 'Art. 7º, incisos I, V e IX',
      summary: 'O tratamento fundamenta-se na execução de procedimentos internos de acesso, no legítimo interesse de segurança patrimonial e na ciência expressa do titular no ato da solicitação.',
      items: [
        'Ciência e aceite registrados com data, hora e versão da política no momento da reserva.',
        'Segurança das instalações, prevenção à fraude e rastreabilidade de ativos físicos.',
      ],
    },
    {
      id: 'minimization-masking',
      title: '3. Minimização, Coleta e Mascaramento',
      articleRef: 'Art. 6º, inciso III (Necessidade)',
      summary: 'São solicitados apenas os dados estritamente necessários para a operação do claviculário (nome completo, matrícula, setor, e-mail e telefone para contato em atraso).',
      items: [
        'Em listagens operacionais comuns, matrícula, e-mail e telefone são exibidos parcialmente mascarados.',
        'A visualização completa é restrita a administradores ou ao momento de cobrança ativa de devolução.',
      ],
    },
    {
      id: 'storage-retention',
      title: '4. Armazenamento, Retenção e Anonimização',
      articleRef: 'Art. 15 e Art. 16',
      summary: 'Os registros operacionais são armazenados em banco de dados seguro com controle de acesso e cache local (localStorage) estritamente funcional para continuidade da sessão.',
      items: [
        'Não utilizamos cookies de rastreamento publicitário ou compartilhamento comercial com terceiros.',
        'Após o prazo de retenção configurado pelo administrador, os dados pessoais de reservas já encerradas podem ser anonimizados em lote, preservando apenas o histórico técnico da chave.',
      ],
    },
    {
      id: 'rights',
      title: '5. Direitos do Titular dos Dados',
      articleRef: 'Art. 18 da LGPD',
      summary: 'O titular pode solicitar a qualquer momento à administração do sistema:',
      items: [
        'Confirmação da existência de tratamento e acesso/portabilidade dos seus dados (exportação estruturada).',
        'Correção de dados incompletos, inexatos ou desatualizados.',
        'Anonimização, bloqueio ou eliminação de dados após o encerramento de empréstimos ativos.',
        'Revogação do consentimento, observadas as obrigações de auditoria e segurança patrimonial.',
      ],
    },
  ];
}

export function maskRegistration(value?: string | null): string {
  const raw = (value ?? '').trim();
  if (!raw) return '—';
  if (raw.startsWith('ANON-')) return raw;
  if (raw.length <= 4) return `${raw[0]}***`;
  return `${raw.slice(0, 3)}•••${raw.slice(-2)}`;
}

export function maskEmail(value?: string | null): string {
  const raw = (value ?? '').trim();
  if (!raw) return '—';
  if (raw.includes('anonimizado')) return raw;
  const atIdx = raw.indexOf('@');
  if (atIdx <= 1) return `•••${raw.slice(Math.max(0, atIdx))}`;
  const local = raw.slice(0, atIdx);
  const domain = raw.slice(atIdx);
  return `${local.slice(0, 2)}${'•'.repeat(Math.min(5, Math.max(2, local.length - 2)))}${domain}`;
}

export function maskPhone(value?: string | null): string {
  const raw = (value ?? '').trim();
  if (!raw) return '—';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `(${digits.slice(0, 2)}) •••••-${digits.slice(-4)}`;
}
