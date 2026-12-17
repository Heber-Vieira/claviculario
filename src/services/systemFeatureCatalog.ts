import type { PortalRole } from '../types/keyVault';

export type FeatureCategory =
  | 'Chaves & Mapa'
  | 'Retirada & Devolução'
  | 'Escalas & Equipe'
  | 'Auditoria & Perdas'
  | 'Sistema & Visual';

export type FeatureAccessLevel = 'Todos' | 'Operador e Admin' | 'Somente Admin';

export interface SystemFeatureEntry {
  id: string;
  title: string;
  summary: string;
  portal: PortalRole;
  portalLabel: string;
  category: FeatureCategory;
  accessLevel: FeatureAccessLevel;
  locationPath: string[];
  whereHint: string;
  steps: string[];
  targetSubTab?: string;
  keywords: string;
}

export const SYSTEM_FEATURE_CATALOG: SystemFeatureEntry[] = [
  // OPERADOR (MODO ESSENCIAL & VISÃO COMPLETA)
  {
    id: 'op-essential-mode',
    title: 'Modo Essencial (Padrão do Operador) e Visão Completa',
    summary:
      'Interface minimalista padrão ao entrar como Operador, com barra única de comandos, máximo espaço para o claviculário e botão Sair.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Sistema & Visual',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Barra Superior', 'Botões "Visão Completa" / "Modo Essencial" e "Sair"'],
    whereHint:
      'Ao entrar com perfil Operador, o Modo Essencial já abre automaticamente. Use o botão "Visão Completa" para expandir cabeçalho, Passagem de Turno, Relatório e QR do Solicitante.',
    steps: [
      'Entre no sistema como Operador para abrir direto no Modo Essencial.',
      'Alterne entre Claviculário, Liberar, Devoluções e Perda na barra única do topo.',
      'Clique em "Visão Completa" quando precisar de ferramentas extras ou em "Sair" para encerrar a sessão.',
    ],
    targetSubTab: 'minimal-view',
    keywords: 'modo essencial visao completa minimalista padrao operador sair logout tela cheia',
  },
  {
    id: 'op-quick-scan',
    title: 'Leitura Rápida (QR Code ou PIN com Auto-Focus)',
    summary:
      'Libere chaves agendadas ou registre devoluções instantaneamente bipando o QR Code da chave ou digitando o PIN + Enter.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Retirada & Devolução',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Barra de Comando / Operação Rápida', 'Campo "Bipar QR ou digitar PIN + Enter"'],
    whereHint:
      'Fica sempre visível no topo da tela do Operador (tanto no Modo Essencial quanto na Visão Completa), além do botão "Ler QR" para usar a câmera.',
    steps: [
      'Mantenha o cursor no campo de leitura rápida (ele recebe foco automático).',
      'Bipe o QR Code da chave/reserva ou digite o PIN de 6 dígitos e pressione Enter.',
      'Se a chave estiver aguardando retirada, ela é liberada; se estiver em uso, a devolução é registrada.',
    ],
    targetSubTab: 'locator',
    keywords: 'leitura rapida bipar qr code camera pin auto-focus scanner enter liberar devolver',
  },
  {
    id: 'op-cabinet-click-actions',
    title: 'Mapa do Claviculário e Ações ao Clicar na Chave',
    summary:
      'Visualize todos os gabinetes (A, B, C...) com legenda interativa na parte inferior e execute todas as ações clicando diretamente em qualquer chave.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Chaves & Mapa',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Aba "Claviculário"', 'Clique em qualquer gancho / chave do painel'],
    whereHint:
      'No mapa visual do Claviculário, clique em um slot Livre para Retirada Expressa / Reserva ou em um slot Em Uso / Reservado / Atrasado para Devolução, Liberação, Perda, QR e Histórico.',
    steps: [
      'Use os filtros discretos no topo do gabinete (Gabinete, Busca, Andar e Todas/Livres/Em Uso).',
      'Consulte a legenda na parte inferior do gabinete (incluindo o colar e ponto laranja para Chave Crítica e luz para LED Ativo).',
      'Clique sobre o slot desejado para abrir o painel completo de ações daquela chave.',
    ],
    targetSubTab: 'locator',
    keywords: 'mapa claviculario clicar chave legenda laranja critica led gancho gabinete filtro',
  },
  {
    id: 'op-express-checkout',
    title: 'Retirada Expressa em 1 Clique (Equipe Técnica)',
    summary:
      'Entregue chaves diretamente a técnicos ou equipe interna sem precisar de reserva prévia ou PIN.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Retirada & Devolução',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Aba "Claviculário"', 'Clicar em slot Livre', 'Aba "Retirada Rápida (Equipe Interna)"'],
    whereHint:
      'Clique em qualquer chave verde (Livre) no mapa do Claviculário para abrir a janela de Retirada Expressa de 1 clique.',
    steps: [
      'Clique no slot Livre desejado dentro do mapa do Claviculário.',
      'Escolha o técnico/operador em 1 clique ou bipe o crachá e defina o prazo previsto.',
      'Confirme a retirada: a chave entra em status "Em Uso (Manutenção)" com destaque índigo.',
    ],
    targetSubTab: 'locator',
    keywords: 'retirada expressa 1 clique equipe tecnica manutencao cracha sem pin slot livre',
  },
  {
    id: 'op-release-queue',
    title: 'Fila de Liberação e Justificativa de Chaves Críticas',
    summary:
      'Valide o PIN do solicitante, leia o QR Code obrigatório e exija Ordem de Serviço ou motivo em chaves restritas.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Retirada & Devolução',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Aba "Liberar"', 'Validar PIN / Ler QR'],
    whereHint:
      'Disponível na aba "Liberar" (no Modo Essencial e na Visão Completa), com busca por chave, solicitante, matrícula ou PIN.',
    steps: [
      'Acesse a aba "Liberar" para ver todas as reservas aprovadas aguardando retirada.',
      'Valide o PIN informado pelo colaborador e conclua a leitura do QR Code.',
      'Para chaves marcadas como Críticas/Restritas, informe o Motivo ou Ordem de Serviço antes de concluir.',
    ],
    targetSubTab: 'release',
    keywords: 'liberar fila aprovada pin chave critica restrita justificativa ordem servico qr',
  },
  {
    id: 'op-return-and-overdue',
    title: 'Devoluções, Terceiros, Prorrogação (+1h) e Cobrança',
    summary:
      'Registre devoluções normais ou por terceiros, prorrogue prazos em +1h e envie cobranças de atraso por WhatsApp, E-mail ou SMS.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Retirada & Devolução',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Aba "Devoluções"', 'Botões "Devolver / Ler QR", "+1h" e "Cobrar"'],
    whereHint:
      'Na aba "Devoluções" (ou pelo alerta vermelho "em atraso" no Modo Essencial), filtre por chaves em uso ou atrasadas.',
    steps: [
      'Abra a aba "Devoluções" ou clique no alerta vermelho de chaves em atraso.',
      'Clique em "Devolver / Ler QR" (marcando devolução por terceiro se outra pessoa entregou).',
      'Em caso de atraso, clique em "+1h" para prorrogar ou em "Cobrar" para acionar os canais de cobrança.',
    ],
    targetSubTab: 'return',
    keywords: 'devolucao terceiro prorrogar +1h atraso cobrar whatsapp email sms alerta',
  },
  {
    id: 'op-physical-audit',
    title: 'Modo Auditoria Física (Conferência de Ganchos)',
    summary:
      'Destaque chaves livres, sinalize ganchos fisicamente vazios em âmbar e regularize divergências retroativamente.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Auditoria & Perdas',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Aba "Claviculário"', 'Botão "Modo Auditoria Física"'],
    whereHint:
      'Na barra de filtros acima do gabinete de chaves (Visão Completa ou modo expandido do filtro), ative "Modo Auditoria Física".',
    steps: [
      'Ative "Modo Auditoria Física" no topo do Claviculário para destacar todos os slots Livres.',
      'Clique nos slots cujo gancho físico esteja vazio para marcá-los como divergência em âmbar.',
      'Abra o relatório de divergências para atribuir retroativamente ao técnico ou registrar ocorrência.',
    ],
    targetSubTab: 'locator',
    keywords: 'auditoria fisica gancho vazio divergencia conferencia regularizar retroativo',
  },
  {
    id: 'op-loss-replacement',
    title: 'Registro de Perda, Promoção de Reserva do Cofre e Substituição',
    summary:
      'Registre extravio de chave vinculando o responsável, podendo promover com 1 clique a cópia reserva do Cofre para chave principal no mesmo slot.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Auditoria & Perdas',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Aba "Perda" (ou clique na chave > "Perda")', 'Formulário de Substituição'],
    whereHint:
      'Disponível diretamente na aba "Perda" ou clicando no botão "Perda" dentro de qualquer chave no mapa.',
    steps: [
      'Clique em uma chave no mapa e selecione "Perda", ou abra a aba "Perda" diretamente.',
      'Se a sala tiver cópia reserva guardada no Cofre, deixe marcada a opção de promover a reserva para assumir o gancho na hora.',
      'Informe o motivo da ocorrência e clique em "Registrar Perda e Substituir".',
    ],
    targetSubTab: 'loss',
    keywords: 'perda extravio substituir chave nova tag rfid ocorrencia responsavel reserva cofre promover',
  },
  {
    id: 'op-spare-key-vault',
    title: 'Controle de Chaves Reservas no Cofre (+R)',
    summary:
      'Gerencie cópias reservas guardadas no Cofre sem duplicar ganchos ou poluir a tela do solicitante, com saída emergencial, devolução em 1 clique e trilha na auditoria.',
    portal: 'operador',
    portalLabel: 'Claviculário & Admin',
    category: 'Chaves & Mapa',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação → Claviculário (Selo +R)', 'Administrador → Chaves (Ativar Reserva no Cofre)'],
    whereHint:
      'Chaves com cópia reserva exibem o selo +R no gancho (verde-azulado no Cofre ou laranja em uso emergencial). Clique no slot para retirar ou devolver a cópia ao Cofre.',
    steps: [
      'Em Administração → Chaves (ou ao alocar um slot Vago / importar Excel), ative "Possui Chave Reserva no Cofre" e informe a gaveta/local.',
      'No Claviculário, clique em uma chave com selo +R para registrar a retirada emergencial do Cofre informando responsável e motivo.',
      'Ao retornar a cópia para o Cofre, clique na chave e selecione "Devolver ao Cofre" (ou consulte tudo no filtro "Chaves Reservas (Cofre)" da Auditoria).',
    ],
    targetSubTab: 'locator',
    keywords: 'chave reserva cofre +r gaveta emergencia retirar devolver auditoria sem duplicar',
  },
  {
    id: 'op-key-bundle-ring',
    title: 'Molho / Múltiplas Chaves no Mesmo Gancho (×N)',
    summary:
      'Agrupe chaves diferentes presas na mesma argola (ex.: quadros elétricos) sob um único slot, com busca por qualquer sub-chave e conferência na devolução.',
    portal: 'operador',
    portalLabel: 'Claviculário & Admin',
    category: 'Chaves & Mapa',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação → Claviculário (Selo ×N)', 'Administrador → Chaves (Campo "Molho / Múltiplas Chaves")'],
    whereHint:
      'Ganchos configurados com molho exibem o selo índigo ×N (ex.: ×4). Passe o mouse, clique no gancho ou confirme a devolução para ver todas as chaves da argola.',
    steps: [
      'Em Administração → Chaves (ou no slot Vago / planilha Excel), liste as chaves do molho separadas por ";" (ex.: QGBT Principal; QDC Iluminação).',
      'No Claviculário ou Solicitante, busque pelo nome de qualquer quadro do molho para localizar e acender o LED do slot.',
      'Ao devolver um molho, confira a lista exibida na janela de devolução para garantir que nenhuma chave se soltou da argola.',
    ],
    targetSubTab: 'locator',
    keywords: 'molho ×n multiplas chaves argola quadros eletricos qgbt qdc conferencia devolucao busca',
  },
  {
    id: 'op-handover-report',
    title: 'Passagem de Turno, Relatório Operacional e QR do Solicitante',
    summary:
      'Formalize a troca de plantão, imprima/exporte relatórios operacionais e exiba o QR Code de parede para autoatendimento.',
    portal: 'operador',
    portalLabel: 'Claviculário',
    category: 'Sistema & Visual',
    accessLevel: 'Operador e Admin',
    locationPath: ['Operação do Claviculário', 'Visão Completa', 'Cabeçalho Superior ("Passagem de Turno") e Barra de Ações ("Relatório" / "QR Code")'],
    whereHint:
      'Se estiver no Modo Essencial, clique em "Visão Completa" para acessar "Passagem de Turno", "Relatório" e "QR Code do Solicitante".',
    steps: [
      'Na Visão Completa do Operador, clique em "Passagem de Turno" no cabeçalho superior.',
      'Use o botão "Relatório" para gerar resumo impresso/PDF ou exportação CSV da movimentação.',
      'Clique em "QR Code do Solicitante" para abrir o cartaz de autoatendimento da portaria.',
    ],
    targetSubTab: 'full-view',
    keywords: 'passagem de turno relatorio pdf impressao qr code solicitante parede visao completa',
  },

  // SOLICITANTE
  {
    id: 'req-search-availability',
    title: 'Busca Inteligente de Chaves e Sugestão de Alternativas',
    summary:
      'Pesquise chaves por sala, código, andar, setor ou slot e receba alternativas automáticas caso o horário esteja ocupado.',
    portal: 'solicitante',
    portalLabel: 'Solicitante',
    category: 'Chaves & Mapa',
    accessLevel: 'Todos',
    locationPath: ['Portal do Solicitante', 'Formulário de Solicitação', 'Campo "Chave / Local"'],
    whereHint:
      'Na tela inicial pública (Portal do Solicitante), utilize o buscador no topo do formulário para filtrar chaves por andar, nome ou código.',
    steps: [
      'Digite o nome da sala, andar ou código da chave no campo "Chave / Local".',
      'Confira no painel lateral a localização exata (gabinete, slot e andar) e disponibilidade.',
      'Se houver conflito de horário, selecione uma das chaves ou janelas livres sugeridas.',
    ],
    keywords: 'solicitante buscar chave sala andar disponibilidade conflito alternativa',
  },
  {
    id: 'req-booking-pin-qr',
    title: 'Reserva Rápida com Geração de PIN e QR Code',
    summary:
      'Solicite uma chave informando dados corporativos e receba na hora o PIN de 6 dígitos e QR Code para retirada junto aos operadores.',
    portal: 'solicitante',
    portalLabel: 'Solicitante',
    category: 'Retirada & Devolução',
    accessLevel: 'Todos',
    locationPath: ['Portal do Solicitante', 'Formulário "Nova Reserva"', 'Botão "Confirmar Reserva"'],
    whereHint:
      'Preencha seus dados no Portal do Solicitante e confirme para gerar o comprovante com PIN e QR Code (validade de 1 hora / 60 min para retirada).',
    steps: [
      'Informe nome completo, matrícula, setor, e-mail, telefone e duração prevista.',
      'Clique em "Confirmar Reserva" para aprovação automática quando não houver conflito.',
      'No horário agendado, acione os operadores da sala de operação pelo interfone e informe seu PIN ou QR Code em até 60 minutos (1 hora).',
    ],
    keywords: 'reserva rapida pin 6 digitos qr code solicitante 60 minutos 1 hora retirada',
  },
  {
    id: 'req-my-keys-cancel',
    title: 'Minhas Chaves, Consulta de PIN e Cancelamento',
    summary:
      'Consulte suas reservas ativas, chaves em posse, prazo de devolução e cancele reservas antes de ir à portaria.',
    portal: 'solicitante',
    portalLabel: 'Solicitante',
    category: 'Retirada & Devolução',
    accessLevel: 'Todos',
    locationPath: ['Portal do Solicitante', 'Card inferior "Minhas Chaves e Reservas"'],
    whereHint:
      'Role abaixo do formulário no Portal do Solicitante ou informe sua matrícula para listar suas reservas e chaves em posse.',
    steps: [
      'Digite sua matrícula no campo de consulta do card "Minhas Chaves e Reservas".',
      'Visualize seu PIN, QR Code, status e horário limite de devolução.',
      'Caso não vá retirar a chave, clique em "Cancelar Reserva" para liberá-la imediatamente.',
    ],
    keywords: 'minhas chaves cancelar reserva consultar pin matricula autoatendimento',
  },

  // DASHBOARD EXECUTIVO
  {
    id: 'dash-kpis-analytics',
    title: 'Dashboard Executivo, Ocupação e Alertas de Pendência',
    summary:
      'Monitore em tempo real chaves disponíveis, em uso, atrasadas, ocupação por gabinete/andar e histórico recente de ocorrências.',
    portal: 'dashboard',
    portalLabel: 'Dashboard',
    category: 'Auditoria & Perdas',
    accessLevel: 'Operador e Admin',
    locationPath: ['Menu Lateral', 'Módulo "Dashboard"'],
    whereHint:
      'Disponível no menu lateral para Administradores (ou para Operadores quando o acesso ao Dashboard estiver habilitado nas Configurações).',
    steps: [
      'Acesse "Dashboard" pelo menu lateral esquerdo.',
      'Analise os cartões de KPI, ocupação por gabinete e distribuição por andar.',
      'Exporte relatórios em CSV ou clique diretamente nos alertas para agir na operação.',
    ],
    keywords: 'dashboard executivo kpi grafico ocupacao gabinete andar relatorio csv ocorrencias',
  },

  // ADMINISTRADOR
  {
    id: 'adm-work-schedules',
    title: 'Escalas de Trabalho dos Operadores (12x36, 5x2, 6x1 e mais)',
    summary:
      'Configure escalas individuais ou em lote com suporte a 12x36, 5x2, 6x1, 24x48, ciclos personalizados, matriz de 14 dias e bloqueio de turno.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Escalas & Equipe',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Operadores"', 'Editar Operador / Escala · Visão "Matriz 14 Dias" · "Configurar em Lote"'],
    whereHint:
      'Em Administração > Operadores, clique no ícone de relógio/edição de um operador, alterne para a grade de Escalas ou configure vários operadores em lote.',
    steps: [
      'Acesse Administrador → Operadores e clique para criar ou editar um operador.',
      'Selecione o modelo de escala (5x2, 6x1, 12x36 par/ímpar, 24x48, 4x2, 5x1, 6x2 ou personalizado), horários e intervalos.',
      'Ative o controle de acesso por horário se quiser restringir o login fora da escala e acompanhe a cobertura na Matriz 14 Dias.',
    ],
    targetSubTab: 'operators',
    keywords: 'escala trabalho 12x36 5x2 6x1 24x48 horario turno matriz 14 dias lote bloqueio operador',
  },
  {
    id: 'adm-operators-permissions',
    title: 'Cadastro de Operadores, PINs e Permissões de Acesso',
    summary:
      'Gerencie operadores da portaria e administradores, defina PINs de acesso e ative ou desative cadastros.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Escalas & Equipe',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Operadores"', 'Botão "+ Novo Operador"'],
    whereHint:
      'Em Administração > Operadores, crie novos acessos de Operador ou Administrador, redefina PINs e acompanhe o status ao vivo na escala.',
    steps: [
      'Abra Administrador → Operadores.',
      'Clique em "+ Novo Operador" para definir nome, matrícula, e-mail, perfil e PIN.',
      'Ative, inative ou edite permissões de acesso a qualquer momento.',
    ],
    targetSubTab: 'operators',
    keywords: 'operadores cadastro pin perfil administrador permissao ativar inativar equipe',
  },
  {
    id: 'adm-keys-critical-slots',
    title: 'Gestão de Chaves, Chaves Críticas, Excel e Exclusão em Lote',
    summary:
      'Cadastre, edite ou exclua chaves individualmente ou em lote (via Excel ou "Excluir Todas"), com confirmação obrigatória em toda exclusão.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Chaves & Mapa',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Chaves" (ou clique em "Vago" no mapa em Claviculário)'],
    whereHint:
      'Gerencie o inventário na aba "Chaves" (com botões Modelo Excel, Importar Excel, Nova Chave e Excluir Todas) ou clique em um slot pontilhado "Vago" no mapa do Claviculário.',
    steps: [
      'Acesse Administrador → Chaves para cadastrar manualmente ou importar em lote via planilha Excel (.xlsx / .xls).',
      'Use "Excluir" na linha ou "Excluir Todas" no topo para limpar o inventário com confirmação explícita.',
      'Para ocupar um gancho vazio no armário, clique direto no slot "Vago" do mapa na página Claviculário.',
    ],
    targetSubTab: 'keys',
    keywords: 'chaves cadastro editar critica restrita alocar slot vago gancho rfid excel excluir todas confirmacao',
  },
  {
    id: 'adm-qr-labels',
    title: 'Impressão de Etiquetas QR Code em Lote',
    summary:
      'Gere e imprima folhas organizadas com QR Code, código, sala e andar para identificar todos os chaveiros físicos.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Chaves & Mapa',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Etiquetas"', 'Filtro por Andar / Seleção e "Imprimir"'],
    whereHint:
      'Em Administração > Etiquetas, filtre as chaves desejadas e imprima direto em papel adesivo A4.',
    steps: [
      'Abra Administrador → Etiquetas.',
      'Filtre por andar ou selecione chaves específicas para a impressão.',
      'Clique em imprimir para gerar os cartões com QR Code prontos para corte ou adesivo.',
    ],
    targetSubTab: 'qr-labels',
    keywords: 'etiquetas qr code imprimir lote chaveiro adesivo a4',
  },
  {
    id: 'adm-losses-audit',
    title: 'Histórico de Perdas e Trilha Completa de Auditoria',
    summary:
      'Consulte todas as substituições por extravio e filtre o log completo de eventos (retiradas, devoluções, auditoria física e perdas).',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Auditoria & Perdas',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Abas "Perdas" e "Auditoria"'],
    whereHint:
      'As abas "Perdas" e "Auditoria" dentro de Administração reúnem todo o histórico rastreável com busca, filtros por tipo de evento e exportação.',
    steps: [
      'Acesse Administrador → Perdas para conferir chave antiga, nova chave substituta e responsável.',
      'Acesse Administrador → Auditoria para filtrar ações por tipo (Liberação, Devolução, Auditoria Física, Perda).',
      'Exporte os dados ou consulte detalhes de qualquer chave em segundos.',
    ],
    targetSubTab: 'audit',
    keywords: 'auditoria log historico perdas substituicoes rastreabilidade eventos filtro',
  },
  {
    id: 'adm-notification-servers',
    title: 'Servidores de Cobrança (SMTP, WhatsApp, Webhook e SMS)',
    summary:
      'Configure integrações reais de disparo automático e manual para cobrar chaves em atraso via e-mail, WhatsApp, Webhook ou SMS.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Sistema & Visual',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Servidores"'],
    whereHint:
      'Em Administração > Servidores, ative os canais desejados, personalize os modelos de mensagem e teste o envio em tempo real.',
    steps: [
      'Abra Administrador → Servidores.',
      'Configure credenciais e endpoints de SMTP (E-mail), WhatsApp, Webhook ou SMS.',
      'Defina intervalo de cobrança automática, teste o canal e salve.',
    ],
    targetSubTab: 'servers',
    keywords: 'servidores notificacao cobranca smtp email whatsapp webhook sms automatico',
  },
  {
    id: 'adm-csv-json-backup',
    title: 'Cadastro em Lote via Excel (.xlsx), Exclusão Total e Backup JSON',
    summary:
      'Cadastre centenas de chaves via planilha Excel (.xlsx / .xls) ou CSV sem duplicidades, exclua todas as chaves de uma vez com confirmação ou restaure snapshots JSON.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Sistema & Visual',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Backup" ou Aba "Chaves"'],
    whereHint:
      'Em Administração > Chaves ou Administração > Backup, baixe o modelo Excel (.xlsx), importe chaves em lote, exclua todas as chaves ou gere backup JSON.',
    steps: [
      'Acesse Administrador → Chaves ou Administrador → Backup.',
      'Clique em "Modelo Excel" (.xlsx), preencha as linhas (incluindo colunas opcionais de Reserva no Cofre e Chaves do Molho) e clique em "Importar Excel".',
      'Para limpar todo o inventário antes de uma nova carga, use "Excluir Todas" e confirme na janela de segurança.',
    ],
    targetSubTab: 'data-backup',
    keywords: 'importar excel xlsx xls csv planilha modelo backup json exportar restaurar dados lote excluir todas confirmacao reserva cofre molho',
  },
  {
    id: 'adm-structure-and-branding',
    title: 'Estrutura Predial, White-Label, Tema e Regras Operacionais',
    summary:
      'Personalize logotipo, cores da marca, tema Claro/Escuro, número de andares/garagens/gabinetes, tolerância de atraso e permissões do operador.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Sistema & Visual',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Configurações"'],
    whereHint:
      'Em Administração > Configurações ficam a identidade visual (White-Label), estrutura de prédios e gabinetes, exigência de QR e visibilidade de abas para operadores.',
    steps: [
      'Abra Administrador → Configurações.',
      'Ajuste logotipo, nome da empresa, paleta de cores e tema padrão (Claro/Escuro).',
      'Configure prédios/andares/gabinetes, tolerância de atraso e se Operadores podem acessar Dashboard ou Solicitante.',
    ],
    targetSubTab: 'settings',
    keywords: 'configuracoes white-label logotipo cor tema claro escuro estrutura andares garagem gabinetes tolerancia qr obrigatorio',
  },
  {
    id: 'sys-offline-resilience',
    title: 'Modo Local (Offline) e Alternância Claro / Escuro',
    summary:
      'Operação contínua sem perda de dados caso a internet caia e alternância rápida entre tema Claro e Escuro.',
    portal: 'solicitante',
    portalLabel: 'Todo o Sistema',
    category: 'Sistema & Visual',
    accessLevel: 'Todos',
    locationPath: ['Cabeçalho Superior', 'Indicador "Sistema Online / Modo Local" e Botão Sol/Lua'],
    whereHint:
      'Visível permanentemente no cabeçalho superior (ou nas Configurações em Modo Essencial). Atalho ? ou F1 abre esta Central a qualquer momento.',
    steps: [
      'Verifique o selo de conexão no cabeçalho: verde indica Online e âmbar indica Modo Local (Offline).',
      'Mesmo offline, todas as movimentações ficam salvas localmente sem perda de histórico.',
      'Clique no ícone de Sol/Lua no topo para alternar entre Modo Claro e Escuro.',
    ],
    keywords: 'offline modo local internet conexao claro escuro tema atalho ? f1',
  },
  {
    id: 'help-physical-organization-training',
    title: 'Organização Física do Claviculário e Registro de Leitura da Equipe',
    summary:
      'Guia interativo completo de harmonia 1:1 entre ganchos físicos e slots digitais, com simulador de chaveiro, quiz prático e ata comprobatória assinada por todos os operadores.',
    portal: 'operador',
    portalLabel: 'Ajuda & Treinamento',
    category: 'Chaves & Mapa',
    accessLevel: 'Operador e Admin',
    locationPath: [
      'Central de Ajuda (? / F1)',
      'Aba em Destaque "Organização Física & Treinamento"',
      'Simulador + Registro Comprobatório',
    ],
    whereHint:
      'Fica em destaque permanente no topo da Central de Ajuda (? ou F1), com barra de conformidade em tempo real de todos os operadores cadastrados.',
    steps: [
      'Abra a Central de Ajuda e clique em "Organização Física & Treinamento" no destaque superior.',
      'Explore os 4 pilares interativos (Gancho = Slot, Padrão do Chaveiro, Status na Tela vs. Armário e Quiz Prático).',
      'Confirme sua leitura com seu PIN pessoal e acompanhe ou imprima a Ata Comprobatória da equipe.',
    ],
    targetSubTab: 'locator',
    keywords:
      'organizacao fisica claviculario gancho slot harmonia treinamento leitura comprovante ata protocolo operador',
  },
  {
    id: 'sys-login-portal',
    title: 'Tela de Login Corporativa e Acesso ao Portal do Solicitante',
    summary:
      'Abertura inicial em tela de login com identidade da empresa, recuperação orientada, atalhos de LGPD/Ajuda e acesso direto ao Portal do Solicitante.',
    portal: 'solicitante',
    portalLabel: 'Todo o Sistema',
    category: 'Sistema & Visual',
    accessLevel: 'Todos',
    locationPath: ['Tela Inicial (Login)', 'Formulário Corporativo', 'Botão "Portal do Solicitante"'],
    whereHint:
      'Exibida automaticamente ao abrir o sistema sem sessão ativa. Solicitantes podem clicar em "Portal do Solicitante" no rodapé do cartão.',
    steps: [
      'Informe matrícula ou e-mail corporativo e senha para acessar como Operador ou Administrador.',
      'Use "Esqueci minha senha" para ver a instrução de redefinição junto ao Administrador.',
      'Clique em "Portal do Solicitante" se precisar apenas agendar ou consultar chaves sem login de equipe.',
    ],
    keywords: 'login tela inicial corporativa solicitante senha esqueci lgpd ajuda',
  },
  {
    id: 'op-alert-test-cleanup',
    title: 'Teste de Alerta Crítico e Exclusão Confirmada',
    summary:
      'Simule um atraso crítico para validar alertas sonoros e visuais e exclua os dados do teste com confirmação dedicada.',
    portal: 'operador',
    portalLabel: 'Claviculário e Admin',
    category: 'Retirada & Devolução',
    accessLevel: 'Operador e Admin',
    locationPath: ['Barra Superior / Menu Lateral', 'Botão "Testar Alerta"', 'Botão "Excluir Teste"'],
    whereHint:
      'Sempre que houver uma simulação ativa, o botão "Excluir Teste (N)" aparece ao lado de "Testar Alerta" para remover o teste com segurança.',
    steps: [
      'Clique em "Testar Alerta" para simular uma chave em atraso crítico e conferir o painel de cobrança (com link para Teams).',
      'Após validar, clique em "Excluir Teste" ao lado do botão de teste.',
      'Confirme a exclusão no modal para remover a reserva simulada e retornar a chave ao status Disponível.',
    ],
    targetSubTab: 'returns',
    keywords: 'testar alerta simulacao excluir teste confirmacao atraso teams cobranca',
  },
  {
    id: 'adm-loss-edit-delete',
    title: 'Edição e Exclusão (com Reversão) de Chaves Perdidas',
    summary:
      'Administradores podem corrigir informações de registros de perda ou excluir o registro revertendo a chave substituta ao código original.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Auditoria & Perdas',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "Perdas"', 'Botões "Editar" e "Excluir"'],
    whereHint:
      'Na aba Perdas do Portal Admin, cada ocorrência possui botões Editar e Excluir com registro automático na trilha de auditoria.',
    steps: [
      'Acesse Administrador → Perdas e localize o registro desejado.',
      'Clique em "Editar" para atualizar responsável, matrícula, telefone, nova Tag RFID, data/hora ou motivo.',
      'Clique em "Excluir" e confirme para remover a ocorrência e reverter a chave substituta ao código e RFID originais.',
    ],
    targetSubTab: 'losses',
    keywords: 'perdas chaves perdidas editar excluir reverter substituicao auditoria admin',
  },
  {
    id: 'adm-lgpd-governance',
    title: 'Governança LGPD, Retenção e Direitos do Titular (DSAR)',
    summary:
      'Configure prazo de retenção, execute anonimização em lote, atenda solicitações do titular (Art. 18) e exija aceite LGPD no agendamento.',
    portal: 'administrador',
    portalLabel: 'Administrador',
    category: 'Auditoria & Perdas',
    accessLevel: 'Somente Admin',
    locationPath: ['Administrador', 'Aba "LGPD"', 'Retenção / DSAR'],
    whereHint:
      'Acesse Administrador → LGPD para gerenciar retenção, anonimização e exportação/anonimização de titulares. A Política completa também fica no rodapé.',
    steps: [
      'Defina o prazo de retenção em dias (mínimo 30) e salve a política.',
      'Use "Anonimizar Reservas Expiradas Agora" para anonimizar dados pessoais de reservas antigas já encerradas.',
      'Em Direitos do Titular (DSAR), busque por matrícula ou e-mail para exportar relatório JSON ou anonimizar sob demanda.',
    ],
    targetSubTab: 'lgpd',
    keywords: 'lgpd privacidade retencao anonimizacao dsar titular exportar json mascaramento consentimento',
  },
];
