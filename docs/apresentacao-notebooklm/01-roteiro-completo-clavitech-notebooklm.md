# ClaviTech — Gestão Inteligente de Claviculário Eletrônico
> **Material de Fonte Completo para Apresentação no NotebookLM Studio**
> Público-alvo: Solicitantes (colaboradores/técnicos), Operadores de Portaria/Controle e Administradores.

---

## 1. Visão Geral do Sistema

O **ClaviTech** é uma plataforma corporativa web (desktop e mobile) para controle inteligente de chaves físicas em claviculários eletrônicos. Ele substitui planilhas e cadernos de protocolo por um fluxo rastreável de ponta a ponta, com:

- **Capacidade configurável:** múltiplos gabinetes eletrônicos (ex.: Gabinetes A, B, C e D, totalizando **300 slots** e **215+ chaves** cadastradas).
- **Identificação visual imediata:** mapa em tempo real dos ganchos com cores por status, selos de chave crítica, reserva no cofre e molho com múltiplas chaves.
- **Agilidade no balcão:** reserva antecipada pelo celular/PC, alerta sonoro instantâneo para os operadores e **liberação em 1 clique por conferência de crachá** (com QR Code e PIN como opções complementares).
- **Segurança, auditoria e LGPD:** trilha completa de auditoria, controle de acesso restrito para chaves críticas e políticas de retenção/anonimização conforme a LGPD.

---

## 2. Perfis de Acesso e Módulos do Sistema

### 2.1 Tela de Login e Acesso Rápido
- O sistema abre na **Tela de Login Corporativa** (matrícula/e-mail + senha).
- **Acesso ao Portal do Solicitante:** qualquer colaborador pode acessar diretamente o **Portal do Solicitante** pelo botão dedicado na tela de login, sem precisar de senha administrativa.
- **Controle de jornada dos operadores:** operadores têm escala configurável (`12x36 Diurno 07:00–19:00`, `12x36 Noturno 19:00–07:00`, `5x2 Comercial 08:00–17:24`, `5x2 Administrativo 09:00–18:24`, entre outras), exibindo no rodapé do menu o nome, função, turno e status ao vivo (`Em Turno`, `Intervalo`, `Fora do Horário`).

### 2.2 Portal do Solicitante (Agendamento e Autoatendimento)
- **Formulário inteligente:** campos configuráveis pela administração (`Nome Completo`, `Teams`, `Telefone`, `Área/Departamento`, `Matrícula`), data/horário de retirada e duração prevista (**2 horas até 9 horas**).
- **Busca de chaves otimizada para celular e desktop:**
  - No **desktop**, busca instantânea por código (`CH-107`), nome da sala, andar, setor, gabinete, slot ou RFID.
  - No **celular**, abre um **seletor em tela cheia adaptável ao teclado**, com filtros rápidos por **andar** (`Térreo`, `G2`, etc.) e **Só disponíveis**, além de recolhimento automático do teclado ao rolar a lista.
- **Confirmação e retirada:** após confirmar a reserva, o solicitante recebe a orientação de **apresentar seu crachá corporativo no claviculário** no horário agendado (com PIN e QR Code opcionais disponíveis na tela e na aba **Minhas Reservas**).
- **Autoatendimento:** o usuário pode consultar suas reservas pendentes, chaves atualmente em sua posse e cancelar agendamentos pela matrícula.

### 2.3 Claviculário (Operação em Tempo Real)
- **Mapa Visual dos Gabinetes:** abas deslizáveis por gabinete (`Gabinete A`, `Gabinete B`, `Gabinete C`, `Gabinete D`), mostrando:
  - **Chave verde (Livre):** disponível no gancho.
  - **Chave amarela (Reservada):** aguardando retirada.
  - **Gancho vazio escuro (Em Uso):** chave retirada com colaborador.
  - **Gancho vazio roxo (Equipe Técnica):** retirada rápida por técnico cadastrado.
  - **Gancho vermelho (Atrasada):** prazo de devolução vencido.
  - **Slot tracejado (+ Vago):** espaço físico livre para alocação.
- **Selos especiais:**
  - **Chave Crítica / Acesso Restrito:** exige Motivo / Ordem de Serviço na retirada e pode restringir quem pode reservar/retirar (**Somente Técnicos cadastrados** ou **Lista específica de pessoas autorizadas**).
  - **+R (Reserva no Cofre):** indica que existe cópia reserva guardada no cofre para emergências.
  - **×N (Molho):** indica argola com múltiplas chaves vinculadas.
- **Pop-up instantâneo de reservas com alerta sonoro:**
  - Sempre que uma nova reserva chega (ou no primeiro login do dia, listando as reservas do dia da mais próxima para a mais distante), o sistema exibe um pop-up interativo com som de alerta imediato e botão **Acender LED** para localizar o slot.
  - **Liberação ágil:** o operador confere o crachá do solicitante e clica em **Liberar (Crachá)** em 1 clique — ou usa **Ler QR** / **PIN (6 dígitos)** opcional.
- **Retirada Rápida (Equipe Interna):** técnicos cadastrados (apenas Nome, Matrícula e Função, sem login) retiram chaves em 1 clique pelo modo **Retirada Rápida**.
- **Devolução, Prorrogação e Cobrança:** registro de devolução (próprio solicitante ou terceiro portador), prorrogação de prazo (`+1h` ou personalizada) e mensagem pronta de cobrança para WhatsApp / Teams em caso de atraso.
- **Modo Auditoria Física:** permite conferir fisicamente todos os ganchos do claviculário e gerar relatório de auditoria.

