import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Lightbulb,
  Lock,
  MapPin,
  Play,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { keyVaultEngine } from '../services/keyVaultEngine';
import {
  type FeatureCategory,
  SYSTEM_FEATURE_CATALOG,
  type SystemFeatureEntry,
} from '../services/systemFeatureCatalog';
import type { KeyVaultState, OperatorUser, PortalRole } from '../types/keyVault';
import { type IllustrationId, OnboardingIllustration } from './OnboardingIllustrations';
import { PhysicalOrgTrainingPanel } from './PhysicalOrgTrainingPanel';

export type HelpProfileTab = 'operador' | 'solicitante' | 'administrador';
type HelpModalView = 'explorer' | 'physical-org' | 'guide';

interface HelpStep {
  id: string;
  title: string;
  description: string;
  details: string[];
  proTip: string;
  illustration: IllustrationId;
  keywords: string;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  keywords: string;
}

interface ChecklistItem {
  id: string;
  label: string;
  hint: string;
}

const CHECKLIST_STORAGE_KEY = 'clavitech_onboarding_checklist_v1';

const PROFILE_META: Record<
  HelpProfileTab,
  {
    label: string;
    subtitle: string;
    searchPlaceholder: string;
    headerDescription: string;
  }
> = {
  operador: {
    label: 'Operador (Portaria)',
    subtitle: '6 passos práticos',
    searchPlaceholder:
      'Buscar no guia do Operador: modo essencial, perda, retirada expressa, auditoria, atraso...',
    headerDescription:
      'Modo Essencial padrão, mapa do claviculário com ações no clique, auditoria física, perdas e simulador.',
  },
  solicitante: {
    label: 'Solicitante (Colaborador)',
    subtitle: '4 passos práticos',
    searchPlaceholder:
      'Buscar no guia do Solicitante: buscar chave, PIN, regra de 1 hora (60 min), cancelar reserva...',
    headerDescription:
      'Guia passo a passo do colaborador, reserva com PIN/QR, regra de 1 hora (60 minutos) e autoatendimento.',
  },
  administrador: {
    label: 'Administrador (Gestão)',
    subtitle: '5 passos práticos',
    searchPlaceholder:
      'Buscar no guia do Admin: escalas 12x36, servidores, logotipo, importar CSV, etiquetas, backup...',
    headerDescription:
      'Escalas de trabalho (12x36/5x2), estrutura predial, servidores de cobrança, CSV, etiquetas e backup.',
  },
};

