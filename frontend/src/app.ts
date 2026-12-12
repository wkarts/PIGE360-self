namespace PigeUI {
  type Row = PigeAPI.Row;
  type Student = PigeAPI.Student;
  type Value = PigeAPI.Value;
  interface Option { value: string; label: string }
  interface Field { key: string; label: string; type: string; required?: boolean; options?: Option[]; wide?: boolean; help?: string }
  interface EnrollmentReturn {
    modal: Modal; initial: string; student: Student; students: Student[]; people: Row[];
    studentQuery: string; personQuery: string;
  }
  type ProtocolRequester={id:string;name:string;role:'student'|'guardian'|'teacher'};
  type ProtocolStudent={id:string;name:string;academic_authorized:boolean;financial_authorized:boolean};
  type ProtocolNotification={channel:'email'|'whatsapp';status:'pending'|'retry'|'processing'|'completed'|'failed'|'uncertain'};
  type ProtocolEvent={notification?:ProtocolNotification|null;id:string;action:string;visibility?:string;message:string;actor_name:string;created_at:string;attachment?:{id:string;name:string}};
  interface ProtocolLookup {query:string;requesters:ProtocolRequester[];students:ProtocolStudent[];role:string;page:number;total:number;pageSize:number;busy:boolean;studentsBusy:boolean;searched:boolean;searchEpoch:number;studentEpoch:number;error:string}
  const protocolLabels={
    sources:{manager:'Gestão escolar',family:'Portal do aluno e responsável',teacher:'Portal do professor'},
    categories:{secretaria:'Secretaria',pedagogico:'Pedagógico',financeiro:'Financeiro',tecnico:'Suporte técnico'},
    channels:{portal:'Portal',email:'E-mail',whatsapp:'WhatsApp'},
    events:{created:'Protocolo aberto',updated:'Protocolo atualizado',note:'Nota interna',message:'Mensagem',reply:'Resposta da equipe'},
  };
  interface Modal { lookup?:ProtocolLookup; enrollmentReturn?: EnrollmentReturn; kind: string; title: string; fields: Field[]; form: PigeAPI.FormDataMap; target: Row | null; action: string; error: string }
  interface LegacyImportTable { name: string; rows: number; destination: string }
  interface LegacyImportPreview { fingerprint: string; source_system: string; source_database: string; source_record_count: number; table_count: number; max_package_mb:number; tables: LegacyImportTable[]; media: Record<string, number>; warnings: string[] }
  interface LegacyImportRun { id: string; created_at: string; source_system: string; fingerprint: string; summary: Record<string, unknown> }
  interface LegacyImportResult { run_id: string; fingerprint: string; summary: Record<string, unknown> }
  const text = (value: unknown): string => value === null || value === undefined ? '' : String(value);
  const statusLabels: Record<string,string> = {legacy_import:'Portabilidade',active:'Ativo', archived:'Arquivado', draft:'Rascunho', suspended:'Suspenso', transferred:'Transferido', cancelled:'Cancelado', completed:'Concluído', pending:'Pendente', received:'Recebido', validated:'Validado', rejected:'Rejeitado', expired:'Vencido', waived:'Dispensado', open:'Aberto', in_progress:'Em atendimento', waiting:'Aguardando', closed:'Fechado', admin:'Administrador', direction:'Direção', coordination:'Coordenação', finance:'Financeiro',secretary:'Secretaria', teacher:'Professor', student:'Aluno', guardian:'Responsável', viewer:'Consulta', leave:'Afastado', inactive:'Inativo', clt:'CLT', public:'Serviço público', temporary:'Temporário', substitute:'Substituto', intern:'Estágio', outsourced:'Terceirizado', other:'Outro'};
  const searchText = (value:unknown) => text(value).trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const menuTerms:Record<string,string>={
    stockLedger:'kardex cardex movimentações de estoque', supplyDesk:'entrega recebimento materiais aluno',
    supplyLists:'lista escolar material', banking:'boletos pix cobranças', workshopAgenda:'chamada frequência',
    email:'parâmetros smtp contas', community:'avisos comunicados', 'community/site':'página inicial modelos',
    academic:'turma turno serie unidade ano letivo', online:'inscricao pre matricula processo campanha',
    enrollments:'matricula rematricula transferencia', contracts:'contrato modelo documento emitir word',
    'pending-signatures':'assinar assinatura', students:'aluno ficha', guardians:'responsavel familiar',
  };
  const catalogLabels: Record<string,string> = {'units':'Unidades','academic-years':'Anos letivos','grades':'Séries e etapas','shifts':'Turnos','class-groups':'Turmas','document-types':'Tipos de documento'};
  const registryPages=['people','students','teachers','employees','guardians','suppliers','providers','customers','partners'];
  const businessTypes:Record<string,{code:string;singular:string;category:string}>={suppliers:{code:'supplier',singular:'fornecedor',category:'Categoria de fornecimento'},providers:{code:'service_provider',singular:'prestador de serviços',category:'Especialidade / serviço'},customers:{code:'customer',singular:'cliente',category:'Categoria do cliente'},partners:{code:'partner',singular:'sócio',category:'Vínculo societário'}};
  const workshopPages = Object.keys(PigeWorkshops.managerViews) as (keyof typeof PigeWorkshops.managerViews)[];
  const pageLabels: Record<string,string> = {...PigeOperations.pages,assistant:'Assistente · IA',...Object.fromEntries(workshopPages.map(page=>[page,page==='workshops'?'Cadastros de atividades':PigeWorkshops.managerViews[page].label])),educacenso:'Educacenso',diagnostics:'Diagnóstico',online:'Inscrições online',banking:'Cobranças',integrations:'Bancária',connect:'WhatsApp',email:'E-mail',webmail:'E-mail',dashboard:'Visão geral',help:'Guia de uso',people:'Cadastro único',students:'Alunos',teachers:'Professores',employees:'Funcionários',guardians:'Pais e responsáveis',suppliers:'Fornecedores',providers:'Prestadores de serviços',customers:'Clientes',partners:'Sócios',academic:'Estrutura acadêmica',diary:'Diário Escolar',enrollments:'Matrículas',documents:'Pendências documentais',contracts:'Modelos e contratos',protocols:'Protocolos',community:'Notícias e eventos','community/site':'Site da escola',certificate:'Certificados A1','pending-signatures':'Assinaturas pendentes','signature-review':'Conferência de assinaturas',reports:'Relatórios',settings:'Instituição',users:'Usuários e acessos',audit:'Auditoria','legacy-import':'Portabilidade de dados'};
  const financeNav = [
    {page:'finOverview',icon:'balance'}, {page:'banking',icon:'billing'},
    {page:'finReceive',icon:'pay-in'}, {page:'finInvoices',icon:'invoice'},
    {page:'finRules',icon:'repeat'}, {page:'finPay',icon:'pay-out'},
    {page:'finCash',icon:'cash'}, {page:'finMatch',icon:'reconcile'},
    {page:'finReports',icon:'pie'}, {page:'finSettings',icon:'sliders'},
  ];
  const financePages = financeNav.map(item=>item.page);
  const materialPages = ['supplyLists','supplyDesk'];
  const stockPages = ['stockPlaces','stockRequests','stockLedger','stockCount','stockReports'];
  const tabIconAliases: Record<string, string> = {
    supplyLists:'checklist', supplyDesk:'reception',
    stockPlaces:'places', stockRequests:'request', stockLedger:'ledger', stockCount:'inventory', stockReports:'stock-summary',
    workshops:'catalog', workshopOffers:'offer', workshopRecords:'registration', workshopAgenda:'calendar',
    integrations: 'bank', connect: 'whatsapp',
    ...Object.fromEntries(financeNav.map(({page,icon})=>[page,icon])),
    help: 'academic', enrollments: 'enrollment', contracts: 'contract',
    'pending-signatures': 'clock', 'signature-review': 'signed', community: 'bell', 'community/site':'website',
    settings: 'school', users: 'access', 'legacy-import': 'portability',
  };
  const tabIcon = (key: string) => tabIconAliases[key] || key;
  const integrationPages=['connect','email','integrations','educacenso'];
  const administrationPages=['diagnostics','audit','legacy-import','assistant'];
  const documentPages=['documents','contracts','pending-signatures','signature-review'];
  const configurationPages=['certificate'];
  const navigationGroups: [string[],string][] = [
    [[...registryPages, 'products'], 'Cadastros'], [materialPages, 'Materiais'], [stockPages, 'Estoque'],
    [financePages, 'Financeiro'], [integrationPages, 'Integrações'], [administrationPages, 'Administração do sistema'],
    [configurationPages, 'Configurações'], [workshopPages, 'Secretaria / Atividades'], [documentPages, 'Documentos'],
    [['settings','users'], 'Instituição'], [['community', 'community/site'], 'Publicidade'],
  ];
  const pageGroup = (page:string) => navigationGroups.find(([pages])=>pages.includes(page))?.[1] || 'Secretaria';
  const supportAreas=[{value:'online_enrollment',label:'Matrícula online'},{value:'student_portal',label:'Portal do aluno'},{value:'teacher_portal',label:'Portal do professor'},{value:'guardian_portal',label:'Portal dos responsáveis'},{value:'news',label:'Notícias e eventos'},{value:'login',label:'Tela de login'},{value:'internal',label:'Aplicação interna'}];
  const blankSupport=():Row=>({id:'',school_id:'',enabled:false,enabled_areas:['online_enrollment'],base_url:'',position:'left',widget_type:'expanded_bubble',launcher_title:'Atendimento',launcher_tooltip:'Abrir Conversa',token_configured:false,version:1});
  const institutionTabs=[{id:'general',label:'Dados da escola'},{id:'identity',label:'Identidade visual'},{id:'security',label:'Segurança'},{id:'support',label:'Atendimento'}];
  const catalogDescriptions:Record<string,string>={'units':'Locais de atendimento da escola','academic-years':'Calendário e períodos de matrícula','grades':'Etapas e séries oferecidas','shifts':'Horários de funcionamento','class-groups':'Turmas, capacidade e ocupação','document-types':'Documentos exigidos dos alunos'};
  const blankModal = (): Modal => ({kind:'',title:'',fields:[],form:{},target:null,action:'',error:''});
  // Each task owns its Vue tree and inputs. Only the active tree is exposed to the shell.
  type DeskContext = ReturnType<typeof createDesk>;
  interface Desk { context:DeskContext; node:HTMLElement; app:{unmount():void}; scroll:number; changed:Set<HTMLElement>; initial:WeakMap<HTMLElement,string> }
  const sidebarStorageKey='pige-sidebar-collapsed';
  function savedSidebarPreference():boolean {
    try { return localStorage.getItem(sidebarStorageKey)==='true'; }
    catch { return false; }
  }
  const taskState=Vue.reactive({pages:[] as string[],active:'dashboard',home:'dashboard',paused:false,
    sidebarCollapsed:savedSidebarPreference()});
  const rail=PigeSidebarRail.use(()=>taskState.sidebarCollapsed);
  function toggleSidebar():void {
    rail.close();
    taskState.sidebarCollapsed=!taskState.sidebarCollapsed;
    try { localStorage.setItem(sidebarStorageKey,String(taskState.sidebarCollapsed)); }
    catch { /* A preferência permanece nesta sessão se o navegador restringir o armazenamento. */ }
  }
  function sidebarRail():boolean {return rail.enabled();}
  type GuideWalkthrough = {
    id:string; page?:string; title:string; steps:string[]; image:string; alt:string; caption:string;
  };
  const guideSelection=Vue.reactive({topic:'navigation'});
  const walkthroughs:GuideWalkthrough[]=[
    {id:'navigation',title:'Organizar o menu e as guias',image:'navegacao',
      steps:['No computador, selecione Recolher menu lateral. Aponte para o ícone de um grupo ou clique nele para ver as opções ao lado da barra. No gestor, abra Cadastros e escolha Alunos. Para voltar a ver todos os nomes na barra, use Expandir menu lateral.',
        'Pelo teclado, use Tab até o ícone do grupo, pressione a seta para a direita e percorra as opções com as setas para cima e para baixo. Esc fecha o painel e devolve o foco ao ícone. Com o mouse, você também pode clicar fora para fechar.',
        'No Portal do Aluno e Responsável, procure as atividades em Acompanhamento escolar → Atividades. No Portal do Professor, abra Rotina docente → Minha programação para consultar a agenda. Cada acesso mostra as rotinas liberadas pela escola.',
        'Em Buscar no menu, digite o nome de uma área ou tarefa. No celular, toque em Abrir menu para pesquisar. Use Fechar menu para voltar ao conteúdo sem sair da guia atual.',
        'Selecione o nome de uma guia para retomar a tarefa. O × ao lado do nome fecha essa guia. Para manter só a inicial, dê um duplo clique em Visão geral ou use Fechar outras guias.',
        'Ao ver o aviso, escolha Voltar se precisar salvar algo. Para descartar os rascunhos das guias que serão fechadas e manter a inicial, confirme em Fechar outras guias.'],
      alt:'Menu do gestor recolhido, com o painel Cadastros aberto e a opção Alunos ao lado dos ícones.',
      caption:'Gestor da escola de demonstração com o grupo Cadastros aberto. Selecione Alunos no painel para abrir a lista.'},
    {id:'dashboard',page:'dashboard',title:'Acompanhar a rotina da escola',image:'visao-geral',
      steps:['Confira os quatro indicadores da instituição ativa. Use Inscrições para abrir a fila da Secretaria ou Contratos para preparar os documentos.',
        'Em Matrículas recentes, selecione o aluno para abrir a matrícula ou use Ver todas para consultar a lista.',
        'Em O que precisa de atenção?, abra a fila de documentos, protocolos ou turmas.'],
      alt:'Visão geral com os quatro indicadores da escola, matrículas recentes e acompanhamento da Secretaria.',
      caption:'Os atalhos de cadastro, matrícula e acompanhamento respeitam o acesso do operador.'},
    {id:'users',page:'users',title:'Criar o acesso ao portal',image:'usuarios',
      steps:['Cadastre a pessoa em Alunos, Professores ou Pais e responsáveis. Na ficha do aluno, use Responsáveis para registrar os vínculos legal e financeiro que se aplicam àquela pessoa.',
        'Abra Gerenciar acesso ao portal na ficha ou entre em Usuários e acessos e escolha + Criar usuário. Confira o e-mail que receberá o convite, o Perfil base e a Pessoa vinculada.',
        'Para o perfil Professor, marque as Rotinas do Portal do Professor que a pessoa poderá usar. Para liberar E-mail institucional, vincule também a caixa pessoal da escola. Para uma caixa nova, marque Criar uma caixa de e-mail institucional.',
        'Selecione Salvar acesso e confira a situação do convite na lista. O professor define a senha no Portal do Professor. Alunos e responsáveis fazem isso no Portal do Aluno e Responsável.',
        'Se o primeiro acesso estiver pendente, use Reenviar convite e oriente a pessoa a abrir a mensagem mais recente. Quem já ativou a conta pode escolher Esqueci minha senha no próprio portal. Você também pode usar Enviar recuperação de senha na lista de usuários.'],
      alt:'Formulário Criar usuário com perfil Professor e uma pessoa fictícia selecionada em Pessoa vinculada.',
      caption:'O perfil define as permissões. A pessoa vinculada identifica de quem são a ficha e as atribuições.'},
    {id:'census-individual',page:'educacenso',title:'Conferir a declaração de um aluno no Educacenso',image:'educacenso-individual',
      steps:['Abra Educacenso e confira a instituição e o ambiente. Em Dados a declarar, escolha a etapa, o ano letivo e a data de referência. Em Abrangência, selecione Um aluno.',
        'Busque pelo nome ou número de matrícula. Confira o aluno e a turma antes de selecionar o vínculo. Use Validar prévia e, depois de conferir o resultado, Guardar rascunho.',
        'No rascunho, Editar dados permite ajustar o nome, o código Inep e a data de nascimento na etapa Matrícula Inicial ou a situação na etapa Situação do Aluno. Informe o motivo e salve. Baixar ficha do aluno gera o PDF da revisão salva. O ajuste preserva o cadastro escolar.',
        'Para consultar as alterações, abra o Histórico no mesmo ambiente. O diagnóstico JSON de uma revisão conserva os dados daquela versão. O envio oficial ao INEP é uma etapa externa.'],
      alt:'Rascunho de treinamento do Educacenso com uma matrícula selecionada e opções de revisão da declaração.',
      caption:'Confira o ano, a data de referência e a matrícula antes de ajustar os dados da declaração.'},
    {id:'diary',page:'diary',title:'Preparar a turma para o diário do professor',image:'diario',
      steps:['No Diário Escolar, abra Configuração. Cadastre o componente curricular e os períodos letivos da escola.',
        'Em Abrir diário ou vincular professor, escolha a turma e o componente. Selecione uma atribuição existente ou pesquise um professor cadastrado.',
        'Use Abrir diário. Se o diário já existir, confira a pessoa selecionada e use Salvar vínculo docente. Para o professor lançar as aulas e a frequência, confira também se a rotina Diário de classe está liberada em Usuários e acessos.'],
      alt:'Configuração do diário mostrando turma, componente e uma professora fictícia selecionada para a atribuição.',
      caption:'A mesma pessoa vinculada ao login do professor precisa estar atribuída a esta turma e componente.'},
    {id:'teacher',page:'diary',title:'Fazer chamada e planejar uma aula no Portal do Professor',image:'professor',
      steps:['Entre no Portal do Professor e localize a turma e o componente em Minhas turmas. Se a turma estiver ausente, peça à coordenação que confira a pessoa, a turma e o componente vinculados. Se faltar a rotina Diário de classe no menu, peça ao gestor que confira o acesso docente.',
        'Escolha Planejar aula para registrar o planejamento da turma. Use Abrir diário para selecionar a aula e conferir seu conteúdo.',
        'Em Fazer chamada, selecione a aula e registre a frequência de cada aluno. Confira os lançamentos antes de salvar. Se sua turma aparece e falta um desses atalhos, peça ao gestor que confira as permissões de lançamento do seu perfil.'],
      alt:'Portal do Professor com a turma atribuída e os botões Abrir diário, Fazer chamada e Planejar aula para Ciências.',
      caption:'Os atalhos abrem a atividade na turma e no componente do professor.'},
    {id:'family',title:'Orientar a família sobre atividades e cobranças',image:'portal-aluno',
      steps:['Na Visão geral, confira a turma e o ano letivo. Quem acompanha mais de um aluno deve escolher o dependente antes de consultar as atividades.',
        'Em Atividades recentes, abra o título para ler o material. Use Baixar para imprimir para obter o PDF. Ver todas as atividades abre a lista completa.',
        'Em Lista de material, baixe a lista em PDF para apresentar o código na secretaria. Após cada entrega, consulte os saldos e baixe as pendências ou o comprovante.',
        'Para consultar uma cobrança, o responsável com vínculo financeiro ativo escolhe o aluno e abre Financeiro. Confira descrição, vencimento, valor e situação.',
        'Se você for o pagador e houver um documento disponível, escolha Consultar documentos da cobrança. No Asaas, abra a fatura ou o boleto disponível, ou copie o Pix. Na integração com o CRM, copie o Pix, a linha digitável ou o código de barras que aparecer.'],
      alt:'Visão geral de um aluno fictício do 3º Ano A, com os botões Consultar boletim e Ver atividades e uma lista de atividades recentes.',
      caption:'O painel reúne materiais da turma e atividades individuais do aluno selecionado.'},
    {id:'protocols',page:'protocols',title:'Abrir e responder um protocolo nos portais',image:'atendimento',
      steps:['No portal do professor, aluno ou responsável, entre em Atendimento e escolha Novo protocolo. No portal da família, selecione antes o aluno a que o pedido se refere.',
        'Escolha a categoria, escreva o assunto e a mensagem e, se necessário, anexe um PDF, JPG ou PNG. Em Abrir protocolo, o sistema registra o pedido e gera um número que começa com PRO-.',
        'No gestor, abra Protocolos e localize o número. Em Ver atendimento, escolha Responder ao solicitante para enviar uma mensagem ao portal. Use Adicionar nota interna para registrar algo restrito à equipe.',
        'O solicitante abre o assunto em Meus protocolos para ler o Histórico do protocolo. Enquanto estiver aberto para respostas, pode escrever em Sua resposta e escolher Enviar resposta.',
        'A preferência por e-mail ou WhatsApp, quando disponível, envia avisos de atualização. Em Avisos de novos protocolos abertos pela escola, o titular também pode escolher como receber a primeira mensagem da Secretaria.',
        'Para registrar uma resposta no histórico, escreva no portal. Se escolher o chat, use Copiar número do protocolo e cole a referência na conversa. No WhatsApp, o atalho já prepara uma mensagem com esse número.'],
      alt:'Protocolo fictício com três mensagens entre a escola e o responsável, um anexo, o formulário de resposta e a preferência de avisos.',
      caption:'O histórico identifica quem escreveu cada mensagem e permite baixar os anexos daquela conversa.'},
    {id:'bulletin',title:'Ler e imprimir o boletim escolar',image:'boletim-aluno',
      steps:['Na Visão geral, escolha Consultar boletim. No menu, o aluno também pode abrir Minha vida escolar. Para o responsável com acesso acadêmico, a opção se chama Vida acadêmica.',
        'Confira o nome, a turma e o ano. Se houver mais de uma matrícula, use Matrícula para escolher. O filtro Período e turma permite consultar um fechamento por vez quando houver mais de um.',
        'Leia a nota ou o conceito de cada componente e a frequência do mesmo período. Não publicado indica que o período ainda não foi publicado. Não apurada indica que a frequência ainda não pôde ser calculada.',
        'Para imprimir, escolha Baixar boletim PDF e abra o arquivo. Essa via reúne todos os resultados publicados da matrícula, inclusive ao filtrar a tela. Quando a escola emitir uma via oficial com certificado A1, escolha a revisão em Vias oficiais assinadas.'],
      alt:'Boletim fictício em grade integrada com cinco componentes, quatro bimestres, notas, conceitos, frequência e parecer de Arte.',
      caption:'No exemplo, Arte usa conceitos. As outras disciplinas usam notas e o quarto bimestre aguarda publicação.'},
    {id:'online',page:'online',title:'Abrir e acompanhar a matrícula online',image:'matricula-online',
      steps:['Abra Inscrições online, selecione Processos e link público e use + Novo processo. Informe ano letivo, turmas e datas. Confira os termos para as famílias.',
        'Marque Publicar processo no portal quando a escola quiser receber inscrições. Confira a oferta e o prazo antes de compartilhar o link. A escola pode deixar a cobrança desativada. Para cobrar a inscrição, configure a conta bancária, o valor e a modalidade Pix ou boleto.',
        'Em Inscrições recebidas, abra o protocolo enviado pela família, confira os documentos e vínculos e registre a decisão. Após a aprovação, confira as pendências antes de efetivar a matrícula.'],
      alt:'Painel de processos de matrícula online com o nome, as datas e as ações de uma campanha de exemplo.',
      caption:'Uma campanha publicada e dentro do prazo oferece as turmas disponíveis para as famílias.'},
    {id:'academic',page:'academic',title:'Preparar as turmas do próximo ano',image:'preparar-ano',
      steps:['Abra Estrutura acadêmica e escolha Preparar ano letivo. Selecione o ano de origem e avance.',
        'Escolha um destino já cadastrado ou defina o nome e as datas do novo ano. Em Conferir prévia, veja o que será criado ou preservado.',
        'Use Voltar para ajustar os dados e confira a prévia novamente. Resolva eventuais conflitos antes de confirmar. As matrículas ficam no ano de origem.'],
      alt:'Conferência da preparação de duas turmas para o novo ano letivo.',
      caption:'A escola confirma a estrutura antes de criar o ano ou acrescentar turmas a um ano existente.'},
    {id:'supplyLists',page:'supplyLists',title:'Entregar a lista de materiais de cada aluno',image:'lista-turma',
      steps:['Em Listas escolares, monte a lista da turma, confira as quantidades e publique.',
        'Escolha Emitir por aluno na lista publicada. Localize o aluno, indique quem vai receber a via e selecione Emitir lista.',
        'Baixe o PDF e imprima. Use Reimprimir para a segunda via ou Registrar outra retirada para identificar outra pessoa. O código do aluno permanece o mesmo.'],
      alt:'Seleção de um aluno entre os destinatários da lista de uma turma fictícia.',
      caption:'Cada aluno da turma tem um código próprio para esta lista.'},
    {id:'supplyDesk',page:'supplyDesk',title:'Conferir uma entrega de materiais',image:'conferir-materiais',
      steps:['Em Recepção por aluno, escolha Ler QR Code ou barras. Em Listas escolares, use Receber por código. Leia com a câmera ou o leitor, ou digite o código impresso.',
        'Confira o nome, a turma e a lista. Identifique quem entregou os materiais e confira a data. Marque por item ou use Marcar todos. Ajuste as quantidades parciais.',
        'Confirme o recebimento. O comprovante também mostra o que falta entregar. Na próxima entrega, use o mesmo código.'],
      alt:'Conferência de dois materiais de uma lista com três itens e entrega parcial.',
      caption:'O saldo leva em conta as entregas e as dispensas já registradas.'},
    {id:'enrollments',page:'enrollments',title:'Conferir e efetivar uma matrícula',image:'matricula',
      steps:['Em Matrículas, abra Assistente de matrícula. Escolha Individual ou Em lote, selecione os alunos e avance para definir a turma e a data. Voltar preserva a seleção. A simulação não cria matrículas. Confirme para criar em preparação. Use Histórico para consultar o resultado ou retomar pendências.',
        'Para preencher a ficha diretamente, use + Nova matrícula ou abra a ficha de um aluno e escolha + Matricular aluno.',
        'Selecione aluno, turma, data e tipo de entrada. Se houver pagador, confira se a pessoa escolhida tem vínculo financeiro com esse aluno.',
        'Leia o Resumo da matrícula. Salvar rascunho permite continuar depois, com a vaga disponível. Efetivar matrícula confirma a vaga após validar a capacidade e as exigências da escola.'],
      alt:'Resumo da matrícula com aluno fictício, turma e situação da vaga antes de salvar.',
      caption:'O resumo reúne os dados que a Secretaria deve verificar antes da efetivação.'},
  ];
  const assistantStatus=Vue.reactive<{school:string;user:string;value:PigeAssistant.Status}>({
    school:'',user:'',value:{enabled:false,can_configure:false,configured:false,version:null},
  });
  let assistantStatusRequest=0;
  const desks=new Map<string,Desk>();
  // A escolha dura somente na sessão aberta. Cada instituição mantém o seu próprio período.
  const movementYears=new Map<string,string>();
  function movementShortcut(event:KeyboardEvent):void{
    if(event.key!=='F8'||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.repeat||
       event.defaultPrevented||event.isComposing||document.querySelector('dialog[open],[aria-modal="true"],.modal-backdrop'))return;
    const field=document.querySelector<HTMLSelectElement>('.topbar .movement-year select');
    if(!field||field.disabled||!field.getClientRects().length)return;
    event.preventDefault();
    field.focus({preventScroll:true});
    // Em navegadores sem showPicker ou em iframe de outra origem o seletor fica com foco.
    try{field.showPicker?.();}catch{/* Acesso pelo teclado continua disponível. */}
  }
  const shell=document.querySelector<HTMLElement>('#app');
  let parking:HTMLElement;
  let primaryDesk:Desk;
  let currentDesk:Desk;
  function moveDesk(target:HTMLElement,node:HTMLElement):void {
    if(node.isConnected && typeof target.moveBefore==='function')target.moveBefore(node,null);
    else target.appendChild(node);
  }
  let portalRequestNumber=0;
  let menuScroll=0;
  function rememberMenu(desk:Desk):void {
    const menu=desk.node.querySelector<HTMLElement>('.sidebar-scroll[role="region"]');
    if(menu)menuScroll=menu.scrollTop;
  }
  function restoreMenu(desk:Desk):void {
    const menu=desk.node.querySelector<HTMLElement>('.sidebar-scroll[role="region"]');
    if(menu)menu.scrollTop=menuScroll;
  }
  function activateDesk(desk:Desk):void {
    if(!shell||desk===currentDesk)return;
    rail.close();
    currentDesk.context.operator.open=false;desk.context.operator.open=false;
    rememberMenu(currentDesk);
    currentDesk.scroll=currentDesk.node.querySelector('main')?.scrollTop||0;
    currentDesk.context.state.menuOpen=false;
    moveDesk(parking,currentDesk.node);
    moveDesk(shell,desk.node);
    currentDesk=desk;
    taskState.active=desk.context.state.page;
    taskState.paused=false;
    desk.node.querySelectorAll('[data-task-paused]').forEach(el=>el.removeAttribute('data-task-paused'));
    history.replaceState({},'','#/'+taskState.active);
    void Vue.nextTick(()=>{
      if(currentDesk!==desk)return;
      const tab=desk.node.querySelector<HTMLButtonElement>('[data-work-tab][aria-selected="true"]');
      tab?.focus({preventScroll:true});
      tab?.scrollIntoView({block:'nearest',inline:'nearest'});
      restoreMenu(desk);
      const main=desk.node.querySelector('main');if(main)main.scrollTop=desk.scroll;
    });
  }
  function removeDesk(key:string):void {
    const desk=desks.get(key);
    if(!desk||desk===primaryDesk)return;
    desk.context.dispose();
    desk.app.unmount();
    desk.node.remove();
    desks.delete(key);
    taskState.pages=taskState.pages.filter(page=>page!==key);
  }
  function resetDesks():void {
    PigePortalTabs.cancelClose();
    if(!shell||!primaryDesk)return;
    activateDesk(primaryDesk);
    for(const key of [...desks.keys()])removeDesk(key);
    desks.clear();taskState.pages=[];taskState.paused=false;primaryDesk.changed.clear();
    primaryDesk.node.querySelectorAll('[data-task-paused]').forEach(el=>el.removeAttribute('data-task-paused'));
  }
  function pinHome(page:string):void {
    if(!primaryDesk)return;
    taskState.home=page;taskState.active=page;taskState.pages=[page];desks.set(page,primaryDesk);
  }
  async function openDesk(page:string,portalTarget?:PigeUsers.PortalTarget):Promise<void> {
    if(!currentDesk.context.pageAllowed(page)||currentDesk.context.state.schoolLoading)return;
    const existing=desks.get(page);
    if(existing){
      if(portalTarget){
        if(existing.node.querySelector('.users-workspace[aria-busy="true"]')){
          currentDesk.context.state.error='Aguarde a operação em Usuários e acessos antes de abrir outro cadastro.';
          return;
        }
        const origin=currentDesk;
        if(hasDraft(existing)&&!await PigeDialogs.confirm(
          'A edição em Usuários e acessos será descartada para abrir a ficha de '+portalTarget.name+'.',
          {title:'Abrir outro cadastro?',confirmLabel:'Descartar e abrir',cancelLabel:'Continuar editando',destructive:true}
        ))return;
        if(currentDesk!==origin||desks.get(page)!==existing||origin.context.state.schoolId!==portalTarget.schoolId||
           !origin.context.pageAllowed(page)||deskBusy(existing))return;
        existing.changed.clear();
        existing.context.state.portalTarget=portalTarget;
      }
      const returning=existing!==currentDesk;
      activateDesk(existing);existing.context.state.menuOpen=false;
      if(returning && page==='dashboard')await existing.context.safe(existing.context.loadPage);
      return;
    }
    const desk=mountDesk(page,primaryDesk.context,portalTarget);
    desks.set(page,desk);taskState.pages.push(page);activateDesk(desk);
    await desk.context.safe(desk.context.loadPage);
  }
  function fieldValue(field:HTMLElement):string {
    if(field instanceof HTMLInputElement && (field.type==='checkbox'||field.type==='radio'))return String(field.checked);
    if(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement||field instanceof HTMLSelectElement)return field.value;
    return field.textContent||'';
  }
  function hasDraft(desk:Desk):boolean {
    for(const field of desk.changed){
      if(!desk.node.contains(field)||desk.initial.get(field)===fieldValue(field))desk.changed.delete(field);
    }
    return desk.changed.size>0||Boolean(desk.node.querySelector('[data-workspace-dirty="true"]'))||
      Boolean(desk.context.state.modal.kind&&desk.context.modalDirty())||desk.context.contractDirty()||
      (desk.context.state.page==='webmail'&&PigeEmail.hasUnsavedWork());
  }
  function deskBusy(desk:Desk):boolean {
    return desk.context.state.busy||Boolean(desk.node.querySelector('[aria-busy="true"]'));
  }
  async function closeDesk(page:string):Promise<void> {
    const desk=desks.get(page);
    if(!desk||desk===primaryDesk)return;
    if(deskBusy(desk)){
      await PigeDialogs.alert('Aguarde o término da operação nesta guia antes de fechá-la.',{title:'Operação em andamento'});
      return;
    }
    if((hasDraft(desk)||desk.context.state.modal.kind)&&!await PigeDialogs.confirm(
      'As alterações ainda não salvas em '+pageLabels[page]+' serão descartadas.',
      {title:'Fechar esta guia?',confirmLabel:'Fechar guia',cancelLabel:'Voltar',destructive:true}
    ))return;
    if(desks.get(page)!==desk||deskBusy(desk))return;
    if(desk===currentDesk)activateDesk(primaryDesk);
    removeDesk(page);
    await Vue.nextTick();
    currentDesk.node.querySelector<HTMLElement>('[data-work-tab][aria-selected="true"]')?.focus({preventScroll:true});
  }
  async function confirmWorkspaceExit(title:string,confirmLabel:string):Promise<boolean>{
    const origin=currentDesk,school=origin.context.state.schoolId;
    const open=[...desks.values()];
    if(open.some(deskBusy)){
      await PigeDialogs.alert('Aguarde o término das operações nas guias abertas antes de continuar.',{title:'Operação em andamento'});
      return false;
    }
    const drafts=open.filter(hasDraft);
    if(drafts.length&&!await PigeDialogs.confirm(
      'Há alterações ainda não salvas em '+drafts.map(desk=>pageLabels[desk.context.state.page]).join(', ')+'. Ao continuar, essas alterações serão descartadas.',
      {title,confirmLabel,cancelLabel:'Voltar',destructive:true}
    ))return false;
    return currentDesk===origin&&currentDesk.context.state.schoolId===school&&open.length===desks.size&&
      open.every(desk=>desks.get(desk.context.state.page)===desk&&!deskBusy(desk));
  }
  async function closeOtherDesks():Promise<void> {
    const others=[...desks.entries()].filter(([,desk])=>desk!==primaryDesk);
    if(!others.length)return;
    if(others.some(([,desk])=>deskBusy(desk))){
      await PigeDialogs.alert('Aguarde o término das operações em andamento para fechar as guias.',{title:'Operação em andamento'});
      return;
    }
    const drafts=others.filter(([,desk])=>hasDraft(desk)||desk.context.state.modal.kind||
      (desk.context.state.page==='webmail'&&PigeEmail.hasUnsavedWork()));
    const home=pageLabels[taskState.home];
    if(!await PigePortalTabs.confirmClose(home,drafts.map(([key])=>pageLabels[key])))return;
    if(others.some(([key,desk])=>desks.get(key)!==desk||deskBusy(desk)))return;
    activateDesk(primaryDesk);
    for(const [key] of others)removeDesk(key);
    void Vue.nextTick(()=>primaryDesk.node.querySelector<HTMLButtonElement>('[data-work-tab][aria-selected="true"]')?.focus({preventScroll:true}));
  }
  // Cada guia possui sua própria barra. Ao ativar a inicial, o segundo clique
  // pode chegar a outro nó, sem que o navegador gere o evento dblclick.
  let homeClickAcrossDesks:{time:number;x:number;y:number}|null=null;
  function selectWorkspaceTab(page:string,event:MouseEvent):void {
    const previous=homeClickAcrossDesks;
    homeClickAcrossDesks=null;
    if(page===taskState.home&&event.detail===1){
      if(taskState.active===page&&previous&&event.timeStamp-previous.time<500&&
          Math.abs(event.clientX-previous.x)<5&&Math.abs(event.clientY-previous.y)<5){
        closeOtherDesks();
        return;
      }
      if(taskState.active!==page)homeClickAcrossDesks={time:event.timeStamp,x:event.clientX,y:event.clientY};
    }
    void currentDesk.context.navigate(page);
  }
  function resumeForm():void {
    currentDesk.node.querySelectorAll('[data-task-paused]').forEach(el=>el.removeAttribute('data-task-paused'));
    taskState.paused=false;
  }
  function scrollTabs(event:Event,direction:number):void {
    const rail=(event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>('.work-tabs-list');
    if(rail)rail.scrollBy({left:direction*Math.max(140,rail.clientWidth*.7),behavior:'smooth'});
  }
  function keyTabs(event:KeyboardEvent):void {
    const index=taskState.pages.indexOf(taskState.active);
    const count=taskState.pages.length;
    const to=event.key==='Home'?0:event.key==='End'?count-1:event.key==='ArrowRight'?(index+1)%count:event.key==='ArrowLeft'?(index+count-1)%count:-1;
    if(to>=0){event.preventDefault();void openDesk(taskState.pages[to]);}
  }
  function createDesk(dialogHost:HTMLElement|null){
  const operator=Vue.reactive({open:false});
  const dossier=PigeDossier.create();
  const state = Vue.reactive({
    guideSelection,
    guideChoices():GuideWalkthrough[]{
      return walkthroughs.filter(item=>(item.id!=='dashboard' || !isProfileRole()) && (!item.page || (pageAllowed(item.page) && (item.id!=='diary' || can('diary.configure')))));
    },
    currentGuide():GuideWalkthrough{
      return state.guideChoices().find(item=>item.id===guideSelection.topic) || walkthroughs[0];
    },

    embeddingProbe:{busy:false,message:'',frame_policy:'',x_frame_options:''},
    portalTarget:null as PigeUsers.PortalTarget|null, websiteRequest:0, workshopCampaignRequest:0, assistSource:'', institutionTab:'general', adminMenuOpen:false, archiveFilter:'active', schoolLoading:false, documentsOpen:true, workshopsOpen: false, configurationOpen:false, financeOpen:false, materialsOpen:false, stockOpen:false, publicityOpen:false,
    lifecycleTarget:null as {resource:string;id:string}|null,
    movementYear:'',academicFilter:{year:'',unit:'',grade:'',shift:''},
    listFiltersOpen:false,
    menuQuery:'', menuMatches:[] as {key:string;caption:string}[],
    emailAvailable:false, certificateAlerts:[] as {id:string;severity:string;title:string;message:string;days_remaining:number;route:string}[],
    sogoStarting:false, sogoError:'', sogoFallback:false,
    webmailDefault:'sogo' as 'sogo'|'alternative',
    webmailOverride:'inherit' as 'inherit'|'sogo'|'alternative',
    ready:false, configured:true, embedded:window.self!==window.top, online:navigator.onLine, loginBusy:false, busy:false, loading:false,
    error:'', success:'', menuOpen:false, loginPasswordVisible:false, registryFiltersOpen:false, user:null as PigeAPI.User|null, userPhotoUrl:'', profilePhotoPreview:'', cameraTarget:'', captureName:'', personPhotoRemoved:false, personPhotoViewer:false,
    schools:[] as PigeAPI.School[], schoolId:'', page:'dashboard', q:'', pageNumber:1, total:0,
    rows:[] as Row[], dashboard:{} as Row, catalogs:{} as Record<string,Row[]>, catalog:'class-groups',
    recordOrientation:'',personRecord:null as PigeDossier.Reply|null, recordTab:'general', recordArchived:false, familyBusy:false,
    selectedStudent:null as Student|null, studentTab:'cadastro', contractEnrollmentId:'', contractReviewIssuedId:'', profileContext:{} as Row, studentDocs:{items:[],checklist:[],issued:[]} as {items:Row[];checklist:Row[];issued:Row[]}, history:[] as Row[],
    studentChoices:[] as Student[], personChoices:[] as Row[], studentSearchQuery:'',studentSearchBusy:false,studentSearchMessage:'Digite ao menos 2 caracteres para pesquisar.',personSearchQuery:'',personSearchBusy:false,personSearchMessage:'Digite ao menos 2 caracteres para pesquisar.',photoUrls:{} as Record<string,string>, companies:[] as Row[], reportClass:'', reportRows:[] as Row[],
    supportHub:blankSupport(),
    personTypeQuery:'',cadastresOpen:true,integrationsOpen:true,emailStatus:'idle' as 'idle'|'configured'|'missing'|'unavailable', registryFilter:{type_code:'',entity_kind:'',active:''}, modalSection:'identification', modalInitial:'', reuseTarget:'',
    modal:blankModal(), login:{email:'',password:''}, setup:{token:'',admin_name:'',admin_email:'',admin_password:'',company_name:'',company_document:'',school_name:'',unit_name:'Unidade principal',academic_year:new Date().getFullYear()},
    filters:{status:'',academic_year_id:'',class_group_id:'',document_type_id:'',document_status:'',overdue:false,source:'',category:''},
    pendencySummary:{truncated:false,total_documents:0,scanned_students:0,total_students:0},
    studentProtocols:[] as Row[], studentProtocolTotal:0,
    canInstall:false, updateAvailable:false,
    legacyImport:{busy:false,backupName:'',mediaName:'',confirmation:'',error:'',preview:null as LegacyImportPreview|null,result:null as LegacyImportResult|null,runs:[] as LegacyImportRun[]},
  });
  let selectedFile: File|null = null;
  let legacyBackupFile: File|null = null;
  let legacyMediaFile: File|null = null;
  let identityFiles: {logo?:File;font?:File} = {};
  type MailWebmailChoice={default:'sogo'|'alternative';override:'inherit'|'sogo'|'alternative';effective:'sogo'|'alternative'};
  let webmailPreferenceCache:{key:string;loadedAt:number;choice:MailWebmailChoice}|null=null;
  let sogoFrameAttempt=0;
  let sequence = 0;
  let confirmingEnrollment=false;
  let loadedSchoolId='';
  let schoolSequence=0;
  let personSearchSequence=0,studentSearchSequence=0;
  let personSearchTimer=0,studentSearchTimer=0;
  let installEvent: (Event & {prompt:()=>Promise<void>})|null = null;
  let waitingWorker: ServiceWorker|null = null;
  let updateRequested=false;
  const photoDownloadLimit=4;
  const photoPending=new Map<string,Promise<void>>();
  const photoRetryAfter=new Map<string,number>();
  const photoWaiters:Array<()=>void>=[];
  let activePhotoDownloads=0,photoEpoch=0;
  // Pesquisa só as rotas que o menu desta escola já ofereceu ao operador, inclusive em grupos recolhidos.
  function searchMenu(event:Event):void {
    const field=event.currentTarget as HTMLInputElement;
    state.menuQuery=field.value;
    const terms=searchText(field.value).split(/\s+/).filter(Boolean);
    const links=field.closest('.sidebar-scroll')?.querySelectorAll<HTMLAnchorElement>('nav:not(.menu-results) a[href^="#/"]');
    state.menuMatches=!terms.length?[]:Array.from(links||[]).flatMap(link=>{
      const key=link.getAttribute('href')!.slice(2);
      const caption=link.textContent?.trim()||pageLabels[key];
      const group=link.closest('.nav-group')?.querySelector('.nav-group-toggle')?.getAttribute('aria-label')||'';
      const label=searchText([caption,group,menuTerms[key]].join(' '));
      return pageAllowed(key)&&terms.every(t=>label.includes(t))?[{key,caption}]:[];
    });
  }
  function clearMenu():void { state.menuQuery='';state.menuMatches=[]; }
  function resetFilters():void { state.listFiltersOpen=false;state.filters={status:'',academic_year_id:'',class_group_id:'',document_type_id:'',document_status:'',overdue:false,source:'',category:''}; }
  function movementKey():string{return state.user?.id+'|'+state.schoolId;}
  function movementLabel():string{
    if(!state.movementYear)return 'Todos os anos';
    const name=getName('academic-years',state.movementYear);
    return name.replace(/^ano letivo\s+(?=\d{4}$)/i,'');
  }
  function applyMovementFilter():void{
    if(state.page==='academic'&&state.catalog==='class-groups'){
      state.academicFilter.year=state.movementYear;
    }else if(state.page==='enrollments'||state.page==='documents'){
      state.filters.academic_year_id=state.movementYear;
      state.filters.class_group_id='';
      state.pageNumber=1;
    }
  }
  async function updateMovementList():Promise<void>{
    applyMovementFilter();
    if(state.page==='academic'){
      applyAcademicFilters();
    }else if(['dashboard','enrollments','documents'].includes(state.page)){
      if(state.page==='dashboard')state.dashboard={} as Row;
      await safe(loadPage);
    }
  }
  async function selectMovementYear(event:Event):Promise<void>{
    const field=event.target as HTMLSelectElement;
    const year=field.value;
    if(state.schoolLoading||!can('academic.read')||(year&&!state.catalogs['academic-years']?.some(y=>y.id===year))){
      field.value=state.movementYear;return;
    }
    if(state.movementYear===year)return;
    state.movementYear=year;
    if(year)movementYears.set(movementKey(),year);
    else movementYears.delete(movementKey());
    // Atualizar apenas consultas. Não recriar guias, formulários ou editores em andamento.
    const contexts=shell?[...desks.values()].map(d=>d.context.updateMovementList()):[updateMovementList()];
    await Promise.all(contexts);
  }
  function filteredClasses():Option[] { return options('class-groups').filter(o=>!state.filters.academic_year_id||state.catalogs['class-groups']?.find(c=>c.id===o.value)?.academic_year_id===state.filters.academic_year_id); }
  function filterQuery():string {
    const query=new URLSearchParams();
    const keys=state.page==='protocols'?['status','overdue','source','category']:state.page==='documents'?['academic_year_id','class_group_id','document_type_id','document_status']:['status','academic_year_id','class_group_id'];
    for(const key of keys){const value=(state.filters as unknown as Record<string,unknown>)[key];if(value)query.set(key,text(value));}
    return query.toString();
  }
  async function clearFilters():Promise<void>{resetFilters();state.q='';await search();}
  async function yearChanged():Promise<void>{state.filters.class_group_id='';await search();}
  function base(): string { return '/schools/' + state.schoolId; }
  function can(permission: string): boolean { return Boolean(state.user?.permissions.includes(permission)); }
  function assistantAllowed():boolean{return !isProfileRole()&&(can('enrollments.read')||can('documents.read')||(can('banking.read')&&can('banking.write')));}
  function assistantVisible():boolean{return Boolean(state.user&&state.schoolId);}
  function updateAssistantStatus(value:PigeAssistant.Status):void{
    if(assistantStatus.school===state.schoolId&&assistantStatus.user===state.user?.id)assistantStatus.value=value;
  }
  async function refreshAssistantStatus():Promise<void>{
    const token=++assistantStatusRequest,sid=state.schoolId,user=state.user?.id??'';
    if(assistantStatus.school!==sid||assistantStatus.user!==user){
      assistantStatus.school=sid;assistantStatus.user=user;
      assistantStatus.value={enabled:false,can_configure:false,configured:false,version:null};
    }
    if(!sid||!user||!assistantAllowed())return;
    try{
      const value=await PigeAPI.request<PigeAssistant.Status>(base()+'/assistant/status');
      if(token===assistantStatusRequest&&sid===state.schoolId&&user===state.user?.id)updateAssistantStatus(value);
    }catch{
      if(token===assistantStatusRequest&&sid===state.schoolId&&user===state.user?.id)updateAssistantStatus({enabled:false,can_configure:false,configured:false,version:null});
    }
  }
  function pageAllowed(page:string):boolean {
    if(page==='webmail')return Boolean(state.user);
    if(page==='email')return Boolean(state.user && (state.user.role==='admin'||state.emailAvailable));
    if(isProfileRole())return page==='dashboard'||page==='help'||page==='community'||(page==='diary'&&can('diary.read'));
    if(page==='community/site')return can('schools.manage');
    if(page==='assistant')return adminTool('assistant');
    if(administrationPages.includes(page))return adminTool(page);
    if(page==='dashboard')return can('dashboard.read');
    if(page==='diary')return can('diary.read');
    if(workshopPages.some(key=>key===page))return can('workshops.read') &&
      (page!=='workshopRecords' || can('workshops.enroll') || can('workshops.bill'));
    if(page==='online')return can('admissions.read');
    if(page in PigeOperations.pages)return can(PigeOperations.permission(page));
    if(page==='banking')return can('banking.read')||can('asaas.reports.read')||can('asaas.monitor.read');
    if(page==='contracts'||page==='pending-signatures')return can('documents.read');
    if(page==='signature-review')return can('documents.validate');
    if(page==='certificate'||page==='settings')return can('schools.manage');
    if(page==='users')return can('users.manage');
    if(page==='documents')return can('documents.read');
    if(page==='reports')return can('reports.read');
    if(page==='academic')return can('academic.read');
    if(page==='enrollments')return can('enrollments.read');
    if(page==='protocols')return can('protocols.read');
    if(registryPages.includes(page))return can('people.read');
    if(page==='connect')return can('connect.manage');
    if(page==='educacenso')return can('educacenso.manage');
    if(page==='integrations')return can('integrations.manage');
    return true;
  }
  function adminTool(page:string):boolean {
    const flags=state.user?.admin_tools;
    if(page==='legacy-import')return state.user?.role==='admin'||flags?.portability===true;
    if(state.user?.role!=='admin')return false;
    if(page==='assistant')return can('integrations.manage');
    return page==='diagnostics' ? flags?.diagnostics!==false : page==='audit'&&flags?.audit!==false;
  }
  function lifecycleResource():string {return state.page==='academic'?state.catalog:['students','teachers','employees'].includes(state.page)?state.page:'persons';}
  function manageRecord(row:Row):void {state.lifecycleTarget={resource:lifecycleResource(),id:row.id};}
  async function lifecycleCompleted(result:{message:string}):Promise<void>{state.lifecycleTarget=null;state.selectedStudent=null;state.success=result.message;await safe(async()=>{await loadCatalogs();await loadPage();});}
  async function loadPersonalTools():Promise<void>{
    const sid=state.schoolId;state.emailAvailable=false;state.certificateAlerts=[];
    await Promise.all([
      PigeAPI.request<{available:boolean;can_reconcile?:boolean}>(base()+'/email/account').then(value=>{if(state.schoolId===sid)state.emailAvailable=value.available===true||value.can_reconcile===true;}).catch(()=>{}),
      can('schools.manage')?PigeAPI.request<{items:typeof state.certificateAlerts}>(base()+'/signing-certificate/alerts').then(value=>{if(state.schoolId===sid)state.certificateAlerts=value.items||[];}).catch(()=>{}):Promise.resolve(),
    ]);
  }
  // Os registros arquivados vêm de outra consulta. Nunca misturar esses registros com opções de cadastro.
  let archiveRows:Row[]=[];
  function applyAcademicFilters():void{
    const rows=state.archiveFilter==='active'?(state.catalogs[state.catalog]||[]):archiveRows;
    state.rows=filterAcademic(rows);
    state.total=state.rows.length;
  }
  function clearAcademicFilters():void{
    state.academicFilter={year:'',unit:'',grade:'',shift:''};
    state.q='';applyAcademicFilters();
  }
  function missingCatalogs():string[]{
    const sources=['units','academic-years','grades','shifts'];
    return sources.filter(key=>!state.catalogs[key]?.some(row=>key==='academic-years'?row.status==='active':row.active));
  }
  function filterAcademic(rows:Row[]):Row[]{
    const term=searchText(state.q),f=state.academicFilter;
    return rows.filter(row=>(!term||searchText(row.name).includes(term))&&(state.catalog!=='class-groups'||(!f.year||row.academic_year_id===f.year)&&(!f.unit||row.unit_id===f.unit)&&(!f.grade||row.grade_id===f.grade)&&(!f.shift||row.shift_id===f.shift)));
  }
  function contractDirty():boolean { return (state.page==='contracts'&&PigeContracts.hasUnsavedChanges())||(state.page==='online'&&PigeExpansion.hasUnsavedChanges()); }
  function isProfileRole(): boolean { return ['teacher','student','guardian'].includes(text(state.user?.role)); }
  function school(): PigeAPI.School|undefined { return state.schools.find(s=>s.id===state.schoolId); }
  function enrollmentLabel(value: unknown): string {
    const names: Record<string,string> = {active:'Ativa', suspended:'Suspensa', transferred:'Transferida', cancelled:'Cancelada', completed:'Concluída'};
    return names[text(value)] || label(value);
  }
  function label(value: unknown): string { const key=text(value); return statusLabels[key] || key || '—'; }
  function date(value: unknown): string { const v=text(value); return v ? new Intl.DateTimeFormat('pt-BR',{timeZone:v.length===10?'UTC':'America/Bahia'}).format(new Date(v.length===10?v+'T12:00:00Z':v)) : '—'; }
  function cpf(value: unknown): string { const v=text(value); return v.length===11 ? `***.${v.slice(3,6)}.${v.slice(6,9)}-**` : 'Não informado'; }
  function initials(value: unknown): string { return text(value).split(' ').filter(Boolean).slice(0,2).map(v=>v[0]).join('').toUpperCase(); }
  function getName(list: string,id: unknown): string { return text(state.catalogs[list]?.find(x=>x.id===id)?.name) || '—'; }
  function options(list: string): Option[] { return (state.catalogs[list]||[]).map(x=>({value:x.id,label:text(x.name)+(list==='class-groups'?' · '+getName('academic-years',x.academic_year_id)+' · '+getName('shifts',x.shift_id):'')})); }
  function field(key:string,caption:string,type='text',required=false,opts?:Option[],wide=false):Field { return {key,label:caption,type,required,options:opts,wide}; }
  const studentFieldKeys=['enrollment_details','previous_school','nis','sus_card','inep_code','health_plan','allergies','medications','health_notes','special_needs','authorized_transport','student_notes'];
  const personTypeLabels: Record<string,string> = {
    student:'Aluno', teacher:'Professor', collaborator:'Colaborador', employee:'Funcionário',
    parent:'Pai / mãe', mother:'Mãe', father:'Pai', guardian:'Responsável',
    financial_responsible:'Responsável financeiro', legal_responsible:'Responsável legal',
    staff:'Equipe / administrativo', supplier:'Fornecedor',service_provider:'Prestador de serviços',customer:'Cliente',partner:'Sócio',other:'Outro'
  };
  function personTypeLabel(value:unknown):string { const code=text(value);return personTypeLabels[code]||code.replace(/_/g,' ').replace(/^./,letter=>letter.toUpperCase()); }
  function personTypeOptions(extra:string[]=[]):Option[] {
    const codes=Array.from(new Set([...Object.keys(personTypeLabels),...extra]));
    return codes.map(value=>({value,label:personTypeLabel(value)}));
  }
  const canonicalTypes:Record<string,string>={parent:'guardian',mother:'guardian',father:'guardian',financial_responsible:'guardian',legal_responsible:'guardian',collaborator:'employee',staff:'employee'};
  const quickTypes=['student','teacher','employee','guardian','supplier','service_provider','customer','partner','other'];
  function selectedPersonTypes():string[]{return Array.from(new Set(personTypesFrom(state.modal.form).map(t=>canonicalTypes[t]||t)));}
  function lockedPersonType(type:string):boolean{const primary=state.modal.kind.split('-')[0];if(['student','teacher','employee','guardian'].includes(primary)&&type===primary)return true;if(type==='guardian'&&dossier.state.rows.some(r=>r.direction==='student'&&r.active&&!r.local))return true;return selectedPersonTypes().includes(type)&&Boolean(dossier.state.profiles[type]);}
  function togglePersonType(type:string):void{if(lockedPersonType(type)||state.busy||dossier.state.loading)return;const types=personTypesFrom(state.modal.form);state.modal.form.person_types=selectedPersonTypes().includes(type)?types.filter(t=>(canonicalTypes[t]||t)!==type):[...types,type];state.personTypeQuery='';}
  function availablePersonTypes():string[]{const selected=selectedPersonTypes();return quickTypes.filter(t=>!selected.includes(t)&&personTypeLabel(t).toLocaleLowerCase('pt-BR').includes(state.personTypeQuery.toLocaleLowerCase('pt-BR'))&&(state.modal.form.entity_kind!=='organization'||['supplier','service_provider','customer','partner','other'].includes(t)));}
  function familyRelevant():boolean{return dossier.eligible(state.modal.kind)&&state.modal.form.entity_kind!=='organization'&&(selectedPersonTypes().some(t=>['student','guardian'].includes(t))||dossier.state.rows.length>0);}
  function personFields(extraTypes:string[]=[]):Field[] { return [
    field('entity_kind','Natureza da pessoa','select',true,[{value:'individual',label:'Pessoa física'},{value:'organization',label:'Pessoa jurídica'}]),
    field('cnpj','CNPJ'),field('trade_name','Nome fantasia'),field('state_registration','Inscrição estadual'),field('municipal_registration','Inscrição municipal'),
    field('registration_status','Situação cadastral CNPJ'),field('opened_on','Data de abertura'),field('legal_nature','Natureza jurídica'),field('main_activity','Atividade principal'),
    field('person_types','Tipos de pessoa','multiselect',false,personTypeOptions(extraTypes),true),
    field('name','Nome completo','text',true),field('social_name','Nome social'),field('cpf','CPF'),field('birth_date','Data de nascimento','date'),
    field('birth_certificate','Certidão / registro de nascimento'),field('birth_city','Cidade de nascimento'),field('birth_state','UF de nascimento'),
    field('nationality','Nacionalidade'),field('sex','Sexo','select',false,[{value:'female',label:'Feminino'},{value:'male',label:'Masculino'},{value:'intersex',label:'Intersexo'},{value:'not_informed',label:'Não informado'}]),
    field('gender','Identidade de gênero'),field('race_color','Raça / cor','select',false,[{value:'branca',label:'Branca'},{value:'preta',label:'Preta'},{value:'parda',label:'Parda'},{value:'amarela',label:'Amarela'},{value:'indigena',label:'Indígena'},{value:'not_declared',label:'Não declarada'},{value:'not_informed',label:'Não informado'}]),
    field('marital_status','Estado civil','select',false,[{value:'single',label:'Solteiro(a)'},{value:'married',label:'Casado(a)'},{value:'divorced',label:'Divorciado(a)'},{value:'widowed',label:'Viúvo(a)'},{value:'not_informed',label:'Não informado'}]),
    field('rg','RG / documento de identidade'),field('rg_issuer','Órgão expedidor'),field('rg_state','UF do RG'),field('rg_issued_on','Data de expedição','date'),
    field('mother_name','Nome da mãe'),field('father_name','Nome do pai'),field('phone','Telefone / WhatsApp'),field('phone_secondary','Telefone secundário'),field('email','E-mail','email'),
    field('postal_code','CEP'),field('street','Logradouro'),field('address_number','Número'),field('address_complement','Complemento'),field('district','Bairro'),field('city','Cidade'),field('state','UF'),field('country','País'),
    field('address','Endereço livre / referência','text',false,undefined,true),field('occupation','Profissão'),field('employer','Empresa / empregador'),field('education','Escolaridade'),
    field('emergency_contact_name','Contato de emergência'),field('emergency_contact_phone','Telefone de emergência'),field('active','Cadastro ativo','checkbox'),
    field('photo','Foto da pessoa (PNG ou JPEG)','photo',false,undefined,true),field('notes','Observações administrativas','textarea',false,undefined,true)
  ]; }
  function studentFields():Field[] { return [
    field('enrollment_details','Informações da ficha de matrícula','enrollment-details',false,undefined,true),
    field('previous_school','Escola anterior'),field('nis','NIS / PIS'),field('sus_card','Cartão SUS'),field('inep_code','Código INEP'),
    field('health_plan','Plano de saúde'),field('allergies','Alergias','textarea',false,undefined,true),field('medications','Medicamentos de uso contínuo','textarea',false,undefined,true),
    field('health_notes','Informações de saúde','textarea',false,undefined,true),field('special_needs','Necessidades específicas','textarea',false,undefined,true),
    field('authorized_transport','Transporte autorizado'),field('student_notes','Observações pedagógicas / administrativas','textarea',false,undefined,true)
  ]; }
  const employmentTypes:Option[] = [{value:'clt',label:'CLT'},{value:'public',label:'Serviço público'},{value:'temporary',label:'Temporário'},{value:'substitute',label:'Substituto'},{value:'intern',label:'Estágio'},{value:'outsourced',label:'Terceirizado'},{value:'other',label:'Outro'}];
  const employmentStatuses:Option[] = [{value:'active',label:'Ativo'},{value:'leave',label:'Afastado'},{value:'inactive',label:'Inativo'}];
  const teacherProfileKeys=['registration_number','professional_registration','employment_type','employment_status','admission_date','termination_date','inep_code','education_institution','degree_course','specialization','teaching_areas','workload_hours','profile_notes'];
  const employeeProfileKeys=['employee_number','employment_type','employment_status','admission_date','termination_date','department','job_title','work_schedule','supervisor_name','profile_notes'];
  function teacherFields():Field[] { return [
    field('registration_number','Matrícula funcional'),field('professional_registration','Registro profissional / conselho'),
    field('employment_type','Vínculo de trabalho','select',true,employmentTypes),field('employment_status','Situação funcional','select',true,employmentStatuses),
    field('admission_date','Data de admissão','date'),field('termination_date','Data de desligamento','date'),field('inep_code','Código INEP do docente'),
    field('education_institution','Instituição de formação'),field('degree_course','Curso / licenciatura'),field('specialization','Especializações / pós-graduação','textarea',false,undefined,true),
    field('teaching_areas','Áreas, componentes e etapas de atuação','textarea',false,undefined,true),field('workload_hours','Carga horária semanal','number'),
    field('profile_notes','Observações funcionais','textarea',false,undefined,true)
  ]; }
  function employeeFields():Field[] { return [
    field('employee_number','Matrícula funcional'),field('employment_type','Vínculo de trabalho','select',true,employmentTypes),
    field('employment_status','Situação funcional','select',true,employmentStatuses),field('admission_date','Data de admissão','date'),field('termination_date','Data de desligamento','date'),
    field('department','Setor / departamento'),field('job_title','Cargo / função'),field('work_schedule','Jornada / horário de trabalho'),field('supervisor_name','Gestor / responsável'),
    field('profile_notes','Observações funcionais','textarea',false,undefined,true)
  ]; }
  function photoFileId(row:unknown):string { return text((row as {photo_file_id?:unknown})?.photo_file_id); }
  function clearPhotos():void{
    photoEpoch++;
    photoRetryAfter.clear();
    for(const url of Object.values(state.photoUrls))URL.revokeObjectURL(url);
    state.photoUrls={};
  }
  async function acquirePhotoSlot():Promise<void>{
    if(activePhotoDownloads<photoDownloadLimit){activePhotoDownloads++;return;}
    await new Promise<void>(resolve=>photoWaiters.push(resolve));
  }
  function releasePhotoSlot():void{
    const next=photoWaiters.shift();if(next)next();else activePhotoDownloads--;
  }
  async function hydratePhoto(row:unknown):Promise<void> {
    const id=photoFileId(row);if(!id||state.photoUrls[id])return;
    const schoolId=state.schoolId,epoch=photoEpoch,key=epoch+':'+id;
    if((photoRetryAfter.get(key)||0)>Date.now())return;
    const pending=photoPending.get(key);if(pending)return pending;
    const task=(async()=>{
      await acquirePhotoSlot();
      try{
        if(epoch!==photoEpoch||schoolId!==state.schoolId||state.photoUrls[id])return;
        const url=await PigeAPI.objectUrl('/schools/'+schoolId+'/files/'+id+'/download');
        if(epoch===photoEpoch&&schoolId===state.schoolId)state.photoUrls[id]=url;
        else URL.revokeObjectURL(url);
      }catch{if(epoch===photoEpoch)photoRetryAfter.set(key,Date.now()+30000);}
      finally{releasePhotoSlot();}
    })();
    photoPending.set(key,task);
    try{await task;}finally{photoPending.delete(key);}
  }
  function photoSrc(row:unknown):string { const id=photoFileId(row);if(id&&!state.photoUrls[id])void hydratePhoto(row);return id?state.photoUrls[id]||'':''; }
  async function hydratePhotos(rows:unknown[]):Promise<void>{await Promise.all(rows.map(row=>hydratePhoto(row)));}
  function catalogFields(kind:string):Field[] {
    if(kind==='academic-years') return [field('name','Nome do ano letivo','text',true),field('starts_on','Data inicial','date',true),field('ends_on','Data final','date',true),field('status','Situação','select',true,[{value:'active',label:'Ativo'},{value:'closed',label:'Fechado'}])];
    if(kind==='class-groups') return [field('name','Nome da turma','text',true),field('unit_id','Unidade','select',true,options('units')),field('academic_year_id','Ano letivo','select',true,options('academic-years')),field('grade_id','Série / etapa','select',true,options('grades')),field('shift_id','Turno','select',true,options('shifts')),field('capacity','Capacidade','number',true),field('active','Turma ativa','checkbox')];
    if(kind==='document-types') return [field('name','Nome do documento','text',true),field('grade_id','Aplicável à série (vazio = todas)','select',false,options('grades')),field('required','Obrigatório para matrícula','checkbox'),field('active','Ativo','checkbox')];
    if(kind==='shifts') return [field('name','Nome do turno','text',true),field('entry_time','Entrada das aulas','time'),field('exit_time','Saída das aulas','time'),field('active','Ativo','checkbox')];
    if(kind==='grades') return [field('name','Nome da série / etapa','text',true),field('level','Nível de ensino','text',true),field('active','Ativo','checkbox')];
    return [field('name','Nome','text',true),field('active','Ativo','checkbox')];
  }
  function notify(error:unknown):void { if((error as Error)?.name==='AbortError')return;state.error=error instanceof Error?error.message:String(error); }
  async function safe(action:()=>Promise<void>):Promise<void> { const scope=schoolSequence;state.error='';try{await action();}catch(error){if(scope===schoolSequence)notify(error);} }
  function canonicalPage(page:string):string{return page==='signatures'?'pending-signatures':page;}
  function currentSupportArea():PigeSupport.Area{return state.user?.role==='teacher'?'teacher_portal':state.user?.role==='student'?'student_portal':state.user?.role==='guardian'?'guardian_portal':'internal';}
  function refreshSupport():void{if(state.user&&state.schoolId)void PigeSupport.load(state.schoolId,currentSupportArea(),state.user.id);else void PigeSupport.load(undefined,'login');}
  function supportAreaLabels():string{return supportAreas.filter(area=>Array.isArray(state.supportHub.enabled_areas)&&state.supportHub.enabled_areas.includes(area.value)).map(area=>area.label).join(', ')||'Nenhuma área selecionada';}
  function landingPage():string{if(state.user?.role==='finance'&&pageAllowed('banking'))return 'banking';return ['dashboard','people','enrollments','diary','documents','reports','users','banking','help'].find(pageAllowed)||'help';}
  async function academicPrepared(message:string):Promise<void>{
    state.success=message;
    await safe(loadPage);
  }
  async function importedDataChanged():Promise<void>{await safe(async()=>{await loadCatalogs();state.success='Importação concluída. Cadastros atualizados para consulta.';});}
  async function refreshAccess():Promise<void>{const sid=state.schoolId;const user=await PigeAPI.request<PigeAPI.User>('/auth/me');if(sid!==state.schoolId||openProfilePortal(user.role))return;rail.close();state.user=user;await refreshAssistantStatus();
    if(shell&&!primaryDesk.context.pageAllowed(taskState.home)){
      resetDesks();primaryDesk.context.state.page=primaryDesk.context.landingPage();pinHome(primaryDesk.context.state.page);
      history.replaceState({},'','#/'+taskState.home);await primaryDesk.context.loadPage();
    }
    if(shell){
      for(const page of [...desks.keys()]){
        if(pageAllowed(page))continue;
        if(desks.get(page)===currentDesk)activateDesk(primaryDesk);
        removeDesk(page);
      }
    }else if(!pageAllowed(state.page)){state.page=landingPage();history.replaceState({},'','#/'+state.page);await loadPage();}
    void loadPersonalTools();}
  function openProfilePortal(role: string):boolean {
    const path=['teacher','instructor'].includes(role)?'/professor':role==='student'||role==='guardian'?'/family':'';
    if(!path)return false;
    window.location.replace(path);
    return true;
  }
  async function initialize():Promise<void> {
    await PigeInstitution.load();
    await safe(async()=>{
      const info=typeof PigeInstitution.state.configured==='boolean'?{configured:PigeInstitution.state.configured}:await PigeAPI.request<{configured:boolean;version?:string}>('/setup/status');state.configured=info.configured;if('version' in info)PigeInstitution.state.app_version=String(info.version);
      if(info.configured){try{const session=await PigeAPI.refresh();if(openProfilePortal(session.user.role))return;state.user=session.user;state.ready=true;await loadShell();void loadMyPhoto();}catch{state.user=null;}}
    });
    state.ready=true;refreshSupport();
  }
  async function login():Promise<void> {
    state.loginBusy=true;state.error='';state.loginPasswordVisible=false;
    try{
      const result=await PigeAPI.request<Record<string,unknown>>('/auth/login',{method:'POST',headers:{'X-Pige-Login-Surface':'management'},body:JSON.stringify(state.login)});
      state.login.password='';
      if(result.portal_path==='/professor'||result.portal_path==='/family'){window.location.replace(result.portal_path);return;}
      if(!await PigeMFA.accept(result))await afterMFA(result);
    }
    catch(error){notify(error);}finally{state.loginBusy=false;}
  }
  async function afterMFA(result:Record<string,unknown>):Promise<void>{
    const session=result as unknown as PigeAPI.SessionResponse;
    if(openProfilePortal(session.user.role))return;
    PigeAPI.useSession(session);
    const origin=currentDesk?.context.state??state;
    if(origin.modal.kind==='mfa-manage' && state.user?.id===session.user.id && session.user.school_ids.includes(state.schoolId)){
      // A sessão foi renovada no perfil. Confira as permissões da escola antes de retomar a guia.
      await refreshAccess();
      origin.modal=blankModal();
      return;
    }
    state.user=session.user;
    state.modal=blankModal();
    await loadShell();
    void loadMyPhoto();
  }
  async function manageMFA():Promise<void>{if(state.modal.kind&&modalDirty()){state.modal.error='Salve ou cancele a edição do perfil antes de alterar o 2FA.';return;}openModal('mfa-manage','Segurança da minha conta',[]);await PigeMFA.manage();}
  async function editMFAPolicy():Promise<void>{await safe(async()=>{const cfg=await PigeAPI.request<Row>('/institution/mfa');if(!cfg.own_enabled){state.error='Ative primeiro seu 2FA em Meu perfil → Segurança. Depois defina a obrigatoriedade para a instituição.';return;}openModal('mfa-policy','Política de autenticação em duas etapas',[field('required','Exigir 2FA de todos os usuários e contas do portal','checkbox'),field('current_password','Sua senha atual','password',true),field('code','Código do seu autenticador ou de recuperação','text',true)],{required:Boolean(cfg.required)},cfg);});}
  async function configure():Promise<void>{
    state.loginBusy=true;state.error='';
    try{const {token,...data}=state.setup;const payload={...data,company_name:setupCompany.name,company_document:setupCompany.document,company_details:setupCompany};await PigeAPI.request('/setup',{method:'POST',headers:{'X-Setup-Token':token},body:JSON.stringify(payload)});state.configured=true;await PigeInstitution.load();state.login.email=data.admin_email;state.setup.admin_password='';state.setup.token='';state.success='Instalação concluída. Entre com seu usuário.';}
    catch(error){notify(error);}finally{state.loginBusy=false;}
  }
  async function loadShell():Promise<void>{
    state.institutionTab='general';loadedSchoolId='';state.schoolLoading=true;PigeAPI.setActiveSchool('');
    try{state.schools=await PigeAPI.request<PigeAPI.School[]>('/schools');}catch(error){state.schoolLoading=false;throw error;}
    let saved:string|null=null;try{saved=localStorage.getItem('pige-school');}catch{/* Navegador pode restringir armazenamento no iframe. */}state.schoolId=state.schools.some(s=>s.id===saved)?saved!:state.schools[0]?.id||'';
    const siteShortcut=location.hash==='#/community/site';
    const hash=siteShortcut&&!can('schools.manage')?'community':canonicalPage(location.hash.replace(/^#\/?/,''));
    state.page=shell?landingPage():pageLabels[hash]&&pageAllowed(hash)?hash:landingPage();
    if(state.page!==hash)history.replaceState({},'', '#/'+state.page);
    if(state.schoolId){await changeSchool();if(shell){const target=pageLabels[hash]&&pageAllowed(hash)?hash:landingPage();if(target==='community/site')await openSiteEditor();else if(target!==state.page)await openDesk(target);}}
    else {state.schoolLoading=false;state.error='Nenhuma escola está vinculada ao seu usuário. Solicite acesso ao administrador.';}
  }
  async function selectSchool(event:Event):Promise<void>{
    const select=event.target as HTMLSelectElement;
    const requested=select.value,previous=state.schoolId;
    if(requested===previous)return;
    select.value=previous;
    select.focus({preventScroll:true});
    if(!await confirmWorkspaceExit('Trocar de escola?','Trocar de escola')||previous!==state.schoolId||state.schoolLoading||!state.schools.some(item=>item.id===requested))return;
    PigeDiary.clearPilotContext(state.schoolId);
    rememberMenu(currentDesk);
    const page=state.page;
    const home=primaryDesk.context;
    resetDesks();
    home.state.schoolId=requested;
    await home.changeSchool();
    if(!home.state.schoolLoading&&home.state.schoolId===requested&&page!==home.state.page&&home.pageAllowed(page))await openDesk(page);
  }
  async function changeSchool():Promise<void>{
    if(!shell&&loadedSchoolId&&loadedSchoolId!==state.schoolId&&PigeEmail.hasUnsavedWork()){
      const requested=state.schoolId,scope=schoolSequence;
      state.schoolId=loadedSchoolId;
      if(!await PigeDialogs.confirm('A mensagem em edição será descartada ao trocar de escola.',
        {title:'Trocar de escola?',confirmLabel:'Descartar e trocar',cancelLabel:'Continuar editando',destructive:true})||
        scope!==schoolSequence||!state.user)return;
      state.schoolId=requested;
    }
    if(shell){resetDesks();state.page=pageAllowed('dashboard')?'dashboard':landingPage();pinHome(state.page);history.replaceState({},'','#/'+state.page);}
    state.portalTarget=null;closePersonRecord();const epoch=++schoolSequence,sid=state.schoolId;loadedSchoolId=sid;state.schoolLoading=true;
    ++sequence;++personSearchSequence;++studentSearchSequence;
    clearTimeout(personSearchTimer);clearTimeout(studentSearchTimer);
    rail.close();PigeSupport.dispose();PigeAPI.setActiveSchool(sid);state.cameraTarget='';state.captureName='';selectedFile=null;identityFiles={};clearProfilePreview();
    state.dashboard={} as Row;state.profileContext={} as Row;state.history=[];state.companies=[];state.supportHub=blankSupport();state.total=0;state.error='';state.success='';state.emailAvailable=false;state.certificateAlerts=[];state.institutionTab='general';state.modal=blankModal();state.assistSource='';state.studentChoices=[];state.personChoices=[];state.studentSearchBusy=false;state.personSearchBusy=false;state.pendencySummary={truncated:false,total_documents:0,scanned_students:0,total_students:0};
    state.movementYear='';
    clearMenu();archiveRows=[];state.academicFilter={year:'',unit:'',grade:'',shift:''};
    resetFilters();state.archiveFilter='active';state.lifecycleTarget=null;state.studentProtocols=[];state.studentProtocolTotal=0;clearPhotos();try{localStorage.setItem('pige-school',state.schoolId);}catch{/* Contexto incorporado sem localStorage. */}state.selectedStudent=null;state.contractEnrollmentId='';state.contractReviewIssuedId='';state.studentDocs={items:[],checklist:[],issued:[]};state.rows=[];state.catalogs={};state.reportRows=[];state.reportClass='';state.q='';state.pageNumber=1;
    legacyBackupFile=null;legacyMediaFile=null;state.emailStatus='idle';state.legacyImport={busy:false,backupName:'',mediaName:'',confirmation:'',error:'',preview:null,result:null,runs:[]};
    try{
      await refreshAccess();if(epoch!==schoolSequence)return;
      const savedYear=movementYears.get(movementKey());
      if(savedYear&&!isProfileRole()&&can('academic.read')){
        await loadCatalogs();if(epoch!==schoolSequence)return;
        if(state.catalogs['academic-years']?.some(y=>y.id===savedYear))state.movementYear=savedYear;
        else movementYears.delete(movementKey());
        applyMovementFilter();await loadPage();
      }else if(!isProfileRole()&&state.page!=='academic')await Promise.all([loadCatalogs(),loadPage()]);else await loadPage();
    }catch(error){if(epoch===schoolSequence)notify(error);}
    finally{if(epoch===schoolSequence){state.schoolLoading=false;if(shell)await Vue.nextTick(()=>restoreMenu(primaryDesk));refreshSupport();void loadPersonalTools();}}
  }
  async function loadCatalogs():Promise<void>{
    const sid=state.schoolId;
    const entries=await Promise.all(Object.keys(catalogLabels).filter(key=>can(key==='document-types'?'documents.read':'academic.read')).map(async key=>[key,await PigeAPI.request<Row[]>(`/schools/${sid}/${key}`)] as const));
    if(state.schoolId!==sid)return;
    state.catalogs=Object.fromEntries(entries);
    if(state.movementYear&&!state.catalogs['academic-years']?.some(y=>y.id===state.movementYear)){
      movementYears.delete(movementKey());state.movementYear='';
      if(shell)for(const desk of desks.values()){
        if(desk.context.state!==state)void desk.context.updateMovementList();
      }
      applyMovementFilter();
    }
  }
  async function loadSupportHub():Promise<void>{
    const sid=state.schoolId;
    const config=await PigeAPI.request<Row>('/schools/'+sid+'/support-hub');
    if(sid===state.schoolId)state.supportHub=config;
  }
  function portalRole():PigeUsers.PortalRole|null{
    if(state.selectedStudent&&state.page==='students')return 'student';
    if(state.personRecord&&state.page==='teachers')return 'teacher';
    if(state.personRecord&&state.page==='guardians')return 'guardian';
    return null;
  }
  async function openPortalAccess():Promise<void>{
    const role=portalRole(),person=state.selectedStudent?.person||state.personRecord?.person;
    if(!can('users.manage')||!role||!person||!state.schoolId||state.schoolLoading)return;
    const target:PigeUsers.PortalTarget={
      request:++portalRequestNumber, schoolId:state.schoolId, role, personId:person.id,
      name:text(person.name), email:text(person.email),
      creationHint:state.personRecord && (state.recordArchived||state.personRecord.person.archived)||state.selectedStudent?.status==='archived'
        ?'Restaure a ficha antes de criar um acesso.'
        :role==='guardian' && state.personRecord?.family.total===0
          ?'Vincule esta pessoa a um aluno na seção Responsáveis da ficha escolar para criar seu acesso.':'',
    };
    if(shell){await openDesk('users',target);return;}
    state.portalTarget=target;
    await navigate('users');
  }
  async function openWorkshopCampaigns():Promise<void>{
    if(!pageAllowed('workshopOffers'))return;
    await navigate('workshopOffers');
    if(currentDesk?.context.state.page==='workshopOffers')currentDesk.context.state.workshopCampaignRequest++;
  }
  async function openSiteEditor():Promise<void>{
    if(!can('schools.manage'))return;
    await navigate('community/site');
    if(currentDesk?.context.state.page==='community/site')currentDesk.context.state.websiteRequest++;
    else if(!shell&&state.page==='community/site')state.websiteRequest++;
  }
  async function navigate(page:string):Promise<void>{
    rail.close();clearMenu();
    page=canonicalPage(page);
    if(state.busy||state.schoolLoading||document.querySelector('dialog[open]')||(!taskState.paused&&(state.modal.kind||document.querySelector('.modal-backdrop'))))return;
    if(!pageAllowed(page)){
      state.error=page==='legacy-import'?'A portabilidade não está habilitada ou seu acesso não foi delegado nesta escola.':page==='contracts'?'Seu perfil não possui acesso aos documentos da escola.':integrationPages.includes(page)?'Seu perfil não possui acesso a esta integração.':'Seu perfil não possui acesso a esta página.';
      if(location.hash!==`#/${state.page}`)history.replaceState({},'',`#/${state.page}`);
      return;
    }
    if(page==='help' && state.page!=='help'){
      const source=['students','teachers','guardians'].includes(state.page)?'users':state.page;
      const topic=source==='diary' && !can('diary.configure')?'teacher':source;
      guideSelection.topic=state.guideChoices().find(item=>item.id===topic)?.id || 'navigation';
    }
    if(shell){await openDesk(page);return;}
    const scope=schoolSequence,origin=state.page;
    const draft=page!=='webmail'&&PigeEmail.hasUnsavedWork()?'A mensagem em edição será descartada.':
      page!==origin&&contractDirty()?'As alterações feitas no modelo serão descartadas.':'';
    if(draft&&!await PigeDialogs.confirm(draft,{title:'Sair da edição?',confirmLabel:'Descartar e sair',cancelLabel:'Continuar editando',destructive:true}))return;
    if(scope!==schoolSequence||origin!==state.page||!pageAllowed(page))return;
    closePersonRecord();resetFilters();state.archiveFilter='active';state.lifecycleTarget=null;state.registryFilter={type_code:'',entity_kind:'',active:''};state.registryFiltersOpen=false;state.page=page;state.pageNumber=1;state.q='';state.selectedStudent=null;state.error='';state.menuOpen=false;if(page!=='contracts'){state.contractEnrollmentId='';state.contractReviewIssuedId='';}
    applyMovementFilter();history.replaceState({},'',`#/${page}`);await safe(loadPage);
  }
  async function loadPage():Promise<void>{
    if(!state.schoolId)return;
    const current=++sequence,sid=state.schoolId;state.loading=true;state.rows=[];
    try{
      const query=`page=${state.pageNumber}&page_size=30&archived=${state.archiveFilter}&q=${encodeURIComponent(state.q)}&${filterQuery()}`;
      if(state.page==='legacy-import'){
        if(!adminTool('legacy-import')){state.page='dashboard';return;}
        state.total=0;
      }else if(state.page==='email'){
        state.total=0;state.emailStatus='idle';
        await loadWebmailPreference();
        if(state.user?.role==='admin'){
          try{
            const summary=await PigeAPI.request<{configuration?:{smtp_configured?:boolean}}>('/diagnostics/summary');
            if(current===sequence)state.emailStatus=summary.configuration?.smtp_configured?'configured':'missing';
          }catch{
            if(current===sequence)state.emailStatus='unavailable';
          }
        }
      }else if(state.page==='webmail'){
        state.sogoError='';state.sogoFallback=false;state.sogoStarting=false;
        await loadWebmailPreference();
        await Vue.nextTick();if(current===sequence&&sid===state.schoolId&&!state.sogoFallback)await openSogoWebmail();
      }else if(state.page in PigeOperations.pages){
        return;
      }else if([...workshopPages,'assistant','online','banking','integrations','connect','educacenso','diagnostics','diary','contracts','certificate','pending-signatures','signature-review','community','community/site','help','audit','users'].includes(state.page)){
        state.total=0;
      }else if(state.page==='dashboard'){
        if(isProfileRole()){
          const data=await PigeAPI.request<Row>('/profile/context');
          if(current===sequence)state.profileContext=data;
        }else{
          const filter=state.movementYear?'?academic_year_id='+encodeURIComponent(state.movementYear):'';
          const data=await PigeAPI.request<Row>(base()+'/dashboard'+filter);if(current===sequence)state.dashboard=data;
        }
      }else if(state.page==='academic'){
        archiveRows=[];
        await loadCatalogs();
        if(current!==sequence||sid!==state.schoolId)return;
        const rows=state.archiveFilter==='active'?[]:await PigeAPI.request<Row[]>(base()+'/'+state.catalog+'?archived='+state.archiveFilter);
        if(current===sequence&&sid===state.schoolId){archiveRows=rows;applyAcademicFilters();}
      }else if(state.page==='documents'){
        const data=await PigeAPI.request<PigeAPI.Page<Row>&typeof state.pendencySummary>(base()+'/document-pendencies?'+query);if(current===sequence){state.rows=data.items;state.total=data.total;state.pendencySummary=data;}
      }else if(state.page==='settings'){
        if(can('schools.manage')){
          const companies=await PigeAPI.request<Row[]>('/companies');if(current!==sequence||sid!==state.schoolId)return;state.companies=companies.filter(company=>company.id===school()?.company_id);
          await loadSupportHub();
        }
      }else if(state.page!=='reports'){
        const resource=['guardians','people',...Object.keys(businessTypes)].includes(state.page)?'persons':state.page;
        const rf=state.registryFilter,business=businessTypes[state.page];
        const suffix=(state.page==='guardians'?'&guardians_only=true':'')
          +((business?.code||rf.type_code)?'&type_code='+encodeURIComponent(business?.code||rf.type_code):'')
          +(rf.entity_kind?'&entity_kind='+rf.entity_kind:'')+(rf.active!==''?'&active='+rf.active:'');
        const data=await PigeAPI.request<PigeAPI.Page<Row>>(base()+'/'+resource+'?'+query+suffix);
        if(current===sequence&&sid===state.schoolId){state.rows=data.items;state.total=data.total;const photoRows=['students','teachers','employees'].includes(state.page)?data.items.map(x=>(x as {person?:unknown}).person):data.items;void hydratePhotos(photoRows);}
      }
    }finally{if(current===sequence)state.loading=false;}
  }
  const emailTab=Vue.reactive({value:''});
  const emailTabs=Vue.computed(()=>[
    ...(can('integrations.manage')||state.user?.role==='admin'?[{id:'notifications',label:'Envio de avisos'}]:[]),
    ...(state.user?.role==='admin'?[{id:'mailboxes',label:'Caixas institucionais'}]:[]),
    ...(state.user?.role==='admin'||state.emailAvailable?[{id:'webmail',label:'Webmail'}]:[]),
  ]);
  const currentEmailTab=Vue.computed(()=>emailTabs.value.some(tab=>tab.id===emailTab.value)?emailTab.value:(emailTabs.value[0]?.id||''));
  function emailTabKeys(event:KeyboardEvent):void{
    const target=PigePortalTabs.keyTarget(event,emailTabs.value.map(tab=>tab.id),currentEmailTab.value);
    if(target){emailTab.value=target;document.getElementById('email-tab-'+target)?.focus();}
  }
  function applyWebmailPreference(choice:MailWebmailChoice):void{
    state.webmailDefault=choice.default;state.webmailOverride=choice.override;
    state.sogoFallback=choice.effective==='alternative';
  }
  async function loadWebmailPreference():Promise<void>{
    const sid=state.schoolId,key=sid+':'+(state.user?.id||'');
    if(webmailPreferenceCache?.key===key&&Date.now()-webmailPreferenceCache.loadedAt<60000){
      applyWebmailPreference(webmailPreferenceCache.choice);return;
    }
    try{
      const choice=await PigeAPI.request<MailWebmailChoice>(base()+'/email/webmail-preference');
      if(sid!==state.schoolId||key!==sid+':'+(state.user?.id||''))return;
      applyWebmailPreference(choice);
      webmailPreferenceCache={key,loadedAt:Date.now(),choice};
    }catch(error){
      if(sid===state.schoolId)state.sogoError=(error as Error).message||'Não foi possível carregar a preferência do webmail.';
    }
  }
  async function saveWebmailPreference(mode:string):Promise<void>{
    if(!['inherit','sogo','alternative'].includes(mode))return;
    await safe(async()=>{
      const sid=state.schoolId,key=sid+':'+(state.user?.id||'');
      const choice=await PigeAPI.request<MailWebmailChoice>(base()+'/email/webmail-preference',
        {method:'PUT',body:JSON.stringify({mode})});
      if(sid!==state.schoolId)return;
      applyWebmailPreference(choice);
      webmailPreferenceCache={key,loadedAt:Date.now(),choice};
      state.sogoError='';
      state.success='Sua preferência de webmail foi atualizada.';
      if(state.page==='webmail'&&!state.sogoFallback){await Vue.nextTick();await openSogoWebmail();}
    });
  }
  async function saveWebmailDefault():Promise<void>{
    await safe(async()=>{
      const sid=state.schoolId,key=sid+':'+(state.user?.id||'');
      await PigeAPI.request(base()+'/email/webmail-default',
        {method:'PUT',body:JSON.stringify({mode:state.webmailDefault})});
      if(sid!==state.schoolId)return;
      if(webmailPreferenceCache?.key===key){
        const choice={...webmailPreferenceCache.choice,default:state.webmailDefault};
        choice.effective=choice.override==='inherit'?choice.default:choice.override;
        webmailPreferenceCache={key,loadedAt:Date.now(),choice};
        state.sogoFallback=choice.effective==='alternative';
      }
      state.success='Webmail padrão da instituição atualizado.';
    });
  }
  async function openSogoWebmail():Promise<void>{
    if(state.sogoStarting)return;
    const attempt=++sogoFrameAttempt;
    state.sogoStarting=true;state.sogoError='';
    try{
      const result=await PigeAPI.post<{ticket:string;action:string}>('/schools/'+state.schoolId+'/email/webmail-ticket',{});
      const target='pige-sogo-frame';
      const frame=document.getElementById(target) as HTMLIFrameElement|null;
      if(!frame)throw new Error('A tela do webmail ainda não está pronta. Tente novamente.');
      const form=document.createElement('form');form.method='post';form.action=result.action;form.target=target;form.hidden=true;form.acceptCharset='UTF-8';
      const input=document.createElement('input');input.type='hidden';input.name='ticket';input.value=result.ticket;form.append(input);document.body.append(form);form.submit();
      window.setTimeout(()=>form.remove(),3000);
      window.setTimeout(()=>{
        if(attempt===sogoFrameAttempt&&state.sogoStarting){
          state.sogoStarting=false;
          state.sogoError='O webmail demorou para responder. Verifique a conexão e tente novamente.';
        }
      },30000);
    }catch(error){
      if(attempt===sogoFrameAttempt){
        state.sogoStarting=false;
        state.sogoError=(error as Error).message||'Não foi possível abrir o webmail integrado.';
      }
    }
  }
  function webmailFrameLoaded():void{
    const frame=document.getElementById('pige-sogo-frame') as HTMLIFrameElement|null;
    try{
      const doc=frame?.contentDocument;
      if(doc?.URL==='about:blank')return;
      state.sogoStarting=false;
      if(!doc||state.sogoFallback)return;
      const contentType=(doc.contentType||'').toLowerCase();
      const message=(doc.body?.innerText||'').trim();
      if(contentType.includes('json')){
        let detail=message;
        try{const payload=JSON.parse(message) as {detail?:unknown;message?:unknown};detail=String(payload.detail||payload.message||message);}catch{/* keep response text */}
        state.sogoError=detail||'O webmail retornou uma resposta inválida.';
      }else if(message&&!/\bSOGo\b/i.test(doc.title||'')&&doc.querySelector('pre')){
        state.sogoError='O serviço de webmail retornou um erro: '+message.slice(0,300);
      }
    }catch{/* Browser security may block access after an upstream redirect. */state.sogoStarting=false;}
  }
  async function setCatalog(kind:string):Promise<void>{
    if(!(kind in catalogLabels)||!can(kind==='document-types'?'documents.read':'academic.read'))return;
    state.catalog=kind;state.q='';state.academicFilter={year:'',unit:'',grade:'',shift:''};applyMovementFilter();
    await safe(loadPage);
  }
  async function search():Promise<void>{state.pageNumber=1;await safe(loadPage);}
  function legacyImportFileChange(event:Event,kind:'backup'|'media'):void{
    const input=event.target as HTMLInputElement;const file=input.files?.[0]||null;
    if(kind==='backup'){legacyBackupFile=file;state.legacyImport.backupName=file?.name||'';}
    else{legacyMediaFile=file;state.legacyImport.mediaName=file?.name||'';}
    state.legacyImport.preview=null;state.legacyImport.result=null;state.legacyImport.confirmation='';state.legacyImport.error='';
  }
  function legacyImportForm():FormData{
    const form=new FormData();if(legacyBackupFile)form.append('backup',legacyBackupFile);
    if(legacyMediaFile)form.append('container_media',legacyMediaFile);return form;
  }
  async function previewLegacyImport():Promise<void>{
    state.legacyImport.error='';state.legacyImport.result=null;
    if(!legacyBackupFile){state.legacyImport.error='Selecione o backup ZIP ou o banco SQLite antes de gerar a prévia.';return;}
    state.legacyImport.busy=true;
    try{state.legacyImport.preview=await PigeAPI.request<LegacyImportPreview>(base()+'/legacy-import/preview',{method:'POST',body:legacyImportForm()});state.legacyImport.confirmation='';}
    catch(error){state.legacyImport.error=error instanceof Error?error.message:String(error);}
    finally{state.legacyImport.busy=false;}
  }
  async function applyLegacyImport():Promise<void>{
    const preview=state.legacyImport.preview;
    if(!preview||!legacyBackupFile){state.legacyImport.error='Gere uma prévia atualizada antes de importar.';return;}
    if(state.legacyImport.confirmation.trim().toUpperCase()!=='IMPORTAR'){state.legacyImport.error='Digite IMPORTAR para confirmar a gravação.';return;}
    state.legacyImport.busy=true;state.legacyImport.error='';
    try{
      const form=legacyImportForm();form.append('fingerprint',preview.fingerprint);form.append('confirmation',state.legacyImport.confirmation);
      state.legacyImport.result=await PigeAPI.request<LegacyImportResult>(base()+'/legacy-import/apply',{method:'POST',body:form});
      legacyBackupFile=null;legacyMediaFile=null;state.legacyImport.backupName='';state.legacyImport.mediaName='';state.legacyImport.confirmation='';state.legacyImport.preview=null;
      await loadLegacyImportRuns();
    }catch(error){state.legacyImport.error=error instanceof Error?error.message:String(error);}
    finally{state.legacyImport.busy=false;}
  }
  async function loadLegacyImportRuns():Promise<void>{state.legacyImport.runs=await PigeAPI.request<LegacyImportRun[]>(base()+'/legacy-import/runs');}
  function populatedImportTables():LegacyImportTable[]{return(state.legacyImport.preview?.tables||[]).filter(table=>table.rows>0);}
  async function downloadLegacyArchive(run:LegacyImportRun):Promise<void>{await safe(()=>PigeAPI.download(base()+'/legacy-import/runs/'+run.id+'/archive','pige360-portabilidade-'+run.id.slice(0,8)+'.jsonl'));}
  async function page(delta:number):Promise<void>{state.pageNumber+=delta;await safe(loadPage);}
  async function viewStudent(id:string):Promise<void>{
    if(shell&&state.page!=='students'&&pageAllowed('students')){await openDesk('students');return desks.get('students')?.context.viewStudent(id);}
    const sid=state.schoolId;state.loading=true;state.error='';
    try{
      const [student,docs,events,protocols]=await Promise.all([PigeAPI.request<Student>(base()+'/students/'+id),PigeAPI.request<typeof state.studentDocs>(base()+'/students/'+id+'/documents'),PigeAPI.request<Row[]>(base()+'/students/'+id+'/history'),PigeAPI.request<PigeAPI.Page<Row>>(base()+'/protocols?student_id='+id+'&page_size=100')]);
      if(sid!==state.schoolId)return;
      state.selectedStudent=student;state.studentDocs=docs;state.history=events;state.studentProtocols=protocols.items;state.studentProtocolTotal=protocols.total;void hydratePhotos([student.person,...(student.guardians||[]).map(g=>(g as {person?:unknown}).person)]);state.page='students';state.studentTab='cadastro';
    }catch(error){notify(error);}finally{state.loading=false;}
  }
  let recordSequence=0;
  function closePersonRecord():void{
    ++recordSequence;
    state.personRecord=null;
    state.familyBusy=false;
  }
  function recordKind():string{
    const kinds:Record<string,string>={teachers:'teacher',employees:'employee',guardians:'guardian'};
    return kinds[state.page]||businessTypes[state.page]?.code||'';
  }
  async function printStaff(kind:string):Promise<void>{await safe(async()=>{
    if(!state.personRecord)return;
    const direction=state.recordOrientation?'?orientation='+state.recordOrientation:'';
    await PigeAPI.download(base()+'/persons/'+state.personRecord.person.id+'/records/'+kind+'.pdf'+direction,'ficha-'+kind+'.pdf');
  });}
  function recordTabs():Option[]{
    const record=state.personRecord;
    if(!record)return [];
    const kind=recordKind();
    const tabs=[{value:'general',label:'Dados cadastrais'}];
    for(const profile of Object.keys(record.profiles)){
      if(!kind||kind===profile)tabs.push({value:profile,label:personTypeLabel(profile)});
    }
    if(kind==='guardian'||(!kind&&(record.family.total||record.person.is_guardian)))tabs.push({value:'family',label:'Vínculos familiares'});
    return tabs;
  }
  async function viewPersonRecord(row:Row,tab=''):Promise<void>{
    const person=(row.person as Row|undefined)||row, schoolId=state.schoolId, page=state.page;
    if(!can('people.read')||!registryPages.includes(page))return;
    const current=++recordSequence;
    state.familyBusy=false;
    try{
      const result=await PigeAPI.request<PigeDossier.Reply>(base()+'/persons/'+person.id+'/dossier');
      if(current!==recordSequence||state.schoolId!==schoolId||state.page!==page)return;
      state.recordArchived=Boolean(row.archived||result.person.archived);
      state.personRecord=result;
      const desired=tab||(recordKind()==='guardian'?'family':recordKind());
      state.recordTab=recordTabs().some(t=>t.value===desired)?desired:'general';
    }catch(error){if(current===recordSequence)notify(error);}
  }
  async function moreRecordFamily():Promise<void>{
    const record=state.personRecord,current=recordSequence;
    if(!record||state.familyBusy||record.family.items.length>=record.family.total)return;
    state.familyBusy=true;
    try{
      const next=await PigeAPI.request<PigeDossier.Reply['family']>(base()+'/persons/'+record.person.id+'/family?page='+(record.family.page+1));
      if(current===recordSequence)record.family={...next,items:[...record.family.items,...next.items]};
    }catch(error){if(current===recordSequence)notify(error);}
    finally{if(current===recordSequence)state.familyBusy=false;}
  }
  function recordDetails():{label:string;value:string}[]{
    const record=state.personRecord;
    if(!record)return [];
    const tab=state.recordTab, data=tab==='general'?record.person:record.profiles[tab];
    if(!data)return [];
    let fields:Field[];
    if(tab==='general'){
      const keys=['name','entity_kind',...(data.entity_kind==='organization'?['trade_name','cnpj','state_registration','municipal_registration','main_activity']:['social_name','cpf','birth_date']),'phone','phone_secondary','email','street','address_number','address_complement','district','city','state','postal_code','address','notes'];
      fields=personFields().filter(f=>keys.includes(f.key));
    }else if(tab==='teacher')fields=teacherFields();
    else if(tab==='employee')fields=employeeFields();
    else if(tab==='student')fields=studentFields();
    else{
      const business=Object.values(businessTypes).find(t=>t.code===tab);
      fields=[field('contact_name','Pessoa de contato'),field('category',business?.category||'Categoria'),field('reference','Referência interna'),field('notes','Observações deste vínculo')];
    }
    return fields.map(f=>{
      const raw=data[f.key], value=f.type==='enrollment-details'?PigeDossier.enrollmentDetailsSummary(raw):f.key==='cpf'?cpf(raw):f.type==='date'?date(raw):f.options?.find(o=>o.value===raw)?.label||text(raw);
      return {label:f.label,value:value||'Não informado'};
    });
  }
  function editRecord():void{
    const record=state.personRecord;
    if(!record||!can('people.write')||state.recordArchived||record.person.archived)return;
    const kind=recordKind(),profile=record.profiles[kind];
    if(kind==='teacher'&&profile)editTeacher({...profile,person:record.person});
    else if(kind==='employee'&&profile)editEmployee({...profile,person:record.person});
    else if(isBusiness())newBusiness(record.person);
    else editPerson(record.person);
  }
  async function studentList():Promise<void>{state.selectedStudent=null;await loadPage();}
  async function studentSection(tab:string):Promise<void>{
    state.studentTab=tab;
    const student=state.selectedStudent, sid=state.schoolId;
    if(tab==='protocolos'&&student&&can('protocols.read')){
      await safe(async()=>{const records=await PigeAPI.request<PigeAPI.Page<Row>>(base()+'/protocols?student_id='+student.id+'&page_size=100');
        if(state.schoolId===sid&&state.selectedStudent===student){state.studentProtocols=records.items;state.studentProtocolTotal=records.total;}
      });
    }
  }
  function openModal(kind:string,title:string,fields:Field[],values:PigeAPI.FormDataMap={},target:Row|null=null):void{
    resetPeopleSearch();
    const form:PigeAPI.FormDataMap={};for(const f of fields)form[f.key]=f.type==='enrollment-details'?PigeDossier.enrollmentDetails(values[f.key]):values[f.key]??(f.key==='entity_kind'?'individual':f.type==='checkbox'?(f.key==='active'):f.type==='number'?30:f.type==='multiselect'?[]:'');
    state.modal={kind,title,fields,form,target,action:'',error:''};state.personPhotoRemoved=false;state.personPhotoViewer=false;selectedFile=null;state.cameraTarget='';state.captureName='';clearProfilePreview();identityFiles={};state.error='';state.reuseTarget='';
    state.personTypeQuery='';state.assistSource='';
    if(dossier.eligible(kind)){
      const primary=kind.split('-')[0], additions:Field[]=[];
      const profileGroups:[string,Field[]][]=[['student',studentFields()],['teacher',teacherFields()],['employee',employeeFields()]];
      for(const config of Object.values(businessTypes)){
        profileGroups.push([config.code,[
          field('contact_name','Pessoa de contato'),
          field('category',config.category),
          field('reference','Referência interna'),
          field('notes','Observações deste vínculo','textarea',false,undefined,true)
        ]]);
      }
      for(const [profile,items] of profileGroups){
        if(primary===profile)continue;
        for(const item of items){const key=profile+'__'+item.key;additions.push({...item,key,label:personTypeLabel(profile)+' · '+item.label});form[key]=item.type==='enrollment-details'?PigeDossier.enrollmentDetails(null):item.key==='employment_type'?'other':item.key==='employment_status'?'active':item.type==='number'?0:'';}
      }
      state.modal.fields=[...fields,...additions];
    }
    const currentModal=state.modal;const loading=dossier.start(base(),kind,form,target);
    state.modalInitial=JSON.stringify(form);state.modalSection=modalSections()[0]?.id||'general';
    void loading.then(()=>{if(state.modal===currentModal)state.modalInitial=JSON.stringify(state.modal.form);});
  }
  function toggleMenuGroup(key:'cadastresOpen'|'documentsOpen'|'workshopsOpen'|'financeOpen'|'materialsOpen'|'stockOpen'|'integrationsOpen'|'publicityOpen'|'configurationOpen'|'adminMenuOpen'):void {
    if(!sidebarRail())state[key]=!state[key];
  }
  function modalDirty():boolean{return dossier.dirty()||JSON.stringify(state.modal.form)!==state.modalInitial||Boolean(selectedFile)||state.personPhotoRemoved||Boolean(identityFiles.logo)||Boolean(identityFiles.font);}
  async function closeModal(discard=false):Promise<void>{
    if(state.busy||PigeMFA.state.busy)return;
    if(state.modal.kind==='mfa-manage'&&PigeMFA.state.codes.length){PigeMFA.state.error='Guarde os códigos e confirme para continuar.';return;}
    const modal=state.modal,scope=schoolSequence;
    if(discard!==true&&modal.fields.length&&modalDirty()&&!await PigeDialogs.confirmDiscard())return;
    if(state.modal!==modal||scope!==schoolSequence||state.busy)return;
    if(modal.enrollmentReturn){resumeEnrollment(modal.enrollmentReturn);return;}
    clearProfilePreview();state.cameraTarget='';state.captureName='';selectedFile=null;state.personPhotoRemoved=false;state.personPhotoViewer=false;state.modal=blankModal();
  }
  function valuesFrom(row:Row|PigeAPI.Person,fields:Field[]):PigeAPI.FormDataMap {const map:PigeAPI.FormDataMap={};for(const f of fields)map[f.key]=f.type==='enrollment-details'?PigeDossier.enrollmentDetails((row as unknown as Record<string,Value>)[f.key]):(row as unknown as Record<string,Value>)[f.key]??(f.type==='multiselect'?[]:'');return map;}
  function personTypesFrom(row:unknown):string[]{const value=(row as {person_types?:unknown})?.person_types;return Array.isArray(value)?value.map(text):[];}
  function isBusiness():boolean{return Boolean(businessTypes[state.page]);}
  function isPersonModal():boolean{return ['person','guardian','student','student-edit','teacher','teacher-edit','employee','employee-edit','business'].includes(state.modal.kind);}
  const personalKeys=new Set(['social_name','cpf','birth_date','rg','rg_issuer','rg_state','rg_issued_on','birth_certificate','birth_city','birth_state','nationality','sex','gender','race_color','marital_status','mother_name','father_name','occupation','employer','education','emergency_contact_name','emergency_contact_phone']);
  function modalFieldRelevant(f:Field):boolean{
    const kind=state.modal.kind,legal=state.modal.form.entity_kind==='organization';
    if(kind==='user'&&f.key==='create_mailbox')return state.user?.role==='admin';
    if(kind==='user'&&f.key.startsWith('mailbox_'))return state.user?.role==='admin'&&Boolean(state.modal.form.create_mailbox);
    if(!isPersonModal())return true;
    if(f.key==='person_types')return false;
    if(f.key.includes('__'))return selectedPersonTypes().includes(f.key.split('__')[0]);
    if(f.key==='entity_kind'&&kind!=='person'&&kind!=='business')return false;
    if(['cnpj','trade_name','state_registration','municipal_registration','registration_status','opened_on','legal_nature','main_activity'].includes(f.key))return legal;
    return !(legal&&personalKeys.has(f.key));
  }
  const complementaryKeys=new Set(['social_name','birth_certificate','birth_city','birth_state','nationality','sex','gender','race_color','marital_status','rg','rg_issuer','rg_state','rg_issued_on','mother_name','father_name','notes','state_registration','municipal_registration']);
  function advancedPersonField(f:Field):boolean{return isPersonModal()&&complementaryKeys.has(f.key);}
  function modalFieldLabel(f:Field):string{if(f.key==='photo'&&state.modal.form.entity_kind==='organization')return 'Imagem / logotipo (PNG ou JPEG)';return f.key==='name'&&state.modal.form.entity_kind==='organization'?'Razão social':f.label;}
  function fieldSection(f:Field):string{
    if(!isPersonModal()&&!state.modal.kind.endsWith('-existing'))return 'details';
    const k=f.key;
    if(k.includes('__')||k.startsWith('business_')||studentFieldKeys.includes(k)||teacherProfileKeys.includes(k)||employeeProfileKeys.includes(k)||['occupation','employer','education'].includes(k))return 'specific';
    if(['postal_code','street','address_number','address_complement','district','city','state','country','address','phone','phone_secondary','email','emergency_contact_name','emergency_contact_phone'].includes(k))return 'contact';
    return 'general';
  }
  const sectionLabels:Record<string,{title:string;hint:string}>={
    general:{title:'Dados gerais',hint:'Identificação e documentos da pessoa. Os tipos são selecionados no topo.'},
    contact:{title:'Contatos e endereço',hint:'Informações compartilhadas entre os cadastros desta pessoa.'},
    specific:{title:'Dados específicos',hint:'Informações dos tipos selecionados. Matrículas e turmas continuam em seus próprios cadastros.'},
    links:{title:'Vínculos',hint:'Alunos, familiares e responsabilidades.'},
    details:{title:'Dados do lançamento',hint:'Revise as informações antes de confirmar.'}
  };
  function modalSections():{id:string;title:string;hint:string;fields:Field[]}[]{
    if(isEnrollmentForm()){
      const groups=[
        {id:'enrollment-student',title:'Aluno e vínculo financeiro',hint:'Selecione os cadastros que pertencem a esta matrícula.',keys:['student_id','financial_person_id']},
        {id:'enrollment-school',title:'Turma e matrícula',hint:'Confira o ano letivo, a turma e a data de entrada.',keys:['class_group_id','enrolled_on','enrollment_type']},
        {id:'enrollment-origin',title:'Origem e observações',hint:'Preencha as informações complementares quando forem necessárias.',keys:['origin_school','origin_city','entry_reason','external_reference','notes','reason']},
      ];
      return groups.map(g=>({...g,fields:state.modal.fields.filter(f=>g.keys.includes(f.key))})).filter(g=>g.fields.length);
    }
    return Object.entries(sectionLabels).map(([id,value])=>({id,...value,fields:state.modal.fields.filter(f=>modalFieldRelevant(f)&&fieldSection(f)===id)})).filter(s=>s.fields.length>0||(s.id==='links'&&familyRelevant()));
  }
  function isEnrollmentForm():boolean{return ['enrollment','draft-edit','reenroll'].includes(state.modal.kind);}
  function enrollmentStudent():Student|undefined{return state.studentChoices.find(row=>row.id===state.modal.form.student_id)||state.selectedStudent||undefined;}
  function enrollmentClass():Row|undefined{return state.catalogs['class-groups']?.find(row=>row.id===state.modal.form.class_group_id);}
  function modalTab(id:string):void{state.modalSection=id;void Vue.nextTick(()=>document.querySelector('.modal-form .modal-body')?.scrollTo({top:0}));}
  function visibleSection(id:string):boolean{if(isEnrollmentForm())return true;const all=modalSections();return (all.some(s=>s.id===state.modalSection)?state.modalSection:all[0]?.id)===id;}
  async function validateModal():Promise<boolean>{
    const detailsField=state.modal.fields.find(field=>field.type==='enrollment-details'&&modalFieldRelevant(field)&&PigeDossier.enrollmentDetailsError(state.modal.form[field.key]));
    if(detailsField){state.modal.error=PigeDossier.enrollmentDetailsError(state.modal.form[detailsField.key]);state.modalSection=fieldSection(detailsField);return false;}
    const form=document.querySelector<HTMLFormElement>('.modal-form');if(!form)return true;
    const invalid=Array.from(form.querySelectorAll<HTMLInputElement>('input,select,textarea')).find(el=>el.willValidate&&!el.validity.valid);
    if(!invalid)return true;
    const group=invalid.closest<HTMLElement>('[data-form-section]');if(group)state.modalSection=group.dataset.formSection||'';
    state.modal.error='';
    const details=invalid.closest('details');if(details)details.open=true;
    await Vue.nextTick();invalid.focus();invalid.checkValidity();return false;
  }
  function businessFields():Field[]{
    const common=personFields().filter(f=>!['person_types','birth_date','birth_certificate','birth_city','birth_state','nationality','sex','gender','race_color','marital_status','mother_name','father_name','occupation','employer','education','emergency_contact_name','emergency_contact_phone','rg','rg_issuer','rg_state','rg_issued_on'].includes(f.key));
    const config=businessTypes[state.page];
    return [...common,field('business_contact_name','Pessoa de contato'),field('business_category',config?.category||'Categoria'),field('business_reference','Referência interna'),field('business_notes','Observações deste vínculo','textarea',false,undefined,true)];
  }
  function newBusiness(existing:Row|null=null):void{
    const config=businessTypes[state.page];if(!config)return;
    const profile=(existing?.business_profiles as Record<string,PigeAPI.FormDataMap>|undefined)?.[config.code]||{};
    const fields=existing&&state.reuseTarget?businessFields().filter(f=>f.key.startsWith('business_')):businessFields();
    const values:PigeAPI.FormDataMap=existing?valuesFrom(existing,fields):{active:true,entity_kind:'individual'};
    for(const key of ['contact_name','category','reference','notes'])values['business_'+key]=profile[key]||'';
    openModal('business',(existing?'Editar ':'Cadastrar ')+config.singular,fields,values,existing);
    state.modal.action=config.code;
  }
  async function reusePerson():Promise<void>{await safe(async()=>{
    const target=state.page;await searchPersons();openModal('reuse','Vincular pessoa existente',[field('person_id','Pessoa cadastrada','person',true)]);state.reuseTarget=target;
  });}
  async function useExisting():Promise<void>{
    const row=state.personChoices.find(p=>p.id===state.modal.form.person_id);if(!row)throw new Error('Selecione a pessoa cadastrada.');
    const context=state.reuseTarget;
    if(context==='students')newStudent(row);
    else if(context==='teachers')newTeacher(row);
    else if(context==='employees')newEmployee(row);
    else if(context==='guardians'){
      await PigeAPI.post(base()+'/persons/'+row.id+'/responsible',{version:row.version,data:{}});
      state.modal=blankModal();await loadPage();state.success='Pessoa vinculada como responsável, sem duplicar seu cadastro.';
    }else if(businessTypes[context]){
      const config=businessTypes[context];
      openModal('business-existing','Adicionar vínculo de '+config.singular,businessFields().filter(f=>f.key.startsWith('business_')),{},row);state.modal.action=config.code;
    }
  }
  function personDocument(row:Row):string{return text(row.cnpj)||cpf(row.cpf);}
  function newPerson():void{openModal('person','Cadastrar pessoa',personFields(),{active:true,person_types:[]});}
  function newStudent(existing:Row|null=null):void{
    if(existing){openModal('student-existing','Adicionar aluno à pessoa',studentFields(),{},existing);return;}
    const fields=[...personFields(),...studentFields()];const birth=fields.find(f=>f.key==='birth_date');if(birth)birth.required=true;openModal('student','Cadastrar aluno',fields,{active:true,person_types:['student']});
  }
  function editStudent(student:Student|null=state.selectedStudent):void{
    if(!student)return;
    const types=personTypesFrom(student.person),personFieldsList=personFields(types),fields=[...personFieldsList,...studentFields()];
    openModal('student-edit','Editar cadastro completo do aluno',fields,{...valuesFrom(student.person,personFieldsList),...valuesFrom(student,studentFields()),is_guardian:student.person.is_guardian,person_types:types},student as unknown as Row);
  }
  function newGuardian():void{openModal('guardian','Cadastrar responsável',personFields(),{active:true,person_types:['guardian']});}
  function newTeacher(existing:Row|null=null):void{
    if(existing){openModal('teacher-existing','Adicionar professor à pessoa',teacherFields(),{employment_type:'other',employment_status:'active',workload_hours:0},existing);return;}
    openModal('teacher','Cadastrar professor',[...personFields(['teacher']),...teacherFields()],{active:true,person_types:['teacher'],employment_type:'other',employment_status:'active',workload_hours:0});
  }
  function editTeacher(row:Row):void{
    const person=(row as unknown as {person:PigeAPI.Person}).person,personList=personFields(personTypesFrom(person)),profileFields=teacherFields();
    openModal('teacher-edit','Editar cadastro do professor',profileFields.concat(personList),{...valuesFrom(person,personList),...valuesFrom(row,profileFields),person_types:personTypesFrom(person),is_guardian:person.is_guardian},row);
  }
  function newEmployee(existing:Row|null=null):void{
    if(existing){openModal('employee-existing','Adicionar funcionário à pessoa',employeeFields(),{employment_type:'other',employment_status:'active'},existing);return;}
    openModal('employee','Cadastrar funcionário',[...personFields(['employee']),...employeeFields()],{active:true,person_types:['employee'],employment_type:'other',employment_status:'active'});
  }
  function editEmployee(row:Row):void{
    const person=(row as unknown as {person:PigeAPI.Person}).person,personList=personFields(personTypesFrom(person)),profileFields=employeeFields();
    openModal('employee-edit','Editar cadastro do funcionário',profileFields.concat(personList),{...valuesFrom(person,personList),...valuesFrom(row,profileFields),person_types:personTypesFrom(person),is_guardian:person.is_guardian},row);
  }
  function editPerson(row:Row):void{const types=personTypesFrom(row);openModal(state.page==='guardians'?'guardian':'person',state.page==='guardians'?'Editar responsável':'Editar cadastro da pessoa',personFields(types),valuesFrom(row,personFields(types)),row);}
  function newCatalog(row:Row|null=null):void{
    if(!can(state.catalog==='document-types'?'documents.write':'academic.write'))return;
    const fields=catalogFields(state.catalog);
    const defaults:PigeAPI.FormDataMap={active:true,capacity:30,status:'active',level:'Educação básica'};
    if(!row&&state.catalog==='class-groups'){
      const {year,unit,grade,shift}=state.academicFilter;
      for(const [key,source,id] of [['academic_year_id','academic-years',year],['unit_id','units',unit],['grade_id','grades',grade],['shift_id','shifts',shift]]){
        if(id&&state.catalogs[source]?.some(item=>item.id===id&&(source==='academic-years'?item.status==='active':item.active)))defaults[key]=id;
      }
    }
    openModal('catalog',(row?'Editar ':'Cadastrar ')+catalogLabels[state.catalog],fields,row?valuesFrom(row,fields):defaults,row);
    state.modal.action=state.catalog;
  }
  function resetPeopleSearch():void{
    studentSearchSequence++;personSearchSequence++;
    if(studentSearchTimer)window.clearTimeout(studentSearchTimer);if(personSearchTimer)window.clearTimeout(personSearchTimer);
    studentSearchTimer=0;personSearchTimer=0;state.studentChoices=[];state.personChoices=[];
    state.studentSearchQuery='';state.personSearchQuery='';state.studentSearchBusy=false;state.personSearchBusy=false;
    state.studentSearchMessage='Digite ao menos 2 caracteres para pesquisar.';state.personSearchMessage='Digite ao menos 2 caracteres para pesquisar.';
  }
  function searchStudents(value=''):void{
    const query=text(value).trim(),request=++studentSearchSequence;state.studentSearchQuery=query;
    if(studentSearchTimer)window.clearTimeout(studentSearchTimer);state.studentChoices=[];
    if(query.length<2){state.studentSearchBusy=false;state.studentSearchMessage='Digite ao menos 2 caracteres para pesquisar.';return;}
    state.studentSearchBusy=true;state.studentSearchMessage='Buscando alunos…';
    studentSearchTimer=window.setTimeout(()=>{void (async()=>{
      try{const data=await PigeAPI.request<PigeAPI.Page<Student>>(base()+'/students?page_size=20&q='+encodeURIComponent(query));if(request!==studentSearchSequence)return;state.studentChoices=data.items;state.studentSearchMessage=data.total===0?'Nenhum aluno encontrado.':data.total>20?'Mais de 20 resultados; refine a busca.':`${data.total} aluno(s) encontrado(s).`;}
      catch{if(request===studentSearchSequence){state.studentChoices=[];state.studentSearchMessage='Não foi possível pesquisar alunos. Tente novamente.';}}
      finally{if(request===studentSearchSequence){state.studentSearchBusy=false;studentSearchTimer=0;}}
    })();},250);
  }
  function searchPersons(value=''):void{
    const query=text(value).trim(),request=++personSearchSequence;state.personSearchQuery=query;
    if(personSearchTimer)window.clearTimeout(personSearchTimer);state.personChoices=[];
    if(query.length<2){state.personSearchBusy=false;state.personSearchMessage='Digite ao menos 2 caracteres para pesquisar.';return;}
    state.personSearchBusy=true;state.personSearchMessage='Buscando pessoas…';
    personSearchTimer=window.setTimeout(()=>{void (async()=>{
      try{const data=await PigeAPI.request<PigeAPI.Page<Row>>(base()+'/persons?page_size=20&q='+encodeURIComponent(query));if(request!==personSearchSequence)return;state.personChoices=data.items;state.personSearchMessage=data.total===0?'Nenhuma pessoa encontrada. Confira o nome ou CPF antes de criar uma nova identidade.':data.total>20?'Mais de 20 resultados; refine a busca.':`${data.total} pessoa(s) encontrada(s).`;}
      catch{if(request===personSearchSequence){state.personChoices=[];state.personSearchMessage='Não foi possível pesquisar pessoas. Tente novamente.';}}
      finally{if(request===personSearchSequence){state.personSearchBusy=false;personSearchTimer=0;}}
    })();},250);
  }
  async function newEnrollment():Promise<void>{await safe(async()=>{
    await loadCatalogs();
    const selected=state.selectedStudent;
    const fields=[
      field('student_id','Aluno','student',true),field('class_group_id','Turma de destino','select',true,options('class-groups')),
      field('enrolled_on','Data da matrícula','date',true),
      field('enrollment_type','Tipo de entrada','select',true,[{value:'new',label:'Nova matrícula'},{value:'renewal',label:'Rematrícula'},{value:'transfer_in',label:'Transferência recebida'},{value:'returning',label:'Retorno'}]),
      field('financial_person_id','Responsável financeiro','person'),field('origin_school','Escola de origem'),field('origin_city','Cidade de origem'),
      field('entry_reason','Motivo / observação de entrada','textarea',false,undefined,true),field('external_reference','Referência externa'),field('notes','Observações','textarea',false,undefined,true)
    ];
    openModal('enrollment','Nova matrícula',fields,{student_id:selected?.id||'',enrolled_on:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),enrollment_type:'new'});
    if(selected)state.studentChoices=[selected];
  });}
  async function viewEnrollment(id:string):Promise<void>{await safe(async()=>{const school=state.schoolId;const modal=state.modal;const data=await PigeAPI.request<Row>(base()+'/enrollments/'+id);if(state.schoolId!==school || state.modal!==modal)return;openModal('enrollment-detail','Matrícula '+text(data.number),[],{},data);});}
  async function contractsForEnrollment(id:string,issuedId=''):Promise<void>{state.modal=blankModal();
    if(shell){if(!pageAllowed('contracts'))return;await openDesk('contracts');const target=desks.get('contracts');if(target){target.context.state.contractEnrollmentId=id;target.context.state.contractReviewIssuedId=issuedId;}}
    else {state.contractEnrollmentId=id;state.contractReviewIssuedId=issuedId;await navigate('contracts');}}
  function editDraft():void{
    const target=state.modal.target;if(!target||target.status!=='draft')return;
    const groups=options('class-groups').filter(o=>state.catalogs['class-groups'].find(c=>c.id===o.value)?.academic_year_id===target.academic_year_id);
    const fields=[field('class_group_id','Turma de destino','select',true,groups),field('enrolled_on','Data da matrícula','date',true),field('notes','Observações','textarea',false,undefined,true),field('reason','Motivo da alteração','textarea',true,undefined,true)];
    openModal('draft-edit','Editar pré-matrícula',fields,valuesFrom(target,fields),target);
  }
  function showProtocol(data:Row):void{
    openModal('protocol-detail','Protocolo '+text(data.number),[],{},data);
  }
  async function viewProtocol(id:string):Promise<void>{await safe(async()=>{
    const school=state.schoolId,modal=state.modal;
    const data=await PigeAPI.request<Row>(base()+'/protocols/'+encodeURIComponent(id));
    if(state.schoolId===school && state.modal===modal)showProtocol(data);
  });}
  function timestamp(value:string):string{
    return value?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Bahia'}).format(new Date(value)):'';
  }
  function protocolNote():void{
    const target=state.modal.target;if(!target)return;
    openModal('protocol-note',target.requester_user_id?'Adicionar nota interna':'Registrar atendimento',[field('message','Registro do atendimento','textarea',true,undefined,true)],{},target);
  }
  function replyProtocol():void{
    const target=state.modal.target;if(!target?.requester_user_id||!can('protocols.write')||['completed','cancelled'].includes(text(target.status)))return;
    openModal('protocol-reply','Responder ao solicitante',[field('message','Mensagem para o solicitante','textarea',true,undefined,true),field('attachment','Anexo (opcional)','file',false,undefined,true)],{},target);
    state.modal.action=crypto.randomUUID();
  }
  function startPortalProtocol():void{
    if(!can('protocols.write'))return;
    openModal('protocol-contact','Iniciar atendimento no portal',[field('kind','Assunto','text',true),field('description','Mensagem para o solicitante','textarea',true,undefined,true)]);
    state.modal.lookup={query:'',requesters:[],students:[],role:'',page:1,total:0,pageSize:20,busy:false,studentsBusy:false,searched:false,searchEpoch:0,studentEpoch:0,error:''};
    Object.assign(state.modal.form,{requester_user_id:'',student_id:'',category:'secretaria'});
    state.modalInitial=JSON.stringify(state.modal.form);
    state.modal.action=crypto.randomUUID();
  }
  function eligibleProtocolStudents():ProtocolStudent[]{
    const {form,lookup}=state.modal;
    return (lookup?.students||[]).filter(s=>form.category==='financeiro'?s.financial_authorized:form.category==='pedagogico'?s.academic_authorized:s.academic_authorized||s.financial_authorized);
  }
  function syncProtocolStudent():void{
    const form=state.modal.form,allowed=eligibleProtocolStudents();
    if(!allowed.some(s=>s.id===form.student_id))form.student_id=allowed.length===1?allowed[0].id:'';
  }
  function clearProtocolRequester():void{
    const {lookup,form}=state.modal;if(!lookup)return;
    lookup.role='';lookup.students=[];lookup.studentsBusy=false;lookup.studentEpoch++;
    form.requester_user_id='';form.student_id='';
  }
  function protocolQueryChanged():void{
    const {lookup}=state.modal;if(!lookup)return;
    clearProtocolRequester();lookup.searchEpoch++;lookup.requesters=[];lookup.busy=false;lookup.searched=false;lookup.error='';
  }
  async function searchProtocolRequesters(page=1):Promise<void>{
    const modal=state.modal,lookup=modal.lookup;if(!lookup)return;
    clearProtocolRequester();const epoch=++lookup.searchEpoch;
    lookup.busy=true;lookup.error='';lookup.requesters=[];lookup.searched=false;
    try{
      const query=new URLSearchParams({q:lookup.query.trim(),page:String(page)});
      const result=await PigeAPI.request<PigeAPI.Page<ProtocolRequester>>(base()+'/protocol-requesters?'+query);
      if(state.modal!==modal||epoch!==lookup.searchEpoch)return;
      lookup.page=result.page;lookup.pageSize=result.page_size;lookup.total=result.total;lookup.requesters=result.items;lookup.searched=true;
    }catch(error){if(state.modal===modal&&epoch===lookup.searchEpoch)lookup.error=text((error as Error).message);}
    finally{if(state.modal===modal&&epoch===lookup.searchEpoch)lookup.busy=false;}
  }
  async function chooseProtocolRequester(id:string):Promise<void>{
    const modal=state.modal,lookup=modal.lookup;if(!lookup)return;
    clearProtocolRequester();lookup.error='';
    const recipient=lookup.requesters.find(item=>item.id===id);if(!recipient)return;
    modal.form.requester_user_id=id;lookup.role=recipient.role;
    if(recipient.role!=='guardian' && modal.form.category==='financeiro')modal.form.category='secretaria';
    if(recipient.role==='teacher')return;
    const epoch=lookup.studentEpoch;lookup.studentsBusy=true;
    try{
      const result=await PigeAPI.request<{items:ProtocolStudent[]}>(base()+'/protocol-requesters/'+encodeURIComponent(id)+'/students');
      if(state.modal!==modal||lookup.studentEpoch!==epoch)return;
      lookup.students=result.items;syncProtocolStudent();
    }catch(error){if(state.modal===modal&&lookup.studentEpoch===epoch)lookup.error=text((error as Error).message);}
    finally{if(state.modal===modal&&lookup.studentEpoch===epoch)lookup.studentsBusy=false;}
  }
  function protocolNoticeLabel(notice:ProtocolNotification):string{
    const channel=notice.channel==='email'?'e-mail':'WhatsApp';
    if(notice.status==='completed')return 'Aceito pelo serviço de '+channel;
    const status={pending:'Na fila de envio',retry:'Aguardando nova tentativa',processing:'Envio em andamento',failed:'Falha no envio',uncertain:'Envio sem confirmação do serviço'};
    return 'Aviso por '+channel+' · '+status[notice.status];
  }
  function protocolEvents(visibility:'internal'|'public'):ProtocolEvent[]{
    const events=state.modal.target?.history as ProtocolEvent[]|undefined;
    return (events||[]).filter(event=>visibility==='public'?event.visibility==='public':event.visibility!=='public');
  }
  async function protocolAttachment(protocolId:string,attachment:{id:string;name:string}):Promise<void>{
    await safe(()=>PigeAPI.download(base()+'/protocols/'+encodeURIComponent(protocolId)+'/attachments/'+encodeURIComponent(attachment.id),attachment.name));
  }
  async function protocolReceipt(id:string):Promise<void>{await safe(()=>PigeAPI.download(base()+'/protocols/'+id+'/pdf','comprovante-protocolo.pdf'));}
  async function exportPendencies(format:string):Promise<void>{await safe(()=>PigeAPI.download(base()+'/reports/document-pendencies.'+format+'?q='+encodeURIComponent(state.q)+'&'+filterQuery(),'pendencias-documentais.'+format));}
  function startMovement(action:string):void{
    const target=state.modal.target;if(!target)return;
    const titles:Record<string,string>={activate:'Ativar matrícula',change_class:'Mudar de turma / turno',suspend:'Suspender matrícula',reactivate:'Reativar matrícula',transfer:'Registrar transferência externa',cancel:'Cancelar matrícula',complete:'Concluir matrícula'};
    const fields=[field('reason','Motivo / justificativa','textarea',true,undefined,true)];
    if(action==='change_class')fields.unshift(field('class_group_id','Turma de destino','select',true,options('class-groups')));
    openModal('movement',titles[action],fields,{},target);state.modal.action=action;
  }
  function reenroll():void{
    const target=state.modal.target;if(!target)return;
    openModal('reenroll','Rematricular em outro ano', [field('class_group_id','Turma do novo período','select',true,options('class-groups')),field('enrolled_on','Data da rematrícula','date',true),field('notes','Observações','textarea',false,undefined,true)],{enrolled_on:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())},target);
  }
  function enrollmentLinkStudentId():string{
    const modal=state.modal;
    if(modal.kind==='enrollment')return text(modal.form.student_id);
    if(modal.kind==='movement' && ['activate','reactivate'].includes(modal.action))return text(modal.target?.student_id);
    return '';
  }
  async function linkFromEnrollment():Promise<void>{
    const modal=state.modal,id=enrollmentLinkStudentId(),scope=schoolSequence;
    if(!id||state.busy)return;
    state.busy=true;
    try{
      const student=await PigeAPI.request<Student>(base()+'/students/'+id);
      if(state.modal!==modal||schoolSequence!==scope||enrollmentLinkStudentId()!==id)return;
      const resume:EnrollmentReturn={modal,initial:state.modalInitial,student,students:state.studentChoices,people:state.personChoices,studentQuery:state.studentSearchQuery,personQuery:state.personSearchQuery};
      newLink();
      state.modal.enrollmentReturn=resume;
    }catch(error){if(state.modal===modal)modal.error=error instanceof Error?error.message:String(error);}
    finally{if(schoolSequence===scope)state.busy=false;}
  }
  function resumeEnrollment(resume:EnrollmentReturn):void{
    resetPeopleSearch();
    state.modal=resume.modal;state.modalInitial=resume.initial;
    state.studentChoices=resume.students;state.personChoices=resume.people;
    state.studentSearchQuery=resume.studentQuery;state.personSearchQuery=resume.personQuery;
    if(resume.students.length)state.studentSearchMessage='Confira o aluno selecionado.';
    if(resume.people.length)state.personSearchMessage='Confira a pessoa selecionada.';
  }
  function newLink():void{
    openModal('link','Vincular responsável', [field('person_id','Pessoa cadastrada','person',true),field('relationship','Parentesco / vínculo','text',true),field('legal','Responsável legal','checkbox'),field('financial','Responsável financeiro','checkbox'),field('pickup','Autorizado para retirada','checkbox'),field('primary_contact','Contato principal','checkbox')],{relationship:'Responsável',legal:true});
  }
  function editLink(link:Row):void{
    const resume=state.modal.enrollmentReturn;
    const fields=[field('relationship','Parentesco / vínculo','text',true),field('legal','Responsável legal','checkbox'),field('financial','Responsável financeiro','checkbox'),field('pickup','Autorizado para retirada','checkbox'),field('primary_contact','Contato principal','checkbox'),field('active','Vínculo ativo','checkbox')];
    openModal('link-edit','Editar vínculo familiar',fields,valuesFrom(link,fields),link);
    if(resume)state.modal.enrollmentReturn=resume;
  }
  function uploadDocument():void{openModal('upload','Receber documento', [field('document_type_id','Tipo de documento','select',true,options('document-types')),field('expires_on','Validade (opcional)','date'),field('file','Arquivo PDF, PNG ou JPEG','file',true,undefined,true),field('notes','Observações','textarea',false,undefined,true)]);}
  function fileChange(event:Event):void{selectedFile=(event.target as HTMLInputElement).files?.[0]||null;state.captureName=selectedFile?.name||'';}
  function hasSidebarPhoto():boolean{
    return isPersonModal()&&state.modal.fields.some(f=>f.type==='photo')&&modalSections().length>1;
  }
  function storedPersonPhoto():unknown{
    const target=state.modal.target?.person||state.modal.target;
    return hasSidebarPhoto()&&dossier.state.personId===String((target as Row|null)?.id||'')&&dossier.state.photoFileId!==undefined
      ? {photo_file_id:dossier.state.photoFileId}:target;
  }
  function canEditSidebarPhoto():boolean{return can('people.write')&&!state.busy&&!dossier.state.loading&&!dossier.state.error;}
  function personPhotoChange(event:Event):void{
    const input=event.target as HTMLInputElement;
    fileChange(event);clearProfilePreview();
    if(selectedFile){state.profilePhotoPreview=URL.createObjectURL(selectedFile);state.personPhotoRemoved=false;}
    if(hasSidebarPhoto())input.value='';
  }
  function editorPhoto():string{
    return state.personPhotoRemoved?'':state.profilePhotoPreview||photoSrc(storedPersonPhoto());
  }
  function personPhotoExists():boolean{return !state.personPhotoRemoved&&(Boolean(state.profilePhotoPreview)||Boolean(photoFileId(storedPersonPhoto())));}
  async function removeSidebarPhoto(event:Event):Promise<void>{
    if(!hasSidebarPhoto()||!canEditSidebarPhoto()||!personPhotoExists())return;
    const modal=state.modal,scope=schoolSequence;
    const fallback=(event.currentTarget as HTMLElement).closest('.dossier-photo-editor')?.querySelector<HTMLElement>('[data-photo-upload]');
    const storedPhoto=Boolean(photoFileId(storedPersonPhoto()));
    if(!await PigeDialogs.confirm(storedPhoto?'O cadastro ficará sem foto somente quando você salvar.':'A foto selecionada será descartada.',
      {title:'Excluir foto?',confirmLabel:storedPhoto?'Marcar para excluir':'Descartar foto',cancelLabel:'Voltar',destructive:true}))return;
    if(state.modal!==modal||schoolSequence!==scope||!canEditSidebarPhoto())return;
    state.personPhotoRemoved=storedPhoto;
    selectedFile=null;state.captureName='';clearProfilePreview();
    await Vue.nextTick();fallback?.focus({preventScroll:true});
  }
  function openPhotoViewer():void{if(editorPhoto())state.personPhotoViewer=true;}
  function closePhotoViewer(event:Event):void{
    const photoButton=(event.currentTarget as HTMLElement).closest('[data-photo-viewer]')?.parentElement?.querySelector<HTMLButtonElement>('[data-photo-enlarge]');
    state.personPhotoViewer=false;
    requestAnimationFrame(()=>{if(photoButton?.isConnected)photoButton.focus({preventScroll:true});});
  }
  function openCamera(target:string):void{if(!state.busy)state.cameraTarget=target;}
  function photoCaptured(file:File):void{const target=state.cameraTarget;if(!target)return;selectedFile=file;state.captureName=file.name;if(target!=='file'){clearProfilePreview();state.profilePhotoPreview=URL.createObjectURL(file);if(target==='user-photo')state.modal.form.remove_photo=false;if(target==='photo')state.personPhotoRemoved=false;}state.cameraTarget='';}
  function reviewDocument(doc:Row,status:string):void{openModal('review',status==='validated'?'Validar documento':status==='archived'?'Arquivar documento':'Rejeitar documento',[field('notes','Justificativa da análise','textarea',true,undefined,true)],{},doc);state.modal.action=status;}
  function waiveDocument():void{openModal('waiver','Dispensar documento obrigatório',[field('document_type_id','Tipo de documento','select',true,options('document-types')),field('reason','Motivo da dispensa','textarea',true,undefined,true)]);}
  function issueDocument(kind='student_record',enrollment:Row|null=null):void{
    const selected=state.selectedStudent;
    if(!selected&&!enrollment)return;
    const enrollmentChoices=(selected?.enrollments||[]).map(e=>({value:e.id,label:text(e.number)+' · '+getName('academic-years',e.academic_year_id)}));
    const fields=[field('kind','Documento','select',true,[{value:'student_record',label:'Ficha do aluno'},{value:'enrollment_receipt',label:'Comprovante de matrícula'},{value:'enrollment_declaration',label:'Declaração de matrícula'},{value:'enrollment_form',label:'Ficha de matrícula (inclusive rascunho)'}]),field('enrollment_id','Matrícula (comprovantes e declarações exigem situação ativa)','select',false,enrollment?[{value:enrollment.id,label:text(enrollment.number)}]:enrollmentChoices)];
    fields.push(field('orientation','Orientação da ficha do aluno','select',false,[{value:'portrait',label:'Retrato'},{value:'landscape',label:'Paisagem'}]));
    openModal('issue','Emitir documento em PDF',fields,{kind,enrollment_id:enrollment?.id||''},enrollment);
  }
  async function newProtocol(row:Row|null=null):Promise<void>{await safe(async()=>{
    if(row?.requester_user_id){
      const fields=[field('due_on','Prazo','date'),field('status','Situação','select',true,['open','in_progress','waiting','completed','cancelled'].map(v=>({value:v,label:label(v)})))];
      openModal('protocol','Atualizar protocolo',fields,valuesFrom(row,fields),row);return;
    }
    await searchStudents();const studentId=text(row?.student_id)||state.selectedStudent?.id;
    if(studentId&&!state.studentChoices.some(s=>s.id===studentId))state.studentChoices.unshift(await PigeAPI.request<Student>(base()+'/students/'+studentId));
    const fields=[field('kind','Tipo de solicitação','text',true),field('student_id','Aluno (opcional)','student'),field('description','Descrição / observações','textarea',false,undefined,true),field('due_on','Prazo','date'),field('status','Situação','select',true,['open','in_progress','waiting','completed','cancelled'].map(v=>({value:v,label:label(v)})))];openModal('protocol',row?'Atualizar protocolo':'Abrir protocolo',fields,row?valuesFrom(row,fields):{status:'open',student_id:studentId||''},row);});}
  async function editIdentity():Promise<void>{await safe(async()=>{
    await PigeInstitution.load();
    const fields=[field('display_name','Nome de apresentação da escola','text',true),field('short_name','Nome curto no aplicativo','text',true),field('primary_color','Cor principal','color',true),field('secondary_color','Cor dos títulos','color',true),field('font_family','Tipografia','select',true,[{value:'system',label:'Padrão do dispositivo'},{value:'arial',label:'Arial'},{value:'verdana',label:'Verdana'},{value:'georgia',label:'Georgia'},{value:'times',label:'Times New Roman'},{value:'custom',label:'Fonte própria da escola (tela e PDF)'}]),field('logo','Logotipo da escola (PNG, JPEG ou WebP)','identity-logo',false,undefined,true),field('font','Fonte da escola para tela e PDF (TTF ou WOFF2)','identity-font',false,undefined,true),field('font_license_confirmed','Confirmo a licença de uso web e incorporação em PDF da fonte enviada','checkbox'),field('remove_logo','Remover o logotipo atual','checkbox'),field('remove_font','Remover a fonte enviada anteriormente','checkbox'),field('show_login_portal_links','Exibir atalhos dos portais do professor e da família no login do gestor','checkbox',false,undefined,true)];
    const links=await PigeAPI.request<{teacher:string;family:string}>('/institution/access-links');
    const identity=PigeInstitution.state;
    openModal('identity','Identidade visual da escola',fields,{display_name:identity.display_name,short_name:identity.short_name,primary_color:identity.primary_color,secondary_color:identity.secondary_color,font_family:identity.font_family,show_login_portal_links:identity.show_login_portal_links},{id:'1',version:identity.version,...links});
  });}
  async function editEmbedding():Promise<void>{await safe(async()=>{
    state.embeddingProbe={busy:false,message:'',frame_policy:'',x_frame_options:''};
    const row=await PigeAPI.request<Row>('/institution/embedding');
    const fields=[field('enabled','Permitir abertura dentro dos sites autorizados','checkbox'),field('allowed_origins','Origens autorizadas — uma por linha','textarea',false,undefined,true),field('current_password','Sua senha atual para confirmar a alteração','password',true)];
    openModal('embedding-security','Incorporação no HUB',fields,{enabled:Boolean(row.enabled),allowed_origins:(row.allowed_origins as string[]).join('\n'),current_password:''},row);
  });}
  async function probeEmbedding():Promise<void>{
    const probe=state.embeddingProbe;probe.busy=true;probe.message='';probe.frame_policy='';probe.x_frame_options='';
    try{
      let method='HEAD';let response=await fetch('/',{method,cache:'no-store',credentials:'omit'});
      if(response.status===405){method='GET';response=await fetch('/',{method,cache:'no-store',credentials:'omit'});}
      const policies=response.headers.get('Content-Security-Policy')||'';
      probe.frame_policy=policies.split(/[,;]/).map(s=>s.trim()).filter(s=>s.startsWith('frame-ancestors')).join(' | ');
      probe.x_frame_options=response.headers.get('X-Frame-Options')||'';
      const blocked=probe.frame_policy.includes("'none'")||probe.x_frame_options.toUpperCase()==='DENY';
      probe.message=method+' '+response.status+' · versão '+(response.headers.get('X-App-Version')||'não informada')+'. '+(blocked?'A resposta pública ainda bloqueia incorporação. Salve as origens e confira se o proxy acrescenta restrições.':'Confira abaixo se a origem exata do HUB está autorizada em todas as políticas. O teste final é a abertura pelo navegador no HUB.');
      if(method==='GET')probe.message+=' O HEAD respondeu 405: a imagem/rota pública ainda precisa ser atualizada.';
    }catch(error){probe.message='Não foi possível verificar a resposta pública: '+(error instanceof Error?error.message:String(error));}
    finally{probe.busy=false;}
  }
  function identityFileChange(event:Event,key:string):void {if(key==='logo'||key==='font')identityFiles[key]=(event.target as HTMLInputElement).files?.[0];}
  async function manageUnits():Promise<void>{await navigate('academic');if(shell)await desks.get('academic')?.context.setCatalog('units');else await setCatalog('units');}
  function editMaintainer():void {
    const row=state.companies.find(c=>c.id===school()?.company_id);if(!row)return;
    const fields=companyFields();
    openModal('company-edit','Dados da mantenedora',fields,valuesFrom(row,fields),row);
  }
  function newCompany():void{openModal('company','Cadastrar empresa / mantenedora',companyFields());}

  const familyAssistFields=['name', 'cpf', 'birth_date', 'phone', 'email', 'rg', 'rg_issuer', 'birth_certificate', 'mother_name', 'father_name', 'postal_code', 'street', 'address_number', 'address_complement', 'district', 'city', 'state', 'country', 'address'];
  const companyExtra=[['trade_name','Nome fantasia'],['address','Endereço completo'],['postal_code','CEP'],['street','Logradouro'],['address_number','Número'],['address_complement','Complemento'],['district','Bairro'],['city','Cidade'],['state','UF'],['country','País'],['phone','Telefone'],['email','E-mail'],['registration_status','Situação cadastral'],['opened_on','Abertura'],['legal_nature','Natureza jurídica'],['main_activity','Atividade principal']];
  const setupCompany=Vue.reactive<Record<string,string>>(Object.fromEntries([['name',''],['document',''],...companyExtra.map(([key])=>[key,''])]));
  const setupCompanyFields=['name','document',...companyExtra.map(([key])=>key)];
  function companyFields():Field[]{return [field('name','Razão social','text',true),field('document','CPF / CNPJ'),...companyExtra.map(([key,caption])=>field(key,caption,key==='email'?'email':'text'))];}
  const assistRequest=PigeAPI.request;
  function assistEligible():boolean{return isPersonModal()||['company','company-edit','school'].includes(state.modal.kind);}
  function assistFields():string[]{return state.modal.fields.filter(f=>f.type!=='enrollment-details'&&modalFieldRelevant(f)).map(f=>f.key);}
  function assistCompany():boolean{return ['company','company-edit'].includes(state.modal.kind);}
  async function setupLookup<T>(path:string,options:RequestInit={}):Promise<T>{return PigeAPI.request<T>(path,{...options,headers:{'X-Setup-Token':state.setup.token}});}
  async function readResponsibleDocument(id:string):Promise<void>{await safe(async()=>{await searchPersons();openModal('ocr-target','Escolher pessoa responsável para a leitura',[field('person_id','Pessoa responsável cadastrada','person',true)]);state.assistSource=base()+'/files/'+id+'/ocr';});}
  function readStudentDocument(id:string):void{editStudent();state.assistSource=base()+'/files/'+id+'/ocr';}
  async function editIntake():Promise<void>{await safe(async()=>{const cfg=await PigeAPI.request<Row>('/institution/intake');openModal('intake-settings','Leitura de documentos e consultas cadastrais',[field('ocr_enabled','Ler dados de documentos','checkbox'),field('lookups_enabled','Permitir consulta online de CNPJ e CEP','checkbox')],{ocr_enabled:Boolean(cfg.ocr_enabled),lookups_enabled:Boolean(cfg.lookups_enabled)},cfg);});}

  function newSchool(row:Row|null=null):void{
    const fields=[field('company_id','Empresa / mantenedora','select',true,state.companies.map(c=>({value:c.id,label:text(c.name)}))),field('name','Nome da escola','text',true),field('address','Endereço','text',false,undefined,true),field('phone','Telefone'),field('email','E-mail','email'),field('document_policy','Pendências na ativação da matrícula','select',true,[{value:'warn',label:'Avisar sem bloquear'},{value:'block',label:'Exigir validação dos documentos obrigatórios'}]),field('active','Escola ativa','checkbox')];
    if(typeof row?.diary_catalog==='boolean')fields.push(field('diary_catalog','Habilitar catálogo curricular do Diário','checkbox'));
    openModal('school',row?'Editar escola':'Cadastrar escola',fields,row?valuesFrom(row,fields):{document_policy:'warn',active:true},row);
  }
  function editSupportHub():void{
    if(!state.schoolId)return;
    const fields=[field('enabled','Ativar atendimento','checkbox'),
      field('base_url','Endereço do serviço','url',false,undefined,true),
      field('token','Chave do canal de atendimento','password',false,undefined,true),
      field('position','Posição do botão','select',true,[{value:'left',label:'Esquerda'},{value:'right',label:'Direita'}]),
      field('widget_type','Tipo do botão','select',true,[{value:'expanded_bubble',label:'Com texto'},{value:'standard',label:'Compacto'}]),
      field('launcher_title','Texto do botão','text',true),field('launcher_tooltip','Título do botão ao passar o mouse')];
    openModal('support-hub','Atendimento da escola',fields,{...state.supportHub,token:'',enabled_areas:[...(state.supportHub.enabled_areas as string[]||[])]},{...state.supportHub,school_id:state.schoolId});
    state.modal.form.enabled_areas=[...(state.supportHub.enabled_areas as string[]||[])];
    state.modalInitial=JSON.stringify(state.modal.form);
  }
  async function loadMyPhoto():Promise<void>{
    const id=state.user?.id;
    if(state.userPhotoUrl)URL.revokeObjectURL(state.userPhotoUrl);state.userPhotoUrl='';
    if(!id||!state.user?.has_photo)return;
    try{const url=await PigeAPI.objectUrl('/auth/profile/photo');if(state.user?.id===id)state.userPhotoUrl=url;else URL.revokeObjectURL(url);}catch{/* Foto não bloqueia a sessão. */}
  }
  function clearProfilePreview():void{if(state.profilePhotoPreview)URL.revokeObjectURL(state.profilePhotoPreview);state.profilePhotoPreview='';}
  function myPhotoChange(event:Event):void{
    clearProfilePreview();selectedFile=(event.target as HTMLInputElement).files?.[0]||null;
    if(selectedFile&&selectedFile.size>2*1024*1024){state.modal.error='A foto deve ter no máximo 2 MB.';selectedFile=null;return;}
    if(selectedFile){state.profilePhotoPreview=URL.createObjectURL(selectedFile);state.modal.form.remove_photo=false;}
  }
  async function editMyProfile():Promise<void>{await safe(async()=>{
    const row=await PigeAPI.request<Row>('/auth/profile');
    const fields=[field('name','Nome de exibição','text',true),field('email','E-mail de acesso','email',true),field('phone','Telefone / WhatsApp','tel'),field('job_title','Cargo / função'),field('department','Setor / departamento'),field('photo','Foto do usuário (PNG, JPEG ou WebP, até 2 MB)','user-photo',false,undefined,true),field('remove_photo','Remover minha foto','checkbox'),field('bio','Sobre mim','textarea',false,undefined,true),field('current_password','Senha atual (somente para trocar o e-mail)','password')];
    clearProfilePreview();openModal('my-profile','Meu perfil',fields,{...valuesFrom(row,fields),remove_photo:false},row);
  });}
  function profilePassword():void{if(modalDirty()){state.modal.error='Salve ou cancele as alterações antes de trocar a senha.';return;}password();}
  function password():void{openModal('password','Alterar minha senha',[field('current_password','Senha atual','password',true),field('new_password','Nova senha (mínimo 12 caracteres)','password',true)]);}
  function archiveStudent():void{if(state.selectedStudent)openModal('archive','Arquivar cadastro do aluno',[field('reason','Justificativa','textarea',true,undefined,true)],{},state.selectedStudent);}
  async function downloadFile(id:string,name='documento.pdf'):Promise<void>{await safe(()=>PigeAPI.download(base()+'/files/'+id+'/download',name));}
  async function saveModal(activateEnrollment=false):Promise<void>{
    const modal=state.modal,scope=schoolSequence;
    if(!modal.kind||state.busy||confirmingEnrollment||dossier.state.loading||!await validateModal()||state.busy||confirmingEnrollment)return;
    const activate=modal.kind==='enrollment'&&activateEnrollment===true;
    if(activate){
      confirmingEnrollment=true;
      try{
        if(!await PigeDialogs.confirm('A matrícula será efetivada na turma selecionada e ocupará a vaga agora.',
          {title:'Efetivar matrícula?',confirmLabel:'Efetivar matrícula',cancelLabel:'Voltar'}))return;
      }finally{confirmingEnrollment=false;}
    }
    if(scope!==schoolSequence||state.modal!==modal||state.busy)return;
    state.busy=true;modal.error='';
    const form={...modal.form},target=modal.target,studentId=modal.enrollmentReturn?.student.id||state.selectedStudent?.id;let createdStudent:Student|null=null;let savedPersonId='';
    try{
      const photo=selectedFile;delete form.photo;
      if(modal.kind==='ocr-target'){const source=state.assistSource;const data=await PigeAPI.request<{person:Row}>(base()+'/persons/'+form.person_id+'/dossier');editPerson(data.person);state.assistSource=source;return;}
      if(modal.kind==='reuse'){await useExisting();return;}
      if(dossier.eligible(modal.kind)){
        const saved=await dossier.save(modal.kind,form,photo,state.personPhotoRemoved);savedPersonId=saved.person.id;
        if(modal.kind==='student'&&saved.profiles.student)createdStudent={...saved.profiles.student,person:saved.person} as unknown as Student;
      }else if(modal.kind==='business'||modal.kind==='business-existing'){
        const details:Record<string,Value>={};for(const key of ['contact_name','category','reference','notes']){details[key]=form['business_'+key]||'';delete form['business_'+key];}
        const endpoint=base()+'/business-persons/'+modal.action;
        if(modal.kind==='business-existing'){
          await PigeAPI.post(endpoint,{person_id:target!.id,version:target!.version,details});savedPersonId=target!.id;
        }else if(target){
          await PigeAPI.patch(endpoint+'/'+target.id,{version:target.version,person:form,details,...(state.personPhotoRemoved?{remove_photo:true}:{})});savedPersonId=target.id;
        }else{
          const created=await PigeAPI.post<Row>(endpoint,{person:form,details});savedPersonId=created.id;
        }
      }else if(modal.kind==='student-existing'){
        const studentData:{[key:string]:Value}={};for(const key of studentFieldKeys){studentData[key]=form[key]??'';}
        createdStudent=await PigeAPI.post<Student>(base()+'/students',{person_id:target!.id,...studentData});
        savedPersonId=target!.id;
      }else if(modal.kind==='student'){
        const studentData:{[key:string]:Value}={};for(const key of studentFieldKeys){studentData[key]=form[key]??'';delete form[key];}
        const types=Array.isArray(form.person_types)?form.person_types.map(text):[];
        const person={...form,person_types:Array.from(new Set([...types,'student'])),cpf:form.cpf||null,birth_date:form.birth_date||null,rg_issued_on:form.rg_issued_on||null,is_guardian:false};
        const previous=text(studentData.previous_school);createdStudent=await PigeAPI.post<Student>(base()+'/students',{person,previous_school:previous,...studentData});
        savedPersonId=createdStudent.person.id;
      }else if(modal.kind==='student-edit'){
        const studentData:{[key:string]:Value}={};for(const key of studentFieldKeys){studentData[key]=form[key]??'';delete form[key];}
        const personTarget=(target as unknown as Student).person;
        const types=Array.isArray(form.person_types)?form.person_types.map(text):[];
        await PigeAPI.patch(base()+'/persons/'+personTarget.id,{version:personTarget.version,data:{...form,person_types:Array.from(new Set([...types,'student'])),cpf:form.cpf||null,birth_date:form.birth_date||null,rg_issued_on:form.rg_issued_on||null,is_guardian:Boolean(personTarget.is_guardian)}});
        await PigeAPI.patch(base()+'/students/'+target!.id,{version:target!.version,data:studentData});
        savedPersonId=personTarget.id;
      }else if(['teacher','teacher-existing','teacher-edit','employee','employee-existing','employee-edit'].includes(modal.kind)){
        const isTeacher=modal.kind.startsWith('teacher'), profileKeys=isTeacher?teacherProfileKeys:employeeProfileKeys;
        const profileData:{[key:string]:Value}={};for(const key of profileKeys){profileData[key]=form[key]??(key==='workload_hours'?0:'');delete form[key];}
        if(modal.kind.endsWith('-existing')){
          await PigeAPI.post<Row>(base()+'/'+(isTeacher?'teachers':'employees'),{person_id:target!.id,...profileData});
          savedPersonId=target!.id;
        }else if(modal.kind.endsWith('-edit')){
          const personTarget=(target as unknown as {person:PigeAPI.Person}).person;
          const types=Array.isArray(form.person_types)?form.person_types.map(text):[];
          await PigeAPI.patch(base()+'/persons/'+personTarget.id,{version:personTarget.version,data:{...form,person_types:Array.from(new Set([...types,isTeacher?'teacher':'employee'])),cpf:form.cpf||null,birth_date:form.birth_date||null,rg_issued_on:form.rg_issued_on||null,is_guardian:Boolean(personTarget.is_guardian)}});
          await PigeAPI.patch(base()+'/'+(isTeacher?'teachers':'employees')+'/'+target!.id,{version:target!.version,data:profileData});
          savedPersonId=personTarget.id;
        }else{
          const types=Array.isArray(form.person_types)?form.person_types.map(text):[];
          const person={...form,person_types:Array.from(new Set([...types,isTeacher?'teacher':'employee'])),cpf:form.cpf||null,birth_date:form.birth_date||null,rg_issued_on:form.rg_issued_on||null,is_guardian:false};
          const created=await PigeAPI.post<Row>(base()+'/'+(isTeacher?'teachers':'employees'),{person,...profileData});
          savedPersonId=text((created.person as {id?:unknown})?.id);
        }
      }else if(modal.kind==='guardian'||modal.kind==='person'){
        const types=Array.isArray(form.person_types)?form.person_types.map(text):[];
        if(modal.kind==='guardian')types.push('guardian');
        const data={...form,person_types:Array.from(new Set(types)),cpf:form.cpf||null,birth_date:form.birth_date||null,rg_issued_on:form.rg_issued_on||null,is_guardian:modal.kind==='guardian'?true:Boolean(target?.is_guardian)};
        if(target){await PigeAPI.patch(base()+'/persons/'+target.id,{version:target.version,data});savedPersonId=target.id;}else{const created=await PigeAPI.post<PigeAPI.Person>(base()+'/persons',data);savedPersonId=created.id;}
      }
      if(photo&&savedPersonId&&!dossier.eligible(modal.kind)){
        const photoData=new FormData();photoData.append('file',photo);
        await PigeAPI.request(base()+'/persons/'+savedPersonId+'/photo',{method:'POST',body:photoData});
      }
      if(modal.kind==='catalog'){
        if(modal.action==='document-types')form.grade_id=form.grade_id||null;
        if(modal.action==='class-groups')form.capacity=Number(form.capacity);
        if(target)await PigeAPI.patch(base()+'/'+modal.action+'/'+target.id,{version:target.version,data:form});else await PigeAPI.post(base()+'/'+modal.action,form);
      }else if(modal.kind==='link'||modal.kind==='link-edit'){
        if(target)await PigeAPI.patch(base()+'/students/'+studentId+'/guardians/'+target.id,{version:target.version,data:{...form,person_id:target.person_id}});else await PigeAPI.post(base()+'/students/'+studentId+'/guardians',{...form,active:true});
        if(modal.enrollmentReturn){
          if(state.modal!==modal)return;
          resumeEnrollment(modal.enrollmentReturn);
          state.modal.error='';
          state.success='Vínculo salvo. Confira a turma e efetive a matrícula.';
          return;
        }
      }else if(modal.kind==='enrollment'){
        form.financial_person_id=form.financial_person_id||null;
        await PigeAPI.post(base()+'/enrollments'+(activate?'?activate=true':''),form);
      }
      else if(modal.kind==='draft-edit')await PigeAPI.patch(base()+'/enrollments/'+target!.id,{...form,version:target!.version});
      else if(modal.kind==='protocol-contact'||modal.kind==='protocol-reply'){
        let data:Row;
        if(modal.kind==='protocol-contact'){
          if(!modal.lookup?.role||!form.requester_user_id)throw new Error('Selecione o solicitante que receberá o atendimento.');
          const teacher=modal.lookup.role==='teacher';
          if(!teacher && !eligibleProtocolStudents().some(student=>student.id===form.student_id))throw new Error('Selecione um aluno com vínculo autorizado para esta categoria.');
          data=await PigeAPI.post<Row>(base()+'/protocols',{kind:text(form.kind).trim(),description:text(form.description).trim(),
            requester_user_id:form.requester_user_id,category:form.category,student_id:teacher?null:form.student_id,client_key:modal.action});
        }else{
          const payload=new FormData();payload.set('message',text(form.message).trim());payload.set('client_key',modal.action);
          if(photo)payload.set('file',photo);
          data=await PigeAPI.request<Row>(base()+'/protocols/'+encodeURIComponent(target!.id)+'/messages',{method:'POST',body:payload});
        }
        if(state.modal!==modal)return;
        const schoolId=state.schoolId;
        state.modal=blankModal();
        const cleared=state.modal;
        state.success=modal.kind==='protocol-contact'?'Atendimento iniciado no portal.':'Resposta publicada no portal.';
        await safe(loadPage);
        if(state.schoolId!==schoolId||state.modal!==cleared)return;
        if(modal.kind==='protocol-reply')showProtocol(data);else await viewProtocol(data.id);
        return;
      }
      else if(modal.kind==='protocol-note')await PigeAPI.post(base()+'/protocols/'+target!.id+'/notes',{...form,version:target!.version});
      else if(modal.kind==='movement')await PigeAPI.post(base()+'/enrollments/'+target!.id+'/movements',{...form,version:target!.version,action:modal.action});
      else if(modal.kind==='reenroll')await PigeAPI.post(base()+'/enrollments/'+target!.id+'/reenroll',form);
      else if(modal.kind==='upload'){
        if(!selectedFile)throw new Error('Selecione o documento.');const data=new FormData();data.append('file',selectedFile);for(const key of ['document_type_id','expires_on','notes'])if(form[key])data.append(key,text(form[key]));
        await PigeAPI.request(base()+'/students/'+studentId+'/documents',{method:'POST',body:data});
      }else if(modal.kind==='review')await PigeAPI.patch(base()+'/student-documents/'+target!.id,{version:target!.version,status:modal.action,notes:form.notes});
      else if(modal.kind==='waiver')await PigeAPI.post(base()+'/students/'+studentId+'/document-waivers',form);
      else if(modal.kind==='issue'){
        const id=studentId||text(target?.student_id);
        const result=await PigeAPI.post<Row>(base()+'/students/'+id+'/issued-documents',{kind:form.kind,enrollment_id:form.enrollment_id||null,orientation:form.kind==='student_record'?(form.orientation||null):null});
        try{
          await PigeAPI.download(base()+'/files/'+text(result.file_id)+'/download',text(form.kind)+'.pdf');
        }catch{
          state.modal=blankModal();
          throw new Error('Documento emitido. Abra Documentos na ficha do aluno para baixar a via salva.');
        }
      }else if(modal.kind==='protocol'){
        if(target?.requester_user_id)Object.assign(form,{kind:target.kind,description:target.description,student_id:target.student_id});
        form.student_id=form.student_id||null;form.due_on=form.due_on||null;
        if(target)await PigeAPI.patch(base()+'/protocols/'+target.id,{version:target.version,data:form});else await PigeAPI.post(base()+'/protocols',form);
      }else if(modal.kind==='support-hub'){
         const schoolId=text(target?.school_id);
         if(!schoolId||schoolId!==state.schoolId)throw new Error('Selecione a escola para configurar o atendimento.');
         const saved=await PigeAPI.request<Row>('/schools/'+schoolId+'/support-hub',{method:'PUT',body:JSON.stringify({
           version:target?.version,
           enabled:Boolean(form.enabled),
           enabled_areas:form.enabled_areas,
           base_url:text(form.base_url),
           token:text(form.token),
           position:text(form.position)||'left',
           widget_type:text(form.widget_type)||'expanded_bubble',
           launcher_title:text(form.launcher_title)||'Suporte',launcher_tooltip:text(form.launcher_tooltip)||'Abrir Conversa',
         })});
         state.supportHub=saved;
         refreshSupport();void loadPersonalTools();
       }else if(modal.kind==='identity'){
        const body=new FormData();
        for(const key of ['logo','font'])delete form[key];
        body.set('payload',JSON.stringify({...form,version:target!.version}));
        if(identityFiles.logo)body.set('logo',identityFiles.logo);
        if(identityFiles.font)body.set('font',identityFiles.font);
        const identity=await PigeAPI.request<PigeInstitution.Identity>('/institution/identity',{method:'PUT',body});
        PigeInstitution.apply(identity);
      }else if(modal.kind==='mfa-policy'){
        const updated=await PigeAPI.request<Row>('/institution/mfa',{method:'PUT',body:JSON.stringify({...form,version:target!.version})});state.modal=blankModal();if(updated.requires_login){await logout();state.success='Política de 2FA atualizada. Todos devem entrar novamente.';}return;
      }else if(modal.kind==='embedding-security'){
        const updated=await PigeAPI.request<Row>('/institution/embedding',{method:'PUT',body:JSON.stringify({version:target!.version,enabled:Boolean(form.enabled),allowed_origins:text(form.allowed_origins).split(/\r?\n/).map(v=>v.trim()).filter(Boolean),current_password:form.current_password})});
        state.modal=blankModal();
        if(updated.requires_login){await logout();state.success='Origens atualizadas. Entre novamente; os demais acessos também precisarão se autenticar.';return;}
        state.success='Segurança de incorporação atualizada.';return;
      }else if(modal.kind==='intake-settings')await PigeAPI.request('/institution/intake',{method:'PUT',body:JSON.stringify({...form,version:target!.version})});
      else if(modal.kind==='company-edit')await PigeAPI.patch('/companies/'+target!.id,{version:target!.version,data:form});
      else if(modal.kind==='company')await PigeAPI.post('/companies',form);
      else if(modal.kind==='school'){
        if(target)await PigeAPI.patch('/schools/'+target.id,{version:target.version,data:form});else await PigeAPI.post('/schools',form);
        state.schools=await PigeAPI.request<PigeAPI.School[]>('/schools');
      }else if(modal.kind==='my-profile'){
        const body=new FormData();const {photo,...payload}=form;body.set('payload',JSON.stringify({...payload,version:target!.version}));if(selectedFile)body.set('photo',selectedFile);
        const updated=await PigeAPI.request<PigeAPI.User&{requires_login:boolean}>('/auth/profile',{method:'PUT',body});
        state.modal=blankModal();clearProfilePreview();
        if(updated.requires_login){await logout();state.login.email=updated.email;state.success='E-mail atualizado. Entre novamente.';return;}
        state.user=updated;await loadMyPhoto();state.success='Perfil atualizado.';return;
      }else if(modal.kind==='password'){
        await PigeAPI.post('/auth/change-password',form);state.modal=blankModal();await logout();state.success='Senha alterada. Entre novamente.';return;
      }else if(modal.kind==='archive')await PigeAPI.post(base()+'/students/'+studentId+'/archive',{version:target!.version,data:{reason:form.reason}});
      if(photo||state.personPhotoRemoved){selectedFile=null;state.captureName='';clearProfilePreview();}state.personPhotoRemoved=false;
      state.modal=blankModal();
      state.success=modal.kind==='enrollment'?(activate?'Matrícula efetivada. A vaga está ocupada.':'Rascunho salvo. A vaga continua disponível.'):'Operação concluída com sucesso.';
      if(!['protocol','protocol-note'].includes(modal.kind))await loadCatalogs();
      if(createdStudent&&state.page==='enrollments'){await loadPage();state.success='Aluno cadastrado. Pesquise o nome no assistente para continuar.';}
      else if(createdStudent)await viewStudent(createdStudent.id);
      else if(studentId){const tab=state.studentTab;await viewStudent(studentId);state.studentTab=tab;}
      else {
        if(state.personRecord&&savedPersonId===state.personRecord.person.id)await viewPersonRecord(state.personRecord.person,state.recordTab);
        await loadPage();
      }
      if(modal.kind==='protocol-note')await viewProtocol(target!.id);
      if(modal.kind==='draft-edit')await viewEnrollment(target!.id);
    }catch(error){state.busy=false;modal.error=error instanceof Error?error.message:String(error);
      const errors=(error as {fields?:{field:string}[]})?.fields||[];
      const key=errors[0]?.field.split('.').at(-1);const field=modal.fields.find(f=>f.key===key||f.key==='business_'+key);
      if(field){state.modalSection=fieldSection(field);await Vue.nextTick();const input=document.getElementById('modal-field-'+field.key);const details=input?.closest('details');if(details)details.open=true;await Vue.nextTick();input?.focus();}
      if(state.modal!==modal)notify(error);
    }
    finally{state.busy=false;}
  }
  async function loadReport():Promise<void>{await safe(async()=>{if(!state.reportClass){state.reportRows=[];return;}const result=await PigeAPI.request<{items:Row[]}>(base()+'/reports/class/'+state.reportClass);state.reportRows=result.items;});}
  async function exportStudents():Promise<void>{await safe(()=>PigeAPI.download(base()+'/reports/students.csv','alunos.csv'));}
  async function exportClass():Promise<void>{if(state.reportClass)await safe(()=>PigeAPI.download(base()+'/reports/class/'+state.reportClass+'/pdf','alunos-da-turma.pdf'));}
  async function requestLogout():Promise<void>{
    if(await confirmWorkspaceExit('Sair da aplicação?','Descartar e sair'))await logout();
  }
  async function logout():Promise<void>{
    if(shell){if(state!==primaryDesk.context.state)return primaryDesk.context.logout();resetDesks();}
    movementYears.clear();state.movementYear='';
    ++assistantStatusRequest;assistantStatus.school='';assistantStatus.user='';assistantStatus.value={enabled:false,can_configure:false,configured:false,version:null};
    ++schoolSequence;++sequence;rail.close();PigeSupport.dispose();state.cameraTarget='';state.captureName='';state.schoolLoading=false;
    try{await PigeAPI.post('/auth/logout',{});}catch{/* Limpar a interface mesmo sem rede. */}
    if(state.userPhotoUrl)URL.revokeObjectURL(state.userPhotoUrl);state.userPhotoUrl='';clearProfilePreview();
    closePersonRecord();PigeAPI.clear();state.schoolId='';loadedSchoolId='';state.profileContext={} as Row;state.emailAvailable=false;state.certificateAlerts=[];state.user=null;state.page='dashboard';history.replaceState(null,'','#/dashboard');state.selectedStudent=null;state.contractEnrollmentId='';state.rows=[];state.dashboard={} as Row;state.studentDocs={items:[],checklist:[],issued:[]};state.history=[];state.studentProtocols=[];state.studentProtocolTotal=0;resetFilters();state.personChoices=[];state.studentChoices=[];clearPhotos();state.catalogs={};state.reportRows=[];state.companies=[];state.schools=[];state.supportHub=blankSupport();state.modal=blankModal();state.error='';state.login.password='';state.loginPasswordVisible=false;refreshSupport();
  }
  async function install():Promise<void>{if(shell&&state!==primaryDesk.context.state)return primaryDesk.context.install();if(installEvent){await installEvent.prompt();installEvent=null;state.canInstall=false;}}
  async function updateApp():Promise<void>{
    if(shell&&state!==primaryDesk.context.state)return primaryDesk.context.updateApp();
    if(!state.updateAvailable||updateRequested)return;
    if(waitingWorker){
      updateRequested=true;
      waitingWorker.postMessage({type:'SKIP_WAITING'});
      return;
    }
    if(await confirmWorkspaceExit('Atualizar a aplicação?','Atualizar aplicação'))location.reload();
  }
  function setupPWA():void{
    window.addEventListener('online',()=>{state.online=true;});window.addEventListener('offline',()=>{state.online=false;});
    window.addEventListener('beforeinstallprompt',(event)=>{event.preventDefault();installEvent=event as Event&{prompt:()=>Promise<void>};state.canInstall=true;});
    window.addEventListener('pige:email-account-changed',event=>{if((event as CustomEvent<{schoolId:string}>).detail?.schoolId===state.schoolId)void loadPersonalTools();});
    window.addEventListener('pige-session-expired',()=>{void logout();state.error='Sua sessão expirou. Entre novamente.';});
    window.addEventListener('popstate',()=>{
      // Voltar/avançar dispensa primeiro a decisão aberta. A guia continua no seu endereço.
      if(document.querySelector('dialog[open]'))history.replaceState({},'','#/'+currentDesk.context.state.page);
    });
    window.addEventListener('hashchange',()=>{
      const target=canonicalPage(location.hash.replace(/^#\/?/,''));
      const ctx=currentDesk.context;
      if(target===ctx.state.page)return;
      // O navegador já mudou o endereço. A rota visível permanece até a autorização da troca.
      history.replaceState({},'','#/'+ctx.state.page);
      if(target==='community/site')void ctx.openSiteEditor();
      else if(pageLabels[target])void ctx.navigate(target);
    });
    if('serviceWorker' in navigator&&window.isSecureContext){
      void navigator.serviceWorker.register('/sw.js').then(reg=>{
        if(reg.waiting){waitingWorker=reg.waiting;state.updateAvailable=true;}
        reg.addEventListener('updatefound',()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller){waitingWorker=worker;state.updateAvailable=true;}});});
      }).catch(()=>{/* A aplicação online continua disponível sem SW. */});
      navigator.serviceWorker.addEventListener('controllerchange',()=>{
        waitingWorker=null;
        if(updateRequested){updateRequested=false;void updateApp();}
      });
    }
  }
  function dispose():void{
    closePersonRecord();++sequence;++schoolSequence;++personSearchSequence;++studentSearchSequence;
    clearTimeout(personSearchTimer);clearTimeout(studentSearchTimer);clearPhotos();clearProfilePreview();
  }
  function assistantScope():{period:string;unit:string;periodLabel:string;unitLabel:string;label:string}{
    const academic=state.page==='academic',group=(state.catalogs['class-groups']||[]).find(row=>row.id===state.filters.class_group_id);
    const period=text(academic?state.academicFilter.year:['enrollments','documents'].includes(state.page)?
      state.filters.academic_year_id||group?.academic_year_id:state.movementYear)||'all';
    const unit=text(academic?state.academicFilter.unit:group?.unit_id)||'all';
    return {period,unit,periodLabel:period==='all'?'Todos os anos letivos':getName('academic-years',period),
      unitLabel:unit==='all'?'Todas as unidades':getName('units',unit),label:'Gestor · '+(school()?.name||'Instituição ativa')};
  }
  return {movementLabel,selectMovementYear,applyMovementFilter,updateMovementList,pageGroup,materialPages,stockPages,searchMenu,clearMenu,clearAcademicFilters,applyAcademicFilters,missingCatalogs,enrollmentDetailsError:PigeDossier.enrollmentDetailsError,enrollmentDetailsSummary:PigeDossier.enrollmentDetailsSummary,disabilityChoices:PigeDossier.disabilityChoices,learningDisorderChoices:PigeDossier.learningDisorderChoices,operator,tabIcon,rail,assistantScope,assistantTransport:PigeAPI.request,assistantDownload:PigeAPI.download,assistantStatus,assistantVisible,updateAssistantStatus,portalRole,openPortalAccess,printStaff,editorPhoto,personPhotoChange,hasSidebarPhoto,canEditSidebarPhoto,personPhotoExists,removeSidebarPhoto,openPhotoViewer,closePhotoViewer,viewPersonRecord,recordKind,recordTabs,recordDetails,editRecord,closePersonRecord,moreRecordFamily,openWorkshopCampaigns,openSiteEditor,studentList,studentSection,selectSchool,taskState,openDesk,closeDesk,closeOtherDesks,selectWorkspaceTab,toggleMenuGroup,toggleSidebar,sidebarRail,resumeForm,keyTabs,scrollTabs,pageAllowed,loadShell,landingPage,safe,initialize,setupPWA,dispose,afterMFA,dialogHost,academicPrepared,importedDataChanged,openCamera,photoCaptured,workshopPages,workshopViews:PigeWorkshops.managerViews,documentPages,configurationPages,supportAreas,supportAreaLabels,refreshAccess,isEnrollmentForm,enrollmentStudent,enrollmentClass,administrationPages,institutionTabs,catalogDescriptions,adminTool,manageRecord,lifecycleCompleted,request:PigeAPI.request,download:PigeAPI.download,state,base,familyAssistFields,assistRequest,assistFields,assistEligible,assistCompany,setupCompany,setupCompanyFields,companyExtra,setupLookup,readStudentDocument,readResponsibleDocument,editIntake,mfa:PigeMFA,dossier,selectedPersonTypes,availablePersonTypes,togglePersonType,lockedPersonType,familyRelevant,manageMFA,editMFAPolicy,editEmbedding,probeEmbedding,editMyProfile,myPhotoChange,profilePassword,registryPages,integrationPages,businessTypes,isBusiness,newBusiness,reusePerson,personDocument,modalSections,modalTab,visibleSection,modalFieldLabel,modalFieldRelevant,advancedPersonField,isPersonModal,personTypeOptions,personTypeLabel,modalDirty,contractDirty,identity:PigeInstitution.state,supportStatus:PigeSupport.status,editIdentity,identityFileChange,manageUnits,editMaintainer,text,can,isProfileRole,school,label,enrollmentLabel,date,cpf,initials,photoSrc,getName,options,pageLabels,financeNav,financePages,catalogLabels,configure,login,logout,requestLogout,navigate,changeSchool,setCatalog,search,page,loadPage,openSogoWebmail,webmailFrameLoaded,saveWebmailPreference,saveWebmailDefault,emailTab,emailTabs,currentEmailTab,emailTabKeys,legacyImportFileChange,previewLegacyImport,applyLegacyImport,populatedImportTables,downloadLegacyArchive,viewStudent,newPerson,newStudent,editStudent,newGuardian,newTeacher,editTeacher,newEmployee,editEmployee,editPerson,newCatalog,newEnrollment,viewEnrollment,contractsForEnrollment,startMovement,reenroll,newLink,enrollmentLinkStudentId,linkFromEnrollment,editLink,uploadDocument,fileChange,reviewDocument,waiveDocument,issueDocument,downloadFile,newProtocol,newCompany,newSchool,editSupportHub,password,archiveStudent,closeModal,saveModal,loadReport,exportStudents,exportClass,searchStudents,searchPersons,filteredClasses,clearFilters,yearChanged,editDraft,viewProtocol,protocolNote,timestamp,protocolReceipt,replyProtocol,startPortalProtocol,protocolLabels,protocolQueryChanged,searchProtocolRequesters,chooseProtocolRequester,eligibleProtocolStudents,syncProtocolStudent,protocolNoticeLabel,protocolEvents,protocolAttachment,exportPendencies,install,updateApp};
  }
  const components={'assistant-operator':PigeOperator.component,'assistant-core-panel':PigeAssistant.component,'workshop-panel':PigeWorkshops.component,'operations-panel':PigeOperations.component,'educacenso-panel':PigeEducacenso.component,'contract-value-field':PigeContractFields.component,'enrollment-workflow':PigeEnrollmentWorkflow.component,'academic-preparation':PigeAcademicPreparation.component,'notification-email':PigeNotificationEmail.component,'camera-capture':PigeCamera.component,'users-panel':PigeUsers.component,'institutional-email':PigeEmail.component,'audit-panel':PigeAudit.component,'lifecycle-panel':PigeLifecycle.component,'mailcow-panel':PigeMailcow.component,'school-community':PigeCommunity.component,'learning-panel':PigeLearning.component,'reports-panel':PigeReports.component,'legacy-import-panel':PigeLegacyImport.component,'diagnostics-panel':PigeDiagnostics.component,'expansion-panel':PigeExpansion.component,'diary-panel':PigeDiary.component,'contracts-panel':PigeContracts.component,'signing-panel':PigeSigning.component,'assist-panel':PigeAssist.component};
  function mountDesk(page:string,shared?:DeskContext,portalTarget?:PigeUsers.PortalTarget):Desk {
    const node=document.createElement('div');
    const layer=shell?document.createElement('div'):null;
    const context=createDesk(layer);
    if(portalTarget)context.state.portalTarget=portalTarget;
    if(shared){
      for(const key of ['user','schoolId','schools','catalogs','movementYear','configured','online','userPhotoUrl','canInstall','updateAvailable','emailAvailable','certificateAlerts','webmailDefault','webmailOverride','cadastresOpen','documentsOpen','workshopsOpen','configurationOpen','financeOpen','materialsOpen','stockOpen','publicityOpen','adminMenuOpen','integrationsOpen'] as const){
        Object.defineProperty(context.state,key,{configurable:true,get:()=>shared.state[key],set:value=>Reflect.set(shared.state,key,value)});
      }
      context.state.ready=true;context.state.page=page;context.applyMovementFilter();
    }
    const app=Vue.createApp({components,render:PigeRenders.app,setup(){
      if(layer)Vue.provide('school-dialog-host',layer);
      Vue.watch(()=>[context.state.user?.id,context.state.schoolId,context.state.filters.academic_year_id].join('|'),()=>{context.operator.open=false;});
      if(!shared){
        // The persistent shell owns one avatar; its actions follow the active desk.
        const active=()=>{void taskState.active;return currentDesk?.context||context;};
        PigeOperator.useLauncher({identity:()=>active().state.user?'pige-manager:'+active().state.user!.id:'',disabled:()=>active().state.busy||active().state.loading||active().state.schoolLoading,expanded:()=>active().operator.open,toggle:()=>{const target=active();if(!target.state.schoolId){target.state.error='Selecione uma instituição para abrir a conversa.';return;}target.operator.open=!target.operator.open;}});
      }
      if(!shared){
        Vue.onUnmounted(rail.dispose);Vue.onMounted(rail.mount);
        Vue.onMounted(()=>window.addEventListener('keydown',movementShortcut));
        Vue.onUnmounted(()=>window.removeEventListener('keydown',movementShortcut));
      }
      if(!shared)Vue.onMounted(()=>{PigeMFA.init(PigeAPI.request,context.afterMFA,context.logout);PigeDialogs.install();context.setupPWA();void context.initialize();});
      return context;
    }});
    app.component?.('document-editor',PigeDocumentEditor.component);
    const desk={context,node,app,scroll:0,changed:new Set<HTMLElement>(),initial:new WeakMap<HTMLElement,string>()};
    if(shell&&layer){
      node.className='school-task';
      const mount=document.createElement('div');node.append(mount,layer);
      (shared?parking:shell).appendChild(node);
      node.addEventListener('focusin',e=>{
        const field=e.target;
        if(field instanceof HTMLElement&&field.matches('input,textarea,select,[contenteditable="true"]')&&!desk.changed.has(field))desk.initial.set(field,fieldValue(field));
      });
      for(const event of ['input','change'])node.addEventListener(event,e=>{
        const field=e.target;
        if(!(field instanceof HTMLElement)||field.closest('.filter-bar,[data-workspace-filter]'))return;
        if(field.closest('form,[role="dialog"],textarea,[contenteditable="true"]'))desk.changed.add(field);
      });
      app.mount(mount);
    }else app.mount('#app');
    return desk;
  }
  if(shell){
    shell.replaceChildren();
    const holder=document.createElement('div');holder.hidden=true;document.body.append(holder);
    parking=document.createElement('div');holder.attachShadow({mode:'closed'}).append(parking);
    document.addEventListener('pige-pause-form',()=>{taskState.paused=true;});
  }
  primaryDesk=mountDesk('dashboard');currentDesk=primaryDesk;
}