### 2.4 Dashboard Executivo
- Indicadores em tempo real: **Chaves Disponíveis**, **Em Uso Atual**, **Em Atraso** e **Perdas / Manutenção**.
- Gráficos de volume de retiradas e devoluções por **Setor / Andar** e **Por Hora**, além do **Painel Executivo** com chaves mais movimentadas e ocorrências.
- Exportação de relatório em **CSV** e botão direto **Ir para Claviculário**.

### 2.5 Administração
- **Operadores, Escalas e Técnicos:** cadastro individual ou **em lote via Excel/CSV** (com planilha modelo), controle de turnos e cadastro simplificado de técnicos.
- **Chaves e Estrutura:** cadastro/edição individual e **importação em lote via Excel** (reconhecendo automaticamente espaços vagos como slots vazios e alinhando códigos aos slots), configuração de andares, garagem e quantidade de slots por gabinete.
- **Etiquetas QR:** geração e impressão de etiquetas QR Code para chaves e parede do claviculário.
- **Perdas e Substituições:** registro de chave perdida com substituição imediata de tag RFID/código e histórico editável pelo administrador.
- **Auditoria e LGPD:** filtro completo de eventos, botão **Limpar Histórico** (preservando chaves atualmente em uso/reservadas), política de LGPD atualizada, prazo de retenção e anonimização de titulares.
- **Identidade Visual e Configurações:** upload de logotipo da empresa (com adaptação inteligente de contraste), paletas de cores, tema claro/escuro, visibilidade dos campos do formulário do solicitante e servidores de notificação (SMTP, WhatsApp, Webhook, SMS).

---

## 3. Roteiro Sugerido de Slides (12 Slides para o NotebookLM Studio)

| Slide | Título Sugerido | Pontos-Chave | Imagem Recomendada |
|---|---|---|---|
| **1** | **ClaviTech — Gestão Inteligente de Claviculário** | Controle digital de 300+ slots, rastreabilidade em tempo real e zero burocracia. | `01-tela-login.png` |
| **2** | **O Desafio vs. A Solução ClaviTech** | Fim de planilhas manuais, extravios sem rastreio e demora na portaria. | — |
| **3** | **Acesso Rápido e Perfis de Uso** | Solicitante (sem senha), Operador (foco no balcão) e Administrador (governança). | `01-tela-login.png` |
| **4** | **Como Reservar uma Chave (PC e Celular)** | Formulário guiado, duração de 2h a 9h e seletor móvel adaptado ao teclado. | `02-portal-solicitante.png` |
| **5** | **Reserva Confirmada: Retirada pelo Crachá** | Sem obrigar código complexo: basta apresentar o crachá no claviculário (PIN/QR opcionais). | `02-portal-solicitante.png` |
| **6** | **Mapa Visual do Claviculário em Tempo Real** | Visão exata dos Gabinetes A–D, status por cores, chaves críticas, molhos e cofre (+R). | `03-claviculario-mapa.png` |
| **7** | **Alerta Instantâneo e Liberação em 1 Clique** | Pop-up imediato com som, botão Acender LED e liberação rápida por Crachá ou QR Code. | `04-popup-liberacao.png` |
| **8** | **Retirada Rápida para Equipe Técnica** | Técnicos cadastrados (Nome, Matrícula e Função) retiram chaves em segundos. | `03-claviculario-mapa.png` |
| **9** | **Devoluções, Prorrogação e Cobrança Ágil** | Controle de atrasos, extensão de prazo e mensagem pronta para WhatsApp / Teams. | `03-claviculario-mapa.png` |
| **10** | **Segurança: Chaves Críticas e Acesso Restrito** | Restrição por técnicos ou lista nominal autorizada + justificativa/OS obrigatória. | `06-admin-painel.png` |
| **11** | **Dashboard Executivo e Indicadores** | KPIs em tempo real, gráficos por setor/horário e exportação CSV. | `05-dashboard-executivo.png` |
| **12** | **Governança, Importação em Lote e LGPD** | Importação Excel de chaves/operadores/técnicos, auditoria completa e conformidade LGPD. | `06-admin-painel.png` |

---

## 4. Perguntas Frequentes dos Usuários (FAQ)

- **Preciso criar senha para reservar uma chave?**
  Não. Na tela inicial, clique em **Portal do Solicitante**, preencha seus dados, escolha a chave e confirme.
- **Preciso decorar o PIN para retirar a chave no balcão?**
  Não é obrigatório. Basta apresentar seu **crachá corporativo** ao operador no claviculário; o PIN e o QR Code ficam disponíveis apenas como opção complementar.
- **Por quanto tempo posso reservar uma chave?**
  Entre **2 horas e 9 horas** (com possibilidade de prorrogação pelo operador se não houver reserva seguinte).
- **Por que não consigo reservar determinada chave crítica?**
  Chaves configuradas com **Acesso Restrito** podem estar liberadas apenas para **Técnicos cadastrados** ou para uma **lista específica de pessoas autorizadas** pela administração.
- **E se outra pessoa devolver a chave no meu lugar?**
  O sistema registra normalmente a devolução informando os dados do portador terceiro na trilha de auditoria.