const TRACK_STEPS: Record<HelpProfileTab, HelpStep[]> = {
  operador: [
    {
      id: 'op-1',
      title: '1. Modo Essencial (Padrão) e Barra de Leitura Rápida',
      description:
        'Ao entrar como Operador, o sistema abre automaticamente no Modo Essencial com barra única de comandos, máximo espaço para o claviculário e botão Sair direto.',
      details: [
        'Use a barra única para alternar entre Claviculário, Liberar, Devoluções e Perda, ou clique em "Visão Completa" para expandir cabeçalho, Passagem de Turno e Relatório.',
        'Bipe o QR Code da chave ou digite o PIN de 6 dígitos no campo com foco automático e pressione Enter para liberar ou devolver na hora.',
      ],
      proTip:
        'Você também pode encerrar sua sessão diretamente pelo botão "Sair" na barra do Modo Essencial sem precisar voltar para a visão completa.',
      illustration: 'op-scan',
      keywords: 'modo essencial visao completa sair bipar qr pin auto-focus operacao rapida',
    },
    {
      id: 'op-2',
      title: '2. Ações Diretas ao Clicar na Chave e Legenda Inferior',
      description:
        'Todas as ações da chave ficam concentradas no clique direto sobre o gancho do claviculário, com legenda organizada na parte inferior do gabinete.',
      details: [
        'Clique em qualquer chave Livre para abrir Retirada Expressa (1 clique) ou Reserva Padrão; clique em chaves em uso/reservadas/atrasadas para Devolução, Liberação, Perda, QR, Histórico ou Chave Reserva no Cofre.',
        'Na legenda inferior, o colar/ponto laranja identificam Chaves Críticas, o selo +R aponta Reservas no Cofre e o selo índigo ×N indica Molhos com várias chaves na mesma argola (ex.: quadros elétricos).',
      ],
      proTip:
        'Na busca do claviculário, você pode digitar o nome de qualquer quadro ou chave interna do molho (ex.: "QGBT") que o LED acende o slot correspondente.',
      illustration: 'op-pin-critical',
      keywords: 'clicar chave legenda laranja critica led filtro gabinete acoes reserva cofre +r molho ×n quadros eletricos',
    },
    {
      id: 'op-3',
      title: '3. Retirada Expressa (1 Clique) e Chaves Críticas',
      description:
        'Libere chaves para técnicos ou equipe interna sem reserva prévia e garanta rastreabilidade em salas restritas.',
      details: [
        'Clique em qualquer slot Livre e escolha o técnico ou bipe o crachá na aba "Retirada Rápida (Equipe Interna)" — sem precisar de PIN.',
        'Em molhos com múltiplas chaves (×N), todas as chaves presas na argola são exibidas na retirada e na conferência de devolução.',
      ],
      proTip:
        'Chaves retiradas pela manutenção recebem o destaque índigo "Equipe Técnica" no mapa e na fila de Devoluções.',
      illustration: 'op-express',
      keywords: 'retirada expressa 1 clique equipe tecnica manutencao chave critica ordem servico molho conferência',
    },
    {
      id: 'op-4',
      title: '4. Chaves Reservas no Cofre, Auditoria Física e Perdas',
      description:
        'Controle cópias reservas no Cofre sem duplicar ganchos, confira o painel no Modo Auditoria Física e promova reservas em caso de extravio.',
      details: [
        'Em chaves com selo +R, clique no slot para retirar a cópia reserva do Cofre em emergências (com motivo e responsável) ou registrá-la de volta ao Cofre em 1 clique.',
        'Ative "Modo Auditoria Física" para sinalizar ganchos vazios; em caso de extravio na aba Perda, se houver cópia no Cofre, marque a promoção automática da reserva para assumir o gancho imediatamente.',
      ],
      proTip:
        'As cópias reservas ficam exclusivamente no Cofre e não ocupam ganchos do claviculário nem aparecem para solicitantes comuns.',
      illustration: 'op-physical-audit',
      keywords: 'chave reserva cofre +r emergencia auditoria fisica gancho vazio perda substituicao promover',
    },
    {
      id: 'op-5',
      title: '5. Devoluções, Terceiros, Prorrogação e Cobrança',
      description:
        'Registre devoluções em segundos, aceite entrega por terceiros, prorrogue prazos (+1h) e cobre atrasos sem sair da tela.',
      details: [
        'Na aba Devoluções, clique em "Devolver / Ler QR" (com opção de devolução por terceiro) ou em "+1h" para estender o prazo.',
        'Em chaves atrasadas, clique em "Cobrar" para abrir o painel de contato com acesso direto ao Teams do solicitante e disparo por WhatsApp, E-mail ou SMS.',
      ],
      proTip:
        'No Modo Essencial, um botão vermelho "em atraso" aparece automaticamente no topo sempre que houver devoluções vencidas.',
      illustration: 'op-overdue',
      keywords: 'devolucao terceiro prorrogar +1h atraso cobranca whatsapp email sms',
    },
    {
      id: 'op-6',
      title: '6. Passagem de Turno, Relatório e Resiliência Offline',
      description:
        'Formalize a troca de plantão, imprima relatórios e opere com continuidade mesmo se a internet oscilar.',
      details: [
        'Na Visão Completa, use "Passagem de Turno" no cabeçalho superior para conferir chaves em circulação e confirmar o recebimento do turno.',
        'Use "Testar Alerta" para simular um atraso crítico e "Excluir Teste" (com confirmação) para limpar os registros simulados e restaurar a chave.',
        'Clique em "Relatório" para imprimir/exportar PDF ou CSV e acompanhe o indicador Online / Modo Local (Offline) no topo.',
      ],
      proTip:
        'Mesmo em Modo Local (Offline), todas as movimentações permanecem salvas no dispositivo sem perda de dados.',
      illustration: 'op-handover',
      keywords: 'passagem turno relatorio pdf csv offline resiliencia visao completa',
    },
  ],
  solicitante: [
    {
      id: 'req-1',
      title: '1. Consulta de Disponibilidade por Andar/Sala',
      description:
        'Localize rapidamente a chave certa pesquisando por nome da sala, código, andar, setor ou número do slot.',
      details: [
        'Ao selecionar uma chave no campo Chave/Local, o painel lateral exibe andar, gabinete, slot e status atual.',
        'Caso o horário desejado já tenha conflito, o sistema sugere janelas livres ou chaves alternativas no mesmo andar.',
      ],
      proTip:
        'Digite apenas parte do nome (ex: "12" ou "Reunião") na busca de chaves para filtrar em milissegundos.',
      illustration: 'req-search',
      keywords: 'disponibilidade andar sala busca chave conflito alternativa',
    },
    {
      id: 'req-2',
      title: '2. Reserva Rápida e Geração de PIN',
      description:
        'Preencha seus dados corporativos, escolha data, horário e duração prevista para receber o PIN na hora.',
      details: [
        'Informe seu Teams corporativo, telefone, matrícula e aceite a Política de Privacidade (LGPD) antes de confirmar.',
        'A reserva é aprovada automaticamente quando não há choque de agenda, gerando PIN de 6 dígitos e QR Code para apresentar na portaria.',
      ],
      proTip:
        'Guarde ou fotografe o QR Code de confirmação para agilizar a leitura direta no leitor da portaria.',
      illustration: 'req-pin',
      keywords: 'reserva rapida pin 6 digitos qr code confirmacao agendamento',
    },
    {
      id: 'req-3',
      title: '3. Regra de Expiração de 1 hora (60 min) e Autoatendimento',
      description:
        'Reservas não retiradas em até 1 hora (60 minutos) após o horário agendado são canceladas automaticamente.',
      details: [
        'Informe sua matrícula no formulário para exibir o card Minhas Chaves e Reservas logo abaixo.',
        'Por lá você visualiza seu PIN, acompanha o prazo limite ou clica em Cancelar Reserva se mudar de planos.',
      ],
      proTip:
        'Se perceber que vai atrasar para retirar a chave, cancele antes e faça um novo agendamento para o horário real.',
      illustration: 'req-expire',
      keywords: 'expiracao 60 minutos 1 hora cancelar reserva minhas chaves matricula autoatendimento',
    },
    {
      id: 'req-4',
      title: '4. Devolução no Prazo',
      description:
        'Acompanhe o horário limite de devolução das chaves atualmente em sua posse e devolva aos operadores da sala de operação.',
      details: [
        'No card Minhas Chaves e Reservas, chaves já retiradas mostram o horário exato de devolução.',
        'Devolver dentro do prazo mantém o indicador de pontualidade alto e evita alertas de cobrança.',
      ],
      proTip:
        'Se precisar ficar mais tempo com a sala, solicite à portaria a prorrogação do prazo antes do vencimento.',
      illustration: 'req-return',
      keywords: 'devolucao prazo horario limite posse atraso prorrogacao',
    },
  ],
  administrador: [
    {
      id: 'adm-1',
      title: '1. White-Label, Tema e Estrutura de Prédios e Gabinetes',
      description:
        'Configure identidade visual da empresa, tema padrão e quantidade de andares, garagens e gabinetes na aba Configurações.',
      details: [
        'Envie o logotipo corporativo, escolha a cor primária (com extração automática da marca) e defina Claro ou Escuro como padrão.',
        'Em Estrutura de Prédios, ajuste andares da Sede, subsolos/praça da Garagem, quantidade de gabinetes e permissões do perfil Operador.',
      ],
      proTip:
        'Você pode alocar novas chaves em slots "Vago" clicando diretamente sobre os espaços pontilhados no mapa do Claviculário.',
      illustration: 'adm-whitelabel',
      keywords: 'white-label logotipo cor tema estrutura predios andares garagem gabinetes configuracoes',
    },
    {
      id: 'adm-2',
      title: '2. Escalas de Trabalho dos Operadores (12x36, 5x2 e mais)',
      description:
        'Gerencie horários de trabalho completos na aba Operadores com suporte a todas as escalas corporativas e controle de turno.',
      details: [
        'Configure escalas 5x2, 6x1, 12x36 (dias pares/ímpares), 24x48, 4x2, 5x1, 6x2 ou ciclos personalizados com intervalos.',
        'Use a visão "Matriz 14 Dias" e "Configurar em Lote" para planejar a cobertura de toda a equipe e opcionalmente restringir acesso fora da escala.',
      ],
      proTip:
        'O status em tempo real de cada operador (Em Turno, Intervalo ou Folga) aparece na lista da equipe e no cartão de sessão.',
      illustration: 'adm-critical-ops',
      keywords: 'escalas trabalho 12x36 5x2 6x1 24x48 turno matriz 14 dias lote operadores',
    },
    {
      id: 'adm-3',
      title: '3. Cadastro de Chaves, Críticas, Reservas no Cofre, Molhos (×N) e Etiquetas QR',
      description:
        'Controle o inventário completo, proteja salas sensíveis, vincule reservas do Cofre ou liste múltiplas chaves presas no mesmo molho.',
      details: [
        'Na aba Chaves (ou clicando em slots Vagos), ative "Chave Crítica", "Reserva no Cofre (+R)" ou adicione as chaves do Molho (×N) separadas por ";" — ideal para quadros elétricos.',
        'Na aba Etiquetas, filtre por andar ou seleção manual e imprima cartões QR Code prontos para adesivo A4.',
      ],
      proTip:
        'Qualquer item cadastrado dentro de um Molho passa a ser encontrado pela busca tanto do Operador quanto do Solicitante.',
      illustration: 'adm-labels',
      keywords: 'chaves critica restrita reserva cofre +r molho ×n quadros eletricos etiquetas qr code imprimir',
    },
    {
      id: 'adm-4',
      title: '4. Servidores de Cobrança (SMTP, WhatsApp, Webhook e SMS)',
      description:
        'Automatize ou dispare manualmente notificações reais de cobrança para chaves em atraso.',
      details: [
        'Na aba Servidores, configure credenciais de E-mail (SMTP), API WhatsApp, Webhook ou Gateway SMS.',
        'Defina modelos personalizados de mensagem, intervalo de reenvio automático e teste cada canal antes de ativar.',
      ],
      proTip:
        'O histórico recente de disparos pelos servidores fica registrado na própria aba para conferência da equipe.',
      illustration: 'adm-csv',
      keywords: 'servidores notificacao cobranca smtp whatsapp webhook sms atraso automatico',
    },
    {
      id: 'adm-5',
      title: '5. Cadastro em Lote (Excel), Exclusão Total, Auditoria e Backup JSON',
      description:
        'Importe chaves em lote via Excel sem duplicidade, exclua todo o inventário com confirmação e proteja os dados com snapshots JSON.',
      details: [
        'Nas abas Chaves e Backup, baixe o modelo Excel (.xlsx) — já com colunas opcionais para Reserva no Cofre, Local no Cofre e Chaves do Molho — importe planilhas ou use "Excluir Todas" com confirmação.',
        'Na aba Perdas, administradores podem editar dados do registro (responsável, motivo, nova Tag RFID e data) ou excluir o registro revertendo a chave substituta ao código original.',
        'Acompanhe todos os eventos por tipo (incluindo Auditoria Física e Chaves Reservas (Cofre)) na aba Auditoria.',
      ],
      proTip:
        'Toda exclusão no sistema exige confirmação explícita em janela dedicada, evitando perdas acidentais.',
      illustration: 'adm-backup',
      keywords: 'importar excel xlsx xls csv backup json auditoria fisica reserva cofre molho perdas historico excluir todas editar',
    },
    {
      id: 'adm-6',
      title: '6. Governança LGPD, Retenção e Direitos do Titular (DSAR)',
      description:
        'Gerencie conformidade com a Lei nº 13.709/2018 na aba LGPD, com prazo de retenção, anonimização em lote e atendimento ao titular.',
      details: [
        'Defina o prazo de retenção (em dias) e execute a anonimização em lote de reservas encerradas sem perder o histórico técnico das chaves.',
        'Na busca DSAR (Art. 18), localize um titular por matrícula ou e-mail para exportar seus dados em JSON ou anonimizar seus registros sob demanda.',
      ],
      proTip:
        'O sistema também mascara parcialmente matrícula e telefone em listagens operacionais comuns e exige ciência LGPD no agendamento.',
      illustration: 'adm-whitelabel',
      keywords: 'lgpd privacidade retencao anonimizacao dsar titular exportar json mascaramento consentimento',
    },
  ],
};

const IMPLEMENTATION_CHECKLIST: ChecklistItem[] = [
  {
    id: 'chk-branding',
    label: 'Configurar logotipo, cor primária e estrutura de andares/gabinetes',
    hint: 'Administrador → Configurações',
  },
  {
    id: 'chk-operators',
    label: 'Cadastrar operadores, definir PINs e configurar escalas (12x36 / 5x2)',
    hint: 'Administrador → Operadores',
  },
  {
    id: 'chk-csv',
    label: 'Importar planilha de chaves via Excel (.xlsx) ou cadastrar chaves',
    hint: 'Administrador → Chaves / Backup',
  },
  {
    id: 'chk-critical',
    label: 'Marcar salas restritas como Chave Crítica e mapear Chaves Reservas no Cofre',
    hint: 'Administrador → Chaves',
  },
  {
    id: 'chk-labels',
    label: 'Imprimir etiquetas QR Code para os chaveiros',
    hint: 'Administrador → Etiquetas',
  },
  {
    id: 'chk-servers',
    label: 'Configurar canais de cobrança de atraso (SMTP / WhatsApp / Webhook)',
    hint: 'Administrador → Servidores',
  },
  {
    id: 'chk-physical-audit',
    label: 'Realizar conferência inicial no Modo Auditoria Física',
    hint: 'Operação → Claviculário → Modo Auditoria Física',
  },
  {
    id: 'chk-backup',
    label: 'Exportar primeiro backup preventivo em JSON',
    hint: 'Administrador → Backup',
  },
];

const FAQ_ITEMS_BY_PROFILE: Record<HelpProfileTab, FaqItem[]> = {
  solicitante: [
    {
      id: 'faq-req-expire',
      question: 'O que acontece se eu não retirar a chave em 1 hora (60 minutos)?',
      answer:
        'Reservas aprovadas que não forem retiradas com os operadores em até 1 hora (60 minutos) após o horário agendado são canceladas automaticamente para que a chave volte a ficar disponível para outros colaboradores.',
      keywords: '60 minutos 1 hora expiracao nao retirar cancelamento automatico prazo',
    },
    {
      id: 'faq-req-selfservice',
      question: 'Como consultar meu PIN, QR Code ou cancelar uma reserva?',
      answer:
        'Informe sua matrícula no formulário de reserva ou clique em "Minhas Reservas". No card "Minhas Chaves e Reservas", você encontra seu PIN de retirada, o QR Code e o botão "Cancelar Reserva".',
      keywords: 'pin qr code cancelar reserva matricula minhas chaves autoatendimento',
    },
    {
      id: 'faq-req-critical',
      question: 'Por que algumas chaves exibem o selo "Restrita"?',
      answer:
        'Chaves marcadas como Críticas / Acesso Restrito protegem áreas sensíveis. Ao solicitar a retirada com os operadores, será exigido o Motivo ou Ordem de Serviço antes da entrega.',
      keywords: 'chave critica restrita escudo ordem servico motivo retirada',
    },
    {
      id: 'faq-req-offline',
      question: 'O que fazer se a internet cair na hora da reserva?',
      answer:
        'O indicador no cabeçalho muda automaticamente para "Modo Local (Offline)" e todas as solicitações continuam sendo gravadas localmente no dispositivo sem perda de dados.',
      keywords: 'internet cair offline rede local conexao sem internet',
    },
  ],
  operador: [
    {
      id: 'faq-op-essential',
      question: 'Como funciona o Modo Essencial (padrão do Operador) e onde fica o botão Sair?',
      answer:
        'Ao entrar como Operador, o sistema abre automaticamente no Modo Essencial para aproveitar o máximo da tela com o Claviculário e uma barra única de comandos (Claviculário, Liberar, Devoluções, Perda, Leitura Rápida, Central de Ajuda, Visão Completa e o botão Sair).',
      keywords: 'modo essencial visao completa sair logout padrao operador',
    },
    {
      id: 'faq-op-key-click',
      question: 'O que acontece ao clicar em uma chave no mapa e o que significa o ponto laranja?',
      answer:
        'Clicar em qualquer chave do claviculário abre o painel com todas as ações daquele slot (Retirada Expressa, Reserva, Devolução, Liberação, Perda, QR e Histórico). O colar e ponto laranja identificam Chaves Críticas (Restritas), conforme mostrado na legenda inferior.',
      keywords: 'clicar chave laranja colar critica legenda acoes mapa',
    },
    {
      id: 'faq-op-quick',
      question: 'Como usar a Barra de Operação Rápida com leitor ou teclado?',
      answer:
        'Mantenha o cursor na barra superior da tela do Operador, bipe o QR Code da chave ou digite o PIN e pressione Enter. Se a reserva aguarda retirada, ela é liberada; se a chave está em uso, a devolução é registrada imediatamente.',
      keywords: 'leitura rapida auto-focus bipar qr pin enter balcao',
    },
    {
      id: 'faq-op-loss',
      question: 'Como registrar uma chave perdida ou substituída?',
      answer:
        'Clique em "Perda" no modal da chave ou abra a aba "Perda". O novo código e Tag RFID são sugeridos automaticamente, o telefone é opcional e, ao confirmar, a chave substituta assume o slot imediatamente.',
      keywords: 'chave perdida extravio substituicao bloquear slot telefone opcional',
    },
    {
      id: 'faq-op-express',
      question: 'Como registrar retirada rápida da manutenção sem reserva prévia?',
      answer:
        'No Claviculário, clique em qualquer slot Livre (verde), selecione o técnico ou bipe o crachá na aba "Retirada Rápida (Equipe Interna)" e clique em "Confirmar Retirada Agora". A chave entra em "Em Uso (Manutenção)" com destaque índigo.',
      keywords: 'retirada expressa 1 clique manutencao equipe tecnica sem pin slot livre',
    },
    {
      id: 'faq-op-audit-mode',
      question: 'Como funciona o Modo Auditoria Física (gancho vazio)?',
      answer:
        'Ative "Modo Auditoria Física" na barra de filtros do Claviculário. Clique nos slots Livres que estiverem faltando no gancho físico para marcá-los em âmbar e clique em "Gerar Relatório de Divergências / Regularizar".',
      keywords: 'auditoria fisica conferencia gancho vazio divergencia regularizar retroativo',
    },
    {
      id: 'faq-op-spare-vault',
      question: 'Como funciona o controle de Chaves Reservas guardadas no Cofre (+R)?',
      answer:
        'Chaves que possuem cópia reserva no Cofre exibem um discreto selo +R no gancho (verde-azulado quando guardada no Cofre, laranja se estiver em uso emergencial). Ao clicar na chave no mapa, você pode registrar a retirada emergencial do Cofre, devolvê-la em 1 clique ou promovê-la para chave principal caso a original seja extraviada.',
      keywords: 'chave reserva cofre +r emergencia promover perda devolucao gaveta',
    },
    {
      id: 'faq-op-bundle',
      question: 'Como identificar e conferir um molho com várias chaves no mesmo gancho (×N)?',
      answer:
        'Ganchos que guardam um molho com múltiplas chaves (como quadros elétricos) exibem o selo índigo ×N (ex.: ×4). Ao passar o mouse ou clicar no gancho, aparecem todas as chaves da argola; na busca você pode digitar o nome de qualquer quadro do molho para acender o LED, e na devolução o sistema exibe a lista completa para conferência.',
      keywords: 'molho ×n argola multiplas chaves quadros eletricos conferencia devolucao busca',
    },
    {
      id: 'faq-op-offline',
      question: 'O que fazer se a internet cair no balcão?',
      answer:
        'O ClaviTech muda o indicador para "Modo Local (Offline)" e todas as liberações, devoluções, cobranças e passagens de turno continuam funcionando localmente sem perda de registros.',
      keywords: 'internet cair offline rede local conexao sem internet',
    },
  ],
  administrador: [
    {
      id: 'faq-adm-schedules',
      question: 'Como configurar escalas 12x36, 5x2 ou turnos personalizados dos operadores?',
      answer:
        'Acesse Administrador → Operadores, clique em editar ou no ícone de escala do operador e escolha entre 5x2, 6x1, 12x36, 24x48, 4x2, 5x1, 6x2 ou ciclo personalizado. Também é possível configurar vários operadores em lote e acompanhar a Matriz 14 Dias.',
      keywords: 'escala trabalho 12x36 5x2 6x1 turno lote matriz 14 dias operadores',
    },
    {
      id: 'faq-adm-csv',
      question: 'Como cadastrar várias chaves em lote via Excel ou excluir todas de uma vez?',
      answer:
        'Em Chaves ou Backup, clique em "Modelo Excel" (.xlsx), preencha Código, Sala, Andar, Setor, Crítica e, se desejar, Reserva no Cofre / Local no Cofre e Gabinete/Slot, e clique em "Importar Excel". Para remover todo o inventário antes de uma nova carga, use "Excluir Todas" e confirme na janela de segurança.',
      keywords: 'importar excel xlsx xls csv duplicado planilha modelo lote backup excluir todas confirmacao reserva cofre',
    },
    {
      id: 'faq-adm-spare-vault',
      question: 'Por que as Chaves Reservas não ocupam ganchos próprios no mapa do claviculário?',
      answer:
        'Para manter o sistema leve e fiel à realidade física (onde reservas ficam guardadas em um Cofre separado), cada reserva é vinculada silenciosamente à chave principal via atributo +R. Isso evita duplicar linhas para o solicitante e mantém controle total de emergências, gaveta do Cofre e promoção pós-perda.',
      keywords: 'chave reserva cofre +r ganchos leve inventario gaveta',
    },
    {
      id: 'faq-adm-bundle',
      question: 'Como cadastrar um molho com várias chaves diferentes no mesmo slot (ex.: quadros elétricos)?',
      answer:
        'Ao criar ou editar uma chave (ou alocar um slot Vago / importar Excel), preencha o campo "Molho / Múltiplas Chaves neste Gancho" separando os nomes por ponto e vírgula (ex.: QGBT Principal; QDC Iluminação; Shaft). O slot ganha o selo ×N e todas essas chaves passam a ser localizadas pela busca.',
      keywords: 'molho cadastrar multiplas chaves mesmo gancho slot quadros eletricos excel',
    },
    {
      id: 'faq-adm-whitelabel',
      question: 'Como configurar identidade visual, estrutura de andares e tema padrão?',
      answer:
        'Em Configurações, envie o logotipo da empresa, ajuste a cor primária (--primary-color), escolha o tema padrão (Claro/Escuro) e personalize andares da Sede, Garagem e número de gabinetes.',
      keywords: 'white-label logotipo cor primaria tema claro escuro estrutura andares garagem',
    },
    {
      id: 'faq-adm-servers',
      question: 'Como configurar cobranças automáticas por E-mail, WhatsApp, Webhook ou SMS?',
      answer:
        'Na aba Servidores, habilite o canal desejado, preencha os dados de conexão, personalize a mensagem e use o botão de teste integrado antes de salvar.',
      keywords: 'servidores smtp email whatsapp webhook sms cobranca automatica',
    },
    {
      id: 'faq-adm-backup',
      question: 'Como exportar e restaurar o backup completo em JSON?',
      answer:
        'Na aba Backup, use "Exportar Backup (JSON)" para baixar todo o estado atual do sistema (chaves, reservas, operadores, escalas e auditoria) ou "Restaurar Backup (JSON)" para recuperar um arquivo validado.',
      keywords: 'backup json restaurar exportar snapshot',
    },
  ],
};

const FEATURE_CATEGORIES: ('Todas' | FeatureCategory)[] = [
  'Todas',
  'Chaves & Mapa',
  'Retirada & Devolução',
  'Escalas & Equipe',
  'Auditoria & Perdas',
  'Sistema & Visual',
];

const FEATURE_PORTALS: { id: 'todos' | PortalRole; label: string }[] = [
  { id: 'todos', label: 'Todos os Módulos' },
  { id: 'operador', label: 'Claviculário' },
  { id: 'solicitante', label: 'Solicitante' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'administrador', label: 'Administrador' },
];

function loadChecklistState(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    return {};
  }
}

export function resolveHelpProfileFromPortal(
  portal: PortalRole,
  isAdmin: boolean,
): HelpProfileTab {
  if (portal === 'solicitante') return 'solicitante';
  if (portal === 'administrador') return isAdmin ? 'administrador' : 'operador';
  if (portal === 'dashboard') return isAdmin ? 'administrador' : 'operador';
  return 'operador';
}

interface HelpCenterModalProps {
  isOpen: boolean;
  activePortal: PortalRole;
  isAdmin: boolean;
  state?: KeyVaultState;
  currentUser?: OperatorUser | null;
  isAuthenticated?: boolean;
  canOperatorAccessDashboard?: boolean;
  canOperatorAccessRequester?: boolean;
  onClose: () => void;
  onStartTour: (profile: HelpProfileTab) => void;
  onNavigateToFeature?: (portal: PortalRole, targetSubTab?: string) => void;
}

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  isOpen,
  activePortal,
  isAdmin,
  state,
  currentUser,
  isAuthenticated = false,
  canOperatorAccessDashboard = false,
  canOperatorAccessRequester = false,
  onClose,
  onStartTour,
  onNavigateToFeature,
}) => {
  const resolvedState = state ?? keyVaultEngine.getState();
  const activeProfile = resolveHelpProfileFromPortal(activePortal, isAdmin);
  const isRequesterOnly = activeProfile === 'solicitante';
  const profileMeta = PROFILE_META[activeProfile];
  const currentSteps = TRACK_STEPS[activeProfile];
  const currentFaqs = FAQ_ITEMS_BY_PROFILE[activeProfile];

  const [modalView, setModalView] = useState<HelpModalView>(() =>
    isRequesterOnly ? 'guide' : 'explorer',
  );

  const trainingCompliance = useMemo(() => {
    const activeOps = resolvedState.operators.filter((o) => o.active);
    const ackedIds = new Set((resolvedState.physicalTrainingAcks ?? []).map((a) => a.operatorId));
    const confirmed = activeOps.filter((o) => ackedIds.has(o.id)).length;
    const total = activeOps.length;
    return {
      confirmed,
      total,
      allConfirmed: total > 0 && confirmed === total,
    };
  }, [resolvedState.operators, resolvedState.physicalTrainingAcks]);

  // Interactive Feature Explorer state
  const [explorerSearch, setExplorerSearch] = useState('');
  const [explorerPortalFilter, setExplorerPortalFilter] = useState<'todos' | PortalRole>('todos');
  const [explorerCategoryFilter, setExplorerCategoryFilter] = useState<'Todas' | FeatureCategory>(
    'Todas',
  );
  const [selectedFeatureId, setSelectedFeatureId] = useState<string>(
    SYSTEM_FEATURE_CATALOG[0]?.id ?? '',
  );

  // Onboarding Guide state
  const [stepIndex, setStepIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>(currentFaqs[0]?.id ?? null);
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() =>
    loadChecklistState(),
  );

  // Isolated Simulator States (Zero mutation to real system state)
  const [simScanStage, setSimScanStage] = useState<'idle' | 'scanning' | 'released' | 'returned'>(
    'idle',
  );
  const [simChargeStage, setSimChargeStage] = useState<'idle' | 'ready' | 'sent'>('idle');
  const [simChargeCount, setSimChargeCount] = useState(1);
  const [simMapStage, setSimMapStage] = useState<
    'idle' | 'express_checked_out' | 'audit_flagged' | 'audit_regularized'
  >('idle');

  const [simCsvStage, setSimCsvStage] = useState<'idle' | 'validated'>('idle');
  const [simCriticalStage, setSimCriticalStage] = useState<'idle' | 'justified'>('idle');

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setSearchQuery('');
      setOpenFaqId(FAQ_ITEMS_BY_PROFILE[activeProfile][0]?.id ?? null);
      if (isRequesterOnly) {
        setModalView('guide');
        setExplorerPortalFilter('solicitante');
        setExplorerCategoryFilter('Todas');
        setExplorerSearch('');
      }
    }
  }, [isOpen, activeProfile, isRequesterOnly]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checklist));
    } catch {
      // Ignore storage errors
    }
  }, [checklist]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const canUserReachFeature = (feature: SystemFeatureEntry): boolean => {
    if (feature.accessLevel === 'Todos') {
      if (isAuthenticated && !isAdmin && feature.portal === 'solicitante') {
        return canOperatorAccessRequester;
      }
      return true;
    }
    if (!isAuthenticated) return false;
    if (feature.accessLevel === 'Somente Admin') return isAdmin;
    if (feature.portal === 'dashboard') {
      return isAdmin || canOperatorAccessDashboard;
    }
    return true;
  };

  const scopedCatalog = useMemo(
    () =>
      isRequesterOnly
        ? SYSTEM_FEATURE_CATALOG.filter((feat) => feat.portal === 'solicitante')
        : SYSTEM_FEATURE_CATALOG,
    [isRequesterOnly],
  );

  const visibleCategories = useMemo(() => {
    if (!isRequesterOnly) return FEATURE_CATEGORIES;
    const available = new Set(scopedCatalog.map((f) => f.category));
    return FEATURE_CATEGORIES.filter((cat) => cat === 'Todas' || available.has(cat));
  }, [isRequesterOnly, scopedCatalog]);

  const filteredFeatures = useMemo(() => {
    const tokens = explorerSearch
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/\s+/)
      .filter(Boolean);

    return scopedCatalog.filter((feat) => {
      if (!isRequesterOnly && explorerPortalFilter !== 'todos' && feat.portal !== explorerPortalFilter) {
        return false;
      }
      if (explorerCategoryFilter !== 'Todas' && feat.category !== explorerCategoryFilter) {
        return false;
      }
      if (tokens.length === 0) return true;
      const haystack = `${feat.title} ${feat.summary} ${feat.portalLabel} ${feat.category} ${feat.locationPath.join(' ')} ${feat.whereHint} ${feat.keywords}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return tokens.every((tk) => haystack.includes(tk));
    });
  }, [scopedCatalog, isRequesterOnly, explorerSearch, explorerPortalFilter, explorerCategoryFilter]);

  const activeFeature = useMemo<SystemFeatureEntry | null>(() => {
    if (filteredFeatures.length === 0) return null;
    return (
      filteredFeatures.find((f) => f.id === selectedFeatureId) ?? filteredFeatures[0] ?? null
    );
  }, [filteredFeatures, selectedFeatureId]);

  const safeStepIndex = Math.min(stepIndex, currentSteps.length - 1);
  const currentStep = currentSteps[safeStepIndex];

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (normalizedSearch.length < 2) {
      return {
        steps: [] as { idx: number; step: HelpStep }[],
        faqs: [] as FaqItem[],
      };
    }

    const stepHits: { idx: number; step: HelpStep }[] = [];
    currentSteps.forEach((step, idx) => {
      const haystack = `${step.title} ${step.description} ${step.details.join(' ')} ${step.proTip} ${step.keywords}`.toLowerCase();
      if (haystack.includes(normalizedSearch)) {
        stepHits.push({ idx, step });
      }
    });

    const faqHits = currentFaqs.filter((f) =>
      `${f.question} ${f.answer} ${f.keywords}`.toLowerCase().includes(normalizedSearch),
    );

    return { steps: stepHits.slice(0, 6), faqs: faqHits.slice(0, 4) };
  }, [normalizedSearch, currentSteps, currentFaqs]);

  const completedChecklistCount = useMemo(
    () => IMPLEMENTATION_CHECKLIST.filter((item) => Boolean(checklist[item.id])).length,
    [checklist],
  );

  if (!isOpen) return null;

  const handleSimulateQrScan = () => {
    if (simScanStage === 'scanning') return;
    const nextFinal = simScanStage === 'released' ? 'returned' : 'released';
    setSimScanStage('scanning');
    window.setTimeout(() => {
      setSimScanStage(nextFinal);
    }, 520);
  };

  const handleSimulateCharge = () => {
    if (simChargeStage === 'idle') {
      setSimChargeStage('ready');
    } else {
      setSimChargeStage('sent');
      setSimChargeCount((prev) => prev + 1);
    }
  };

  const toggleChecklistItem = (id: string) => {
    setChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetAllSimulations = () => {
    setSimScanStage('idle');
    setSimChargeStage('idle');
    setSimChargeCount(1);
    setSimMapStage('idle');
    setSimCsvStage('idle');
    setSimCriticalStage('idle');
  };

  const hasAnySimActivity =
    (activeProfile === 'operador' &&
      (simScanStage !== 'idle' || simChargeStage !== 'idle' || simMapStage !== 'idle')) ||
    (activeProfile === 'administrador' &&
      (simCsvStage !== 'idle' || simCriticalStage !== 'idle'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-center-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--primary-color)' }}
            >
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="help-center-title"
                  className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate"
                >
                  {isRequesterOnly
                    ? 'Ajuda · Solicitação de Chaves'
                    : 'Central de Ajuda & Mapa de Funcionalidades'}
                </h2>
                <span className="hidden sm:inline-block rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                  ? / F1
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {isRequesterOnly
                  ? 'Orientações e dúvidas frequentes exclusivas para solicitar, acompanhar e retirar chaves.'
                  : modalView === 'explorer'
                    ? 'Consulte qualquer recurso do sistema, descubra o caminho exato na tela e navegue com 1 clique.'
                    : modalView === 'physical-org'
                      ? 'Guia interativo de organização física 1:1 do claviculário e registro comprobatório de leitura da equipe.'
                      : profileMeta.headerDescription}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartTour(activeProfile);
              }}
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="h-4 w-4 shrink-0" />
              Tour Guiado pela Tela
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Central de Ajuda"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Top Mode Switcher Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-app)] px-5 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setModalView('explorer')}
              style={modalView === 'explorer' ? { backgroundColor: 'var(--primary-color)' } : undefined}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                modalView === 'explorer'
                  ? 'text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              {isRequesterOnly
                ? `Recursos do Solicitante (${scopedCatalog.length})`
                : `Mapa de Funcionalidades (${SYSTEM_FEATURE_CATALOG.length})`}
            </button>

            {!isRequesterOnly && (
              <button
                type="button"
                onClick={() => setModalView('physical-org')}
                style={
                  modalView === 'physical-org'
                    ? { backgroundColor: 'var(--primary-color)' }
                    : undefined
                }
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  modalView === 'physical-org'
                    ? 'text-white shadow-xs'
                    : 'border border-amber-300 bg-amber-50/90 text-amber-900 hover:bg-amber-100/90 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200'
                }`}
              >
                <Award className="h-3.5 w-3.5 shrink-0" />
                <span>Organização Física & Treinamento</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold tabular-nums ${
                    modalView === 'physical-org'
                      ? 'bg-white/20 text-white'
                      : trainingCompliance.allConfirmed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-600 text-white'
                  }`}
                >
                  {trainingCompliance.confirmed}/{trainingCompliance.total}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setModalView('guide')}
              style={modalView === 'guide' ? { backgroundColor: 'var(--primary-color)' } : undefined}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                modalView === 'guide'
                  ? 'text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              {isRequesterOnly
                ? 'Guia do Solicitante'
                : `Guia & Simulador (${profileMeta.label.split(' ')[0]})`}
            </button>
          </div>

          <span className="text-[11px] text-[var(--text-secondary)]">
            Perfil atual:{' '}
            <strong className="text-[var(--text-primary)]">{profileMeta.label}</strong>
          </span>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-[var(--bg-app)]">
          {modalView === 'physical-org' && !isRequesterOnly ? (
            <PhysicalOrgTrainingPanel
              state={resolvedState}
              currentUser={currentUser}
              isAdmin={isAdmin}
            />
          ) : modalView === 'explorer' ? (
            /* INTERACTIVE FEATURE EXPLORER */
            <div className="space-y-4">
              {/* Featured Callout Banner for Physical Organization & Proof-of-Read Training */}
              {activeProfile !== 'solicitante' && (
                <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50/90 via-[var(--bg-surface)] to-[var(--brand-soft-tint)] px-4 py-3.5 dark:border-amber-800/70 dark:from-amber-950/35 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      style={{ backgroundColor: 'var(--primary-color)' }}
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-2xs"
                    >
                      <Award className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Em Destaque · Treinamento Obrigatório da Equipe
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            trainingCompliance.allConfirmed
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-amber-200/80 text-amber-950 dark:bg-amber-900/70 dark:text-amber-200'
                          }`}
                        >
                          {trainingCompliance.confirmed}/{trainingCompliance.total} operadores confirmados
                        </span>
                      </div>
                      <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                        Organização Física do Claviculário em Harmonia com o Sistema
                      </h3>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Aprenda de forma interativa o padrão 1:1 dos ganchos, chaveiro QR/laranja e registre a comprovação de leitura de toda a equipe.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalView('physical-org')}
                    style={{ backgroundColor: 'var(--primary-color)' }}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Abrir Guia & Registrar Leitura
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </div>
              )}

              {/* Instant Search + Portal + Category Filters */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type="text"
                      value={explorerSearch}
                      onChange={(e) => setExplorerSearch(e.target.value)}
                      placeholder={
                        isRequesterOnly
                          ? 'Pesquise no guia do Solicitante: ex. buscar chave, reserva, PIN, prazo de retirada...'
                          : 'Pesquise qualquer funcionalidade: ex. escala 12x36, perda, modo essencial, etiqueta QR, backup, atraso...'
                      }
                      aria-label="Pesquisar funcionalidades do sistema"
                      className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-10 pr-9 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
                    />
                    {explorerSearch && (
                      <button
                        type="button"
                        onClick={() => setExplorerSearch('')}
                        aria-label="Limpar pesquisa"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Portal Scope Switcher */}
                  {!isRequesterOnly && (
                    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1 shrink-0">
                      {FEATURE_PORTALS.map((p) => {
                        const active = explorerPortalFilter === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setExplorerPortalFilter(p.id)}
                            style={active ? { backgroundColor: 'var(--primary-color)' } : undefined}
                            className={`min-h-[32px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? 'text-white'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Category Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleCategories.map((cat) => {
                      const active = explorerCategoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setExplorerCategoryFilter(cat)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--primary-color)] bg-[var(--brand-soft)] text-[var(--primary-color)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>

                  <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                    {filteredFeatures.length} funcionalidade(s)
                  </span>
                </div>
              </div>

              {/* Master-Detail Split: Catalog List + Live GPS Path Inspector */}
              {filteredFeatures.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center space-y-2">
                  <Search className="mx-auto h-8 w-8 text-[var(--text-secondary)] opacity-60" />
                  <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Nenhuma funcionalidade encontrada para os filtros atuais
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setExplorerSearch('');
                      setExplorerPortalFilter('todos');
                      setExplorerCategoryFilter('Todas');
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-1 text-xs font-semibold text-[var(--primary-color)] hover:border-[var(--primary-color)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpar filtros
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
                  {/* Left: Interactive Directory Cards */}
                  <div className="lg:col-span-7 space-y-2 max-h-[54dvh] overflow-y-auto pr-1">
                    {filteredFeatures.map((feat) => {
                      const isSelected = activeFeature?.id === feat.id;
                      const reachable = canUserReachFeature(feat);
                      return (
                        <button
                          key={feat.id}
                          type="button"
                          onClick={() => setSelectedFeatureId(feat.id)}
                          className={`w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[var(--primary-color)] bg-[var(--bg-surface)] shadow-xs ring-1 ring-[var(--primary-color)]/30'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--primary-color)]/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                                  style={{
                                    backgroundColor: 'var(--brand-soft)',
                                    color: 'var(--primary-color)',
                                  }}
                                >
                                  {feat.portalLabel}
                                </span>
                                <span className="rounded-md bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                                  {feat.category}
                                </span>
                                {!reachable && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                    <Lock className="h-2.5 w-2.5" />
                                    {feat.accessLevel}
                                  </span>
                                )}
                              </div>

                              <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                                {feat.title}
                              </h3>
                              <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                                {feat.summary}
                              </p>
                            </div>

                            <ChevronRight
                              className={`mt-1 h-4 w-4 shrink-0 transition-transform ${
                                isSelected
                                  ? 'translate-x-0.5 text-[var(--primary-color)]'
                                  : 'text-[var(--text-secondary)] opacity-60'
                              }`}
                            />
                          </div>

                          {/* Visual Breadcrumb Trail */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5 text-[11px]">
                            <MapPin className="mr-0.5 h-3 w-3 shrink-0 text-[var(--primary-color)]" />
                            {feat.locationPath.map((node, i) => (
                              <React.Fragment key={`${feat.id}-loc-${i}`}>
                                {i > 0 && (
                                  <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-secondary)] opacity-60" />
                                )}
                                <span
                                  className={
                                    i === feat.locationPath.length - 1
                                      ? 'font-bold text-[var(--text-primary)]'
                                      : 'font-medium text-[var(--text-secondary)]'
                                  }
                                >
                                  {node}
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Creative Live Location GPS Inspector */}
                  {activeFeature && (
                    <aside className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 lg:sticky lg:top-0">
                      <div className="space-y-1 border-b border-[var(--border-subtle)] pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--primary-color)]">
                            <MapPin className="h-3.5 w-3.5" />
                            Localização Exata no Sistema
                          </span>
                          <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                            Acesso: {activeFeature.accessLevel}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                          {activeFeature.title}
                        </h3>
                      </div>

                      {/* Visual Hierarchy Path Blueprint */}
                      <div className="rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft-tint)] p-3.5 space-y-2.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--primary-color)]">
                          Rota Passo a Passo na Interface
                        </span>
                        <div className="space-y-2">
                          {activeFeature.locationPath.map((stepNode, idx) => {
                            const isLast = idx === activeFeature.locationPath.length - 1;
                            return (
                              <div key={`${activeFeature.id}-path-${idx}`} className="flex items-start gap-2.5">
                                <div className="flex flex-col items-center">
                                  <span
                                    style={
                                      isLast
                                        ? { backgroundColor: 'var(--primary-color)', color: '#fff' }
                                        : undefined
                                    }
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                                      isLast
                                        ? ''
                                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                  {!isLast && (
                                    <span className="mt-1 h-3 w-px bg-[var(--border-subtle)]" />
                                  )}
                                </div>
                                <span
                                  className={`pt-0.5 text-xs leading-snug ${
                                    isLast
                                      ? 'font-bold text-[var(--text-primary)]'
                                      : 'font-medium text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {stepNode}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">Onde fica: </strong>
                        {activeFeature.whereHint}
                      </p>

                      <div className="space-y-2">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                          Como usar rapidamente
                        </span>
                        <ol className="space-y-1.5">
                          {activeFeature.steps.map((st, idx) => (
                            <li
                              key={st}
                              className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-primary)]"
                            >
                              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--bg-muted)] font-mono text-[10px] font-bold text-[var(--primary-color)]">
                                {idx + 1}
                              </span>
                              <span>{st}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div className="pt-1 border-t border-[var(--border-subtle)]">
                        {activeFeature.id === 'help-physical-organization-training' ? (
                          <button
                            type="button"
                            onClick={() => setModalView('physical-org')}
                            style={{ backgroundColor: 'var(--primary-color)' }}
                            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                          >
                            Abrir Guia Interativo & Registro
                            <ArrowRight className="h-4 w-4 shrink-0" />
                          </button>
                        ) : onNavigateToFeature && canUserReachFeature(activeFeature) ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onNavigateToFeature(
                                activeFeature.portal,
                                activeFeature.targetSubTab,
                              );
                            }}
                            style={{ backgroundColor: 'var(--primary-color)' }}
                            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                          >
                            Ir para este local agora
                            <ArrowRight className="h-4 w-4 shrink-0" />
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
                            <Lock className="h-4 w-4 shrink-0" />
                            <span>
                              Disponível ao acessar o sistema com perfil{' '}
                              <strong>{activeFeature.accessLevel}</strong>.
                            </span>
                          </div>
                        )}
                      </div>
                    </aside>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* STEP-BY-STEP GUIDE, SIMULATOR, CHECKLIST & FAQ */
            <>
              {/* Active Profile Banner + Instant Search Bar */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--brand-border-soft)] bg-[var(--bg-surface)] px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                    >
                      {activeProfile === 'operador' ? (
                        <KeyRound className="h-3.5 w-3.5" />
                      ) : activeProfile === 'administrador' ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        Guia Contextual do Perfil Acessado
                      </span>
                      <span className="block text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                        {profileMeta.label}
                      </span>
                    </div>
                  </div>
                  <span className="rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--primary-color)] tabular-nums">
                    {profileMeta.subtitle}
                  </span>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={profileMeta.searchPlaceholder}
                    aria-label="Buscar no guia da Central de Ajuda"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpar busca de ajuda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Search Instant Results (strictly scoped to activeProfile) */}
                {normalizedSearch.length >= 2 && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--text-primary)]">
                        Resultados em {profileMeta.label} para &quot;{searchQuery}&quot;
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {searchResults.steps.length + searchResults.faqs.length} encontrado(s)
                      </span>
                    </div>

                    {searchResults.steps.length === 0 && searchResults.faqs.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Nenhum tópico encontrado neste perfil. Experimente também consultar o Mapa de Funcionalidades acima.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {searchResults.steps.map(({ idx, step }) => (
                          <button
                            key={step.id}
                            type="button"
                            onClick={() => {
                              setStepIndex(idx);
                              setSearchQuery('');
                            }}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 text-left transition-colors hover:border-[var(--primary-color)] cursor-pointer"
                          >
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--primary-color)]">
                              Etapa {idx + 1} · {profileMeta.label}
                            </span>
                            <span className="mt-0.5 block text-xs font-bold text-[var(--text-primary)]">
                              {step.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-[var(--text-secondary)]">
                              {step.description}
                            </span>
                          </button>
                        ))}
                        {searchResults.faqs.map((faq) => (
                          <button
                            key={faq.id}
                            type="button"
                            onClick={() => {
                              setOpenFaqId(faq.id);
                              setSearchQuery('');
                            }}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 text-left transition-colors hover:border-[var(--primary-color)] cursor-pointer"
                          >
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                              Pergunta Frequente (FAQ)
                            </span>
                            <span className="mt-0.5 block text-xs font-bold text-[var(--text-primary)]">
                              {faq.question}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Interactive Stepper + Vector Illustration */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {currentSteps.map((st, idx) => {
                      const active = idx === safeStepIndex;
                      const completed = idx < safeStepIndex;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setStepIndex(idx)}
                          style={active ? { backgroundColor: 'var(--primary-color)' } : undefined}
                          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'text-white'
                              : completed
                                ? 'bg-[var(--brand-soft)] text-[var(--primary-color)]'
                                : 'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="font-mono tabular-nums">Passo {idx + 1}</span>
                        </button>
                      );
                    })}
                  </div>

                  <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                    Etapa {safeStepIndex + 1} de {currentSteps.length}
                  </span>
                </div>

                <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
                  <div className="lg:col-span-7 space-y-3.5">
                    <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      {currentStep.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {currentStep.description}
                    </p>

                    <ul className="space-y-2">
                      {currentStep.details.map((line) => (
                        <li
                          key={line}
                          className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-primary)]"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft)] p-3.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-[var(--primary-color)]">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                        <span>Dica Pro</span>
                      </div>
                      <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                        {currentStep.proTip}
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-3">
                    <OnboardingIllustration id={currentStep.illustration} />
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={safeStepIndex === 0}
                        onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Anterior
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setStepIndex((prev) =>
                            prev + 1 < currentSteps.length ? prev + 1 : 0,
                          )
                        }
                        style={{ backgroundColor: 'var(--primary-color)' }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                      >
                        {safeStepIndex + 1 < currentSteps.length ? (
                          <>
                            Próximo Passo
                            <ChevronRight className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Reiniciar Trilha
                            <RotateCcw className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Profile-Tailored Interactive Simulator (Zero mutation to real data - hidden for solicitante) */}
              {activeProfile !== 'solicitante' && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Play className="h-4 w-4 text-[var(--primary-color)]" />
                        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                          {activeProfile === 'operador' ? 'Simulador de Balcão' : 'Simulador de Governança'}
                        </h3>
                        <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary-color)]">
                          Pratique sem Alterar Dados
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {activeProfile === 'operador'
                          ? 'Experimente a reação do sistema em ambiente isolado antes de atender no balcão real.'
                          : 'Simule a validação de planilha CSV e a auditoria de chaves críticas em ambiente isolado.'}
                      </p>
                    </div>

                    {hasAnySimActivity && (
                      <button
                        type="button"
                        onClick={resetAllSimulations}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reiniciar Simulação
                      </button>
                    )}
                  </div>

                  {activeProfile === 'operador' && (
                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                              <QrCode className="h-4 w-4 text-[var(--primary-color)]" />
                              Leitura Rápida (QR / PIN)
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              CH-004
                            </span>
                          </div>

                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs space-y-1 transition-all duration-200">
                            {simScanStage === 'idle' && (
                              <p className="text-[var(--text-secondary)]">
                                Status simulado:{' '}
                                <strong className="text-amber-600 dark:text-amber-400">
                                  Reserva Aprovada (PIN 482910)
                                </strong>
                                . Clique abaixo para simular o bipe.
                              </p>
                            )}
                            {simScanStage === 'scanning' && (
                              <p className="flex items-center gap-2 font-mono font-semibold text-[var(--primary-color)]">
                                <ScanLine className="h-4 w-4 animate-pulse" />
                                Processando código QR KEYVAULT:CH-004...
                              </p>
                            )}
                            {simScanStage === 'released' && (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  Liberação automática simulada!
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  CH-004 mudou para <strong>Em Uso</strong> com confirmação. Clique novamente para simular a devolução.
                                </p>
                              </div>
                            )}
                            {simScanStage === 'returned' && (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-[var(--primary-color)]">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  Devolução instantânea simulada!
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  Retorno concluído para o Slot 004, liberando a chave imediatamente no claviculário.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleSimulateQrScan}
                          style={{ backgroundColor: 'var(--primary-color)' }}
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                        >
                          <ScanLine className="h-3.5 w-3.5 shrink-0" />
                          {simScanStage === 'released'
                            ? 'Simular Bipe de Devolução'
                            : 'Simular Bipe de QR Code'}
                        </button>
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                              <Wrench className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                              Mapa: 1 Clique & Auditoria
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              Slot A-012
                            </span>
                          </div>

                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs space-y-1 transition-all duration-200">
                            {simMapStage === 'idle' && (
                              <p className="text-[var(--text-secondary)]">
                                Slot <strong>A-012 (Casa de Máquinas)</strong> consta como Livre. Teste a Retirada Expressa ou uma Divergência de Auditoria.
                              </p>
                            )}
                            {simMapStage === 'express_checked_out' && (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-indigo-600 dark:text-indigo-300">
                                  <Wrench className="h-4 w-4 shrink-0" />
                                  Em Uso (Manutenção) · LED Ativo
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  Retirada em 1 clique registrada para <strong>Equipe Técnica</strong> sem PIN. O slot ganhou borda índigo no mapa.
                                </p>
                              </div>
                            )}
                            {simMapStage === 'audit_flagged' && (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                                  Divergência: Faltando no Gancho
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  Slot destacado em âmbar na conferência física. Clique abaixo para regularizar retroativamente.
                                </p>
                              </div>
                            )}
                            {simMapStage === 'audit_regularized' && (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  Divergência regularizada na auditoria!
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  Chave atribuída retroativamente ao técnico e ocorrência registrada na trilha de <strong>Auditoria Física</strong>.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSimMapStage('express_checked_out')}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-700 cursor-pointer"
                          >
                            <Wrench className="h-3.5 w-3.5 shrink-0" />
                            1 Clique
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSimMapStage((prev) =>
                                prev === 'audit_flagged' ? 'audit_regularized' : 'audit_flagged',
                              )
                            }
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-amber-600 px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-amber-700 cursor-pointer"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                            {simMapStage === 'audit_flagged' ? 'Regularizar' : 'Auditoria'}
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                              <AlertTriangle className="h-4 w-4 text-red-500" />
                              Cobrança de Atraso
                            </span>
                            <span className="font-mono text-[10px] font-bold text-red-600 dark:text-red-400">
                              {simChargeCount}x cobrado
                            </span>
                          </div>

                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs space-y-1 transition-all duration-200">
                            {simChargeStage === 'idle' && (
                              <p className="text-[var(--text-secondary)]">
                                Exemplo: <strong>CH-019 (Subestação)</strong> está em atraso há 42 min. Clique para simular a cobrança.
                              </p>
                            )}
                            {simChargeStage === 'ready' && (
                              <div className="space-y-1">
                                <p className="font-semibold text-[var(--text-primary)]">
                                  Mensagem pronta para WhatsApp / Teams:
                                </p>
                                <p className="rounded bg-[var(--bg-muted)] p-2 font-mono text-[10px] text-[var(--text-secondary)]">
                                  &quot;Olá! Consta atraso na devolução da chave CH-019 (Subestação). Favor retornar à portaria.&quot;
                                </p>
                              </div>
                            )}
                            {simChargeStage === 'sent' && (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  Cobrança registrada na linha do tempo!
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  Contador atualizado para <strong>{simChargeCount} cobranças</strong> com data e hora gravadas na auditoria simulada.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleSimulateCharge}
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5 shrink-0" />
                          {simChargeStage === 'ready'
                            ? 'Registrar Cobrança Simulada'
                            : 'Simular Cobrança de Atraso'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeProfile === 'administrador' && (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                              <FileSpreadsheet className="h-4 w-4 text-[var(--primary-color)]" />
                              Validação em Lote (CSV)
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              modelo-chaves.csv
                            </span>
                          </div>

                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs space-y-1">
                            {simCsvStage === 'idle' ? (
                              <p className="text-[var(--text-secondary)]">
                                Simule o envio de uma planilha com 4 linhas (incluindo 1 código já existente) para ver a prevenção contra duplicidade.
                              </p>
                            ) : (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  3 novas chaves validadas · 1 duplicada ignorada
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  CH-301, CH-302 e CH-303 receberiam slots automáticos; CH-004 seria preservada sem sobrescrever histórico.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setSimCsvStage((prev) => (prev === 'idle' ? 'validated' : 'idle'))
                          }
                          style={{ backgroundColor: 'var(--primary-color)' }}
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                          {simCsvStage === 'idle'
                            ? 'Simular Importação CSV'
                            : 'Limpar Simulação CSV'}
                        </button>
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                              <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                              Política de Chave Crítica
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              CH-001 · Data Center
                            </span>
                          </div>

                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs space-y-1">
                            {simCriticalStage === 'idle' ? (
                              <p className="text-[var(--text-secondary)]">
                                Quando marcada como <strong>Chave Crítica / Acesso Restrito</strong>, a portaria só conclui a entrega após informar o Motivo / OS.
                              </p>
                            ) : (
                              <div className="space-y-1">
                                <p className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                                  <ShieldCheck className="h-4 w-4 shrink-0" />
                                  Justificativa gravada na auditoria: OS #9482
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  A justificativa fica visível na linha do tempo individual de CH-001 e nos relatórios CSV exportados.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setSimCriticalStage((prev) => (prev === 'idle' ? 'justified' : 'idle'))
                          }
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          {simCriticalStage === 'idle'
                            ? 'Simular Bloqueio e Registro OS'
                            : 'Reiniciar Política Simulada'}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Bottom Row: Implementation Checklist (Admin ONLY) + Profile-Scoped FAQ Accordion */}
              <div className="grid gap-5 lg:grid-cols-12">
                {activeProfile === 'administrador' && (
                  <section className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                          Checklist de Implantação
                        </h3>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Progresso salvo automaticamente no navegador.
                        </p>
                      </div>
                      <span className="rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--primary-color)] tabular-nums shrink-0">
                        {completedChecklistCount}/{IMPLEMENTATION_CHECKLIST.length}
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.round((completedChecklistCount / IMPLEMENTATION_CHECKLIST.length) * 100)}%`,
                          backgroundColor: 'var(--primary-color)',
                        }}
                      />
                    </div>

                    <div className="space-y-2">
                      {IMPLEMENTATION_CHECKLIST.map((item) => {
                        const checked = Boolean(checklist[item.id]);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleChecklistItem(item.id)}
                            className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                              checked
                                ? 'border-[var(--brand-border-soft)] bg-[var(--brand-soft-tint)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--primary-color)]'
                            }`}
                          >
                            <span
                              style={checked ? { backgroundColor: 'var(--primary-color)' } : undefined}
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-transparent text-white'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                            <div className="min-w-0">
                              <span
                                className={`block text-xs font-semibold ${
                                  checked
                                    ? 'line-through text-[var(--text-secondary)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {item.label}
                              </span>
                              <span className="block text-[10px] text-[var(--text-secondary)]">
                                {item.hint}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                <section
                  className={`${
                    activeProfile === 'administrador' ? 'lg:col-span-7' : 'lg:col-span-12'
                  } rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Dúvidas Rápidas (FAQ) · {profileMeta.label}
                      </h3>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Respostas diretas para situações comuns deste perfil.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary-color)]">
                      {activeProfile === 'operador' ? (
                        <UserCheck className="h-3.5 w-3.5" />
                      ) : activeProfile === 'administrador' ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Suporte Integrado
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                    {currentFaqs.map((faq) => {
                      const isExpanded = openFaqId === faq.id;
                      return (
                        <div key={faq.id}>
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => setOpenFaqId(isExpanded ? null : faq.id)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold text-[var(--text-primary)] hover:text-[var(--primary-color)] cursor-pointer"
                          >
                            <span>{faq.question}</span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
                                isExpanded ? 'rotate-180 text-[var(--primary-color)]' : ''
                              }`}
                            />
                          </button>
                          {isExpanded && (
                            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {faq.answer}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
