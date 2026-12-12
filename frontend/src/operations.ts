namespace PigeOperations {
  type Row = Record<string, any>;
  type Field = {
    name: string;
    label: string;
    type?: string;
    source?: string;
    choices?: string[];
    required?: boolean;
    children?: Field[];
    initial?: any;
    help?: string;
  };
  type Form = { name: string; path: string; permission: string; fields: Field[]; preset?: Row };
  const f = (name: string, label: string, type = 'text', required = false, initial?: any): Field => ({
    name,
    label,
    type: ['file_id', 'photo_id'].includes(name) ? 'attachment' : type,
    required,
    initial,
  });
  const opt = (name: string, label: string, source: string, required = false): Field => ({
    name,
    label,
    type: 'lookup',
    source,
    required,
  });
  const pick = (name: string, label: string, choices: string[], initial?: string): Field => ({
    name,
    label,
    type: 'select',
    choices,
    initial: initial || choices[0],
  });
  const repeat = (name: string, label: string, children: Field[], required = false): Field => ({
    name,
    label,
    type: 'rows',
    children,
    required,
  });
  const name = f('name', 'Descrição', 'text', true),
    reason = f('reason', 'Motivo', 'text', true),
    day = f('day', 'Data', 'date', true),
    amount = f('amount', 'Valor (R$)', 'money', true);
  const product = opt('product_id', 'Produto', 'produtos', true),
    person = opt('person_id', 'Pagador ou fornecedor', 'pessoas', true),
    student = opt('student_id', 'Aluno', 'alunos'),
    group = opt('class_id', 'Turma', 'turmas');
  const location = opt('location_id', 'Local', 'locations', true),
    account = opt('account_id', 'Conta de caixa ou banco', 'accounts', true),
    title = opt('title_id', 'Título', 'titles', true);
  const lot = f('lot', 'Lote'),
    ref = f('reference', 'Referência do documento'),
    qty = f('quantity', 'Quantidade', 'quantity', true);
  const list = opt('list_id', 'Lista', 'lists', true),
    when = f('due', 'Vencimento', 'date', true);
  const itemFields = [
    f('label', 'Descrição do item', 'text', true),
    f('quantity', 'Quantidade', 'integer', true, 1),
    f('price', 'Preço unitário (R$)', 'money', true),
  ];
  const billFields = [
    name,
    person,
    student,
    opt('unit_id', 'Unidade', 'unidades'),
    group,
    when,
    f('competence', 'Competência', 'date', true),
    f('installments', 'Parcelas', 'integer', true, 1),
    f('category', 'Categoria'),
    f('center', 'Centro de custo'),
    f('service', 'Serviço'),
    ref,
    repeat('items', 'Itens', itemFields, true),
    f('discount', 'Desconto (R$)', 'money'),
    f('interest', 'Juros (R$)', 'money'),
    repeat('allocations', 'Rateio', [
      f('label', 'Centro de custo', 'text', true),
      f('amount', 'Valor (R$)', 'money', true),
    ]),
    f('file_id', 'Referência do anexo'),
  ];
  const action = (name: string, path: string, permission: string, fields: Field[], preset?: Row): Form => ({
    name,
    path,
    permission,
    fields,
    preset,
  });
  const billKind = pick('side', 'Operação', ['receber', 'pagar']);
  const decision = (source: string, label: string) => [opt('id', label, source, true), reason];
  const editProduct = [
    f('description', 'Descrição', 'text', true),
    f('code', 'Código interno'),
    f('barcode', 'Código de barras'),
    f('category', 'Categoria'),
    f('subcategory', 'Subcategoria'),
    f('brand', 'Marca'),
    f('manufacturer', 'Fabricante'),
    f('reference', 'Referência'),
    f('unit', 'Unidade-base'),
    repeat('packages', 'Embalagens', [
      f('name', 'Embalagem', 'text', true),
      f('factor', 'Quantidade na unidade-base', 'quantity', true),
      f('barcode', 'Código de barras'),
    ]),
    repeat('suppliers', 'Fornecedores', [
      opt('person_id', 'Fornecedor', 'pessoas', true),
      f('reference', 'Código do fornecedor'),
    ]),
    f('cost', 'Custo (R$)', 'money'),
    f('price', 'Preço de venda (R$)', 'money'),
    repeat('unit_prices', 'Preços por unidade escolar', [
      opt('id', 'Unidade', 'unidades', true),
      f('price', 'Preço (R$)', 'money', true),
    ]),
    f('for_sale', 'Disponível para venda', 'check'),
    f('stockable', 'Item estocável', 'check'),
    f('ncm', 'NCM'),
    f('cest', 'CEST'),
    f('origin', 'Origem fiscal'),
    f('taxable_gtin', 'GTIN tributável'),
    f('taxable_unit', 'Unidade tributável'),
    f('taxable_factor', 'Conversão tributável', 'quantity'),
    f('fiscal_profile', 'Perfil fiscal e versão'),
    f('technical', 'Ficha técnica', 'textarea'),
    f('notes', 'Observação', 'textarea'),
    f('photo_id', 'Referência da foto'),
    f('active', 'Ativo', 'check', false, true),
  ];
  const stockFields = [
    pick('kind', 'Operação', [
      'entrada',
      'abertura',
      'doação',
      'devolução',
      'consumo',
      'dispensação',
      'perda',
      'transferência',
      'devolução fornecedor',
      'requisição',
      'atendimento',
      'liberar reserva',
      'inventário',
    ]),
    product,
    location,
    opt('target_id', 'Local de destino da transferência', 'locations'),
    opt('request_id', 'Requisição para atender ou liberar', 'requests'),
    qty,
    lot,
    f('package', 'Embalagem utilizada'),
    f('expires', 'Validade', 'date'),
    f('serial', 'Série'),
    ref,
    student,
    group,
    f('sector', 'Setor de destino'),
    f('receiver', 'Quem recebeu'),
    reason,
    f('file_id', 'Referência do anexo'),
  ];
  const cashFields = [
    pick('kind', 'Operação', [
      'baixa',
      'tarifa',
      'crédito',
      'adiantamento',
      'devolução',
      'transferência',
      'saída',
    ]),
    account,
    opt('target_id', 'Conta de destino da transferência', 'accounts'),
    opt('title_id', 'Título para baixa', 'titles'),
    day,
    amount,
    f('method', 'Forma'),
    opt('person_id', 'Titular do crédito', 'pessoas'),
    ref,
    reason,
    f('file_id', 'Referência do comprovante'),
  ];
  export const pages: Record<string, string> = {
    finOverview: 'Visão geral financeira',
    finReceive: 'Contas a receber',
    finInvoices: 'Faturas',
    finRules: 'Recorrências',
    finPay: 'Contas a pagar e despesas',
    finCash: 'Caixa e contas bancárias',
    finMatch: 'Conciliação',
    finReports: 'Relatórios financeiros',
    finSettings: 'Configurações financeiras',
    products: 'Produtos e materiais',
    supplyLists: 'Listas escolares',
    supplyDesk: 'Recepção por aluno',
    stockPlaces: 'Almoxarifados',
    stockRequests: 'Requisições e dispensação',
    stockLedger: 'Movimentações e Kardex',
    stockCount: 'Inventário',
    stockReports: 'Relatórios de estoque',
  };
  export function permission(page: string) {
    return page.startsWith('fin')
      ? 'finance.read'
      : page.startsWith('stock')
        ? 'stock.read'
        : 'materials.read';
  }
  const actions: Record<string, Form[]> = {
    products: [
      action('Novo produto', 'products', 'materials.catalog', editProduct),
      action('Importar produtos', 'product-import', 'materials.catalog', [
        f('productCSV', 'Arquivo CSV com descrição e códigos', 'file'),
      ]),
      action('Conferir seleção para venda', 'sale-eligibility', 'materials.read', [
        repeat('ids', 'Produtos disponíveis para venda', [opt('id', 'Produto', 'sale', true)], true),
      ]),
    ],
    supplyLists: [
      action('Montar lista', 'lists', 'materials.lists', [
        name,
        opt('year_id', 'Ano letivo', 'anos', true),
        pick('audience', 'Lista por', ['Turma', 'Série', 'Aluno']),
        opt('grade_id', 'Série', 'séries', true),
        opt('class_id', 'Turma', 'turmas', true),
        opt('student_id', 'Aluno', 'alunos', true),
        f('period', 'Período', 'text', true),
        opt('previous_id', 'Revisão da lista', 'lists'),
        repeat(
          'items',
          'Materiais',
          [
            product,
            qty,
            f('unit', 'Unidade'),
            f('due', 'Prazo', 'date'),
            f('optional', 'Opcional', 'check'),
            opt('substitute', 'Substituto autorizado', 'produtos'),
          ],
          true,
        ),
      ]),
      action('Publicar lista', 'list-publications', 'materials.lists', [list]),
      action('Cadastrar produto rápido', 'products', 'materials.catalog', [editProduct[0]]),
    ],
    supplyDesk: [
      action('Registrar conferência', 'deliveries', 'materials.receive', [
        { ...student, required: true },
        opt('list_id', 'Lista', 'applicableLists', true),
        opt('product_id', 'Produto', 'listProducts', true),
        opt('substitute_id', 'Equivalência', 'produtos'),
        qty,
        day,
        pick('kind', 'Operação', [
          'entrega',
          'devolução',
          'uso pelo aluno',
          'dispensa',
          'reabrir dispensa',
          'destinação coletiva',
        ]),
        opt('location_id', 'Local para destinação coletiva', 'locations'),
        f('condition', 'Condição'),
        reason,
        f('file_id', 'Referência do anexo'),
      ]),
    ],
    stockPlaces: [
      action('Autorizar professores a solicitar material', 'teacher-request-access', 'stock.manage', [
        location,
        repeat('teachers', 'Professores autorizados', [opt('id', 'Professor', 'usuarios', true)]),
      ]),
      action('Configurar valorização', 'stock-valuation', 'stock.manage', [
        pick('method', 'Método', ['Sem valorização', 'Custo de referência']),
      ]),
      action('Novo local', 'locations', 'stock.manage', [
        name,
        opt('unit_id', 'Unidade', 'unidades'),
        f('shelf', 'Endereço ou prateleira'),
        repeat('minimum', 'Estoque mínimo', [product, qty]),
        repeat('maximum', 'Estoque máximo', [product, qty]),
        repeat('managers', 'Responsáveis pelo local', [opt('id', 'Usuário', 'usuarios', true)]),
      ]),
    ],
    stockLedger: [
      action('Registrar movimentação', 'stock-movements', 'stock.issue', stockFields),
      action('Estornar movimento', 'stock-reversals', 'stock.adjust', decision('movements', 'Movimento')),
    ],
    stockRequests: [
      action('Reservar ou atender material', 'stock-movements', 'stock.issue', stockFields, {
        kind: 'requisição',
      }),
    ],
    stockCount: [
      action(
        'Registrar contagem',
        'stock-movements',
        'stock.inventory',
        stockFields.filter((x) => !['kind', 'target_id', 'request_id'].includes(x.name)),
        { kind: 'inventário' },
      ),
      action('Efetivar ajuste', 'inventory-adjustments', 'stock.adjust', decision('inventories', 'Contagem')),
    ],
    finReceive: [
      action('Novo recebível', 'titles', 'finance.write', billFields, { side: 'receber' }),
      action(
        'Vincular fatura',
        'invoices',
        'finance.write',
        [...billFields, repeat('title_ids', 'Títulos existentes', [title], true)],
        { side: 'receber' },
      ),
      action('Emitir Pix ou boleto', 'instruments', 'finance.write', [
        title,
        pick('channel', 'Canal escolhido', ['crm-finance', 'asaas-existente']),
        pick('billing_type', 'Meio', ['PIX', 'BOLETO']),
      ]),
    ],
    finInvoices: [
      action('Nova fatura', 'invoices', 'finance.write', billFields, { side: 'receber' }),
      action(
        'Efetivar documento',
        'invoice-actions/efetivar',
        'finance.write',
        decision('invoices', 'Documento'),
      ),
      action(
        'Cancelar documento',
        'invoice-actions/cancelar',
        'finance.reverse',
        decision('invoices', 'Documento'),
      ),
    ],
    finRules: [
      action('Nova recorrência', 'recurrences', 'finance.write', [
        billKind,
        ...billFields,
        f('interval', 'Intervalo em meses', 'integer', true, 1),
        f('end', 'Término', 'date'),
        f('automatic', 'Gerar ciclos automaticamente', 'check'),
        {
          name: 'instrument',
          label: 'Emissão opcional por ciclo',
          type: 'select',
          choices: ['', 'PIX', 'BOLETO'],
        },
        {
          name: 'channel',
          label: 'Canal para emissão por ciclo',
          type: 'select',
          choices: ['', 'crm-finance', 'asaas-existente'],
        },
      ]),
      ...['gerar', 'pausar', 'retomar', 'encerrar', 'reajustar'].map((v) =>
        action(
          v[0].toUpperCase() + v.slice(1) + ' recorrência',
          'recurrence-actions/' + v,
          v === 'reajustar' ? 'finance.approve' : 'finance.write',
          [
            opt('id', 'Regra', 'recurrences', true),
            when,
            reason,
            ...(v === 'reajustar' ? [f('new_price', 'Novo valor (R$)', 'money', true)] : []),
          ],
        ),
      ),
    ],
    finPay: [
      action('Lançar despesa', 'titles', 'finance.write', billFields, { side: 'pagar' }),
      action(
        'Aprovar despesa',
        'invoice-actions/aprovar',
        'finance.approve',
        decision('expenses', 'Despesa'),
      ),
      action(
        'Efetivar despesa',
        'invoice-actions/efetivar',
        'finance.write',
        decision('expenses', 'Despesa'),
      ),
    ],
    finCash: [
      action('Cadastrar caixa ou conta', 'accounts', 'finance.configure', [
        name,
        pick('kind', 'Tipo', ['caixa', 'banco']),
        f('opening', 'Saldo inicial (R$)', 'money'),
        f('cutoff', 'Data de corte', 'date', true),
        opt('unit_id', 'Unidade', 'unidades'),
        repeat('users', 'Acesso restrito aos usuários', [opt('id', 'Usuário', 'usuarios', true)]),
      ]),
      action('Registrar movimento de caixa', 'cash', 'finance.settle', cashFields),
      action('Estornar baixa ou movimento', 'cash-reversals', 'finance.reverse', [
        ...decision('entries', 'Lançamento'),
        day,
      ]),
      action('Fechar período', 'account-closings', 'finance.close', [
        account,
        f('end', 'Até a data', 'date', true),
        f('balance', 'Saldo conferido (R$)', 'money', true),
        reason,
      ]),
      action('Reabrir período', 'account-reopenings', 'finance.reopen', decision('closings', 'Fechamento')),
    ],
    finMatch: [
      action('Importar extrato com prévia', 'statements/preview', 'finance.reconcile', [
        account,
        pick('format', 'Formato', ['CSV', 'OFX']),
        f('content', 'Arquivo de extrato', 'file', true),
        pick('delimiter', 'Separador CSV', [';', ',']),
        pick('decimal_separator', 'Separador decimal', [',', '.']),
        pick('date_format', 'Formato de data', ['%Y-%m-%d', '%d/%m/%Y']),
        ...['date_column', 'amount_column', 'memo_column', 'id_column'].map((v, i) =>
          f(
            v,
            ['Coluna de data', 'Coluna de valor', 'Coluna de descrição', 'Coluna de identificador'][i],
            'text',
            false,
            ['data', 'valor', 'descricao', 'id'][i],
          ),
        ),
        f('start', 'Data inicial', 'date'),
        f('end', 'Data final', 'date'),
      ]),
      action('Conciliar movimento', 'statement-matches', 'finance.reconcile', [
        opt('line_id', 'Linha do extrato', 'statementLines', true),
        pick('kind', 'Classificação', [
          'títulos',
          'tarifa',
          'crédito',
          'adiantamento',
          'saída',
          'transferência',
          'devolução',
        ]),
        opt('target_id', 'Conta de destino', 'accounts'),
        repeat('allocations', 'Vínculos', [
          opt('entry_id', 'Baixa existente', 'entries'),
          opt('title_id', 'Título a baixar', 'titles'),
          amount,
        ]),
        f('fee', 'Tarifa descontada (R$)', 'money'),
        reason,
      ]),
    ],
    finSettings: [
      action('Editar configurações', 'finance-policy', 'finance.configure', [
        { ...f('approval', 'Exigir aprovação de despesas', 'check'),
          help: 'Quando ativada, exige aprovação antes de efetivar a despesa e gerar títulos a pagar.' },
        { ...f('native_issue', 'Permitir Pix e boleto pelo Asaas', 'check'),
          help: 'Utiliza a integração bancária já configurada. Esta opção por si só não emite cobranças.' },
        { ...f('auto_match', 'Conciliar automaticamente', 'check'),
          help: 'Ao importar o extrato, vincula uma baixa somente se houver uma única correspondência, com valor e referência iguais.' },
        { ...f('window', 'Tolerância de datas (dias)', 'integer', true, 5),
          help: 'A busca considera de 0 a 90 dias antes e depois da data do extrato. Use 0 para buscar apenas no mesmo dia.' },
      ]),
    ],
  };
  actions.finReceive.push(
    action(
      'Registrar recebimento',
      'cash',
      'finance.settle',
      [account, title, day, amount, f('method', 'Forma'), ref, reason],
      { kind: 'baixa' },
    ),
  );
  actions.finPay.push(
    action(
      'Registrar pagamento',
      'cash',
      'finance.settle',
      [account, title, day, amount, f('method', 'Forma'), ref, reason],
      { kind: 'baixa' },
    ),
  );
  actions.finInvoices.push(
    action('Efetivar faturas em lote', 'draft-batches/preview', 'finance.write', [
      repeat('ids', 'Faturas em rascunho', [opt('id', 'Fatura', 'draftInvoices', true)], true),
    ]),
  );
  actions.finMatch.push(
    action('Registrar divergência', 'statement-divergences', 'finance.reconcile', [
      opt('line_id', 'Movimento', 'statementLines', true),
      reason,
    ]),
  );
  actions.supplyDesk.push(
    action('Corrigir conferência', 'delivery-corrections', 'materials.receive', [
      opt('id', 'Protocolo de entrega', 'deliveries', true),
      day,
      reason,
    ]),
  );
  actions.finCash.push(
    action('Aplicar crédito em título', 'credit-applications', 'finance.approve', [
      opt('entry_id', 'Crédito de origem', 'entries', true),
      title,
      amount,
      day,
      reason,
    ]),
  );
  actions.finPay.push(
    action('Registrar despesa já paga', 'paid-expenses', 'finance.settle', [
      ...billFields,
      account,
      day,
      f('method', 'Forma'),
      reason,
    ]),
  );
  const newKey = () => PigeOnline.newId();
  const money = (v: number) =>
    Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v / 100);
  const initial = (fields: Field[]): Row =>
    Object.fromEntries(
      fields.map((x) => [
        x.name,
        x.type === 'rows'
          ? x.required
            ? [initial(x.children!)]
            : []
          : (x.initial ?? (x.type === 'check' ? false : '')),
      ]),
    );
  const states: Record<string, string> = {
    open: 'Em aberto',
    overdue: 'Vencido',
    paid: 'Quitado',
    partial: 'Parcial',
    cancelled: 'Cancelado',
    posted: 'Efetivado',
    pending: 'Pendente',
    divergent: 'Divergente',
    matched: 'Conciliado',
    draft: 'Rascunho',
    active: 'Ativo',
    paused: 'Pausado',
    closed: 'Encerrado',
    approved: 'Aprovado',
    reserved: 'Reservado',
    review: 'Em revisão',
    published: 'Publicado',
    superseded: 'Versão anterior',
    reopened: 'Reaberto',
  };
  export const field = {
    name: 'operation-field',
    props: ['field', 'form', 'options', 'lookup'],
    render: PigeRenders.operationField,
    setup() {
      return { initial, fieldId: Vue.useId() };
    },
  };
  const pageSize = 30;
  const pager = {
    props: ['rows', 'title', 'remote', 'busy'],
    render: PigeRenders.operationPager,
    setup(props: any) {
      const local = Vue.reactive({ page: 1 });
      const last = Vue.computed(() => Math.max(1, Math.ceil(props.rows.length / pageSize)));
      const number = Vue.computed(() => props.remote?.page ?? Math.min(local.page, last.value));
      const offset = () => (number.value - 1) * pageSize;
      const visible = Vue.computed(() => props.remote ? props.rows : props.rows.slice(offset(), offset() + pageSize));
      const summary = Vue.computed(() => {
        if (props.remote?.more || number.value > 1 && props.remote)
          return 'Registros ' + (offset() + 1) + ' a ' + (offset() + props.rows.length);
        return props.rows.length + (props.rows.length === 1 ? ' registro' : ' registros');
      });
      Vue.watch(() => props.rows, () => { local.page = 1; });
      async function move(delta: number, event: Event) {
        const list = (event.currentTarget as HTMLElement).closest<HTMLElement>('.record-list');
        const next = number.value + delta;
        if (props.remote) await props.remote.load(next);
        else local.page = next;
        await Vue.nextTick();
        list?.focus({preventScroll: true});
        list?.scrollIntoView({block: 'start'});
      }
      return { visible, number, last, summary, move };
    },
  };

  // Os grupos organizam a apresentação. Os campos e o envio continuam definidos pelo formulário.
  type Group = [string, string[]];
  const billingGroups: Group[] = [
    ['Lançamento', ['side','name','person_id','student_id','due','competence','installments']],
    ['Itens e valores', ['items','discount','interest','title_ids']],
    ['Recorrência', ['interval','end','automatic','instrument','channel']],
    ['Pagamento', ['account_id','day','method','reason']],
    ['Classificação', ['unit_id','class_id','category','service','center','allocations']],
    ['Documentos', ['reference','file_id']],
  ];
  const formGroups: Record<string, Group[]> = {
    products: [
      ['Identificação', ['description','code','barcode','category','subcategory','brand','unit','active','stockable']],
      ['Preços e venda', ['for_sale','cost','price','unit_prices']],
      ['Fornecimento', ['manufacturer','reference','packages','suppliers']],
      ['Dados fiscais', ['ncm','cest','origin','taxable_gtin','taxable_unit','taxable_factor','fiscal_profile']],
      ['Ficha técnica', ['technical','notes','photo_id']],
    ],
    lists: [
      ['Público e período', ['name','year_id','audience','grade_id','class_id','student_id','period','previous_id']],
      ['Materiais', ['items']],
    ],
    deliveries: [
      ['Conferência', ['student_id','list_id','product_id','kind','quantity','day','reason','location_id']],
      ['Complementos', ['substitute_id','condition','file_id']],
    ],
    locations: [
      ['Local e acesso', ['name','unit_id','shelf','managers']],
      ['Limites de estoque', ['minimum','maximum']],
    ],
    'stock-movements': [
      ['Movimentação', ['kind','product_id','location_id','target_id','request_id','quantity','lot','reason']],
      ['Rastreabilidade', ['package','expires','serial','reference','file_id']],
      ['Destino', ['student_id','class_id','sector','receiver']],
    ],
    titles: billingGroups, invoices: billingGroups, recurrences: billingGroups, 'paid-expenses': billingGroups,
    'statements/preview': [
      ['Extrato', ['account_id','format','content','start','end']],
      ['Formato CSV', ['delimiter','decimal_separator','date_format','date_column','amount_column','memo_column','id_column']],
    ],
    accounts: [
      ['Dados da conta', ['name','kind','opening','cutoff','unit_id']],
      ['Acessos', ['users']],
    ],
    cash: [
      ['Movimento', ['kind','account_id','target_id','title_id','day','amount','reason','method']],
      ['Complementos', ['person_id','reference','file_id']],
    ],
  };
  // A captura só é iniciada por ação explícita do atendente. A imagem não sai do dispositivo.
  interface CodeReader {
    new(options: {formats: string[]}): {detect(video: HTMLVideoElement): Promise<{rawValue: string}[]>};
    getSupportedFormats(): Promise<string[]>;
  }
  const listCode = /^LM[A-Z2-7]{26}$/;
  type QrDecoder = (pixels: Uint8ClampedArray, width: number, height: number,
    options: {inversionAttempts: 'dontInvert'}) => {data: string}|null;
  async function localQrReader() {
    const host = window as Window & {PigeQR?: QrDecoder};
    if (!host.PigeQR) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/vendor/jsqr.js';
        script.onload = () => { script.remove(); resolve(); };
        script.onerror = () => { script.remove(); reject(new Error('Leitor indisponível.')); };
        document.head.appendChild(script);
      });
    }
    const decode = host.PigeQR;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!decode || !context) throw new Error('Leitor indisponível.');
    return {async detect(video: HTMLVideoElement) {
      const {videoWidth:w, videoHeight:h} = video;
      if (!w || !h) return [];
      const scale = Math.min(1, 960 / Math.max(w, h));
      const width = Math.round(w * scale), height = Math.round(h * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      const result = decode(context.getImageData(0, 0, width, height).data, width, height, {inversionAttempts:'dontInvert'});
      return result ? [{rawValue: result.data}] : [];
    }};
  }
  function useListCamera(found: (code: string) => void) {
    const videoId = Vue.useId() + '-list-video';
    const Reader = (window as Window & {BarcodeDetector?: CodeReader}).BarcodeDetector;
    const state = Vue.reactive({active: false, message: '', formats: [] as string[]});
    let generation = 0;
    let stream: MediaStream | undefined;
    let timer = 0;
    let nativeQr = false;
    async function checkFormats() {
      if (!navigator.mediaDevices?.getUserMedia || state.formats.length) return;
      let formats: string[] = [];
      try {
        if (Reader) formats = await Reader.getSupportedFormats();
      } catch { /* A câmera ainda pode usar o leitor local de QR. */ }
      nativeQr = formats.includes('qr_code');
      state.formats = nativeQr ? formats.filter(f => f === 'qr_code' || f === 'code_128') : ['qr_code'];
    }
    function stop() {
      ++generation;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      stream = undefined;
      state.active = false;
      state.message = '';
      document.removeEventListener('visibilitychange', stop);
      document.removeEventListener('pige-pause-form', stop);
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('hashchange', stop);
    }
    Vue.onBeforeUnmount(stop);
    async function start() {
      if (state.active || !state.formats.length) return;
      const session = ++generation;
      state.active = true;
      state.message = 'Aguardando acesso à câmera…';
      document.addEventListener('visibilitychange', stop);
      document.addEventListener('pige-pause-form', stop);
      window.addEventListener('pagehide', stop);
      window.addEventListener('hashchange', stop);
      const fail = () => {
        if (session !== generation) return;
        stop();
        state.message = 'Não foi possível ler pela câmera. Confira a permissão ou use o código impresso.';
      };
      try {
        await Vue.nextTick();
        const video = document.getElementById(videoId) as HTMLVideoElement | null;
        if (session !== generation) return;
        if (!video) return fail();
        const detector = nativeQr && Reader ? new Reader({formats: state.formats}) : await localQrReader();
        if (session !== generation) return;
        const media = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}}});
        if (generation !== session) { media.getTracks().forEach(track => track.stop()); return; }
        stream = media;
        media.getVideoTracks().forEach(track => track.addEventListener('ended', fail, {once: true}));
        video.srcObject = media;
        await video.play();
        if (generation !== session) return;
        state.message = 'Centralize ' + (state.formats.length === 2 ? 'um dos códigos' :
          state.formats.includes('qr_code') ? 'o QR Code' : 'o código de barras') + ' na câmera.';
        const read = async () => {
          if (generation !== session) return;
          if (!video.getClientRects().length || document.hidden) { stop(); return; }
          try {
            const result = (await detector.detect(video)).find(item => listCode.test(item.rawValue));
            if (generation !== session) return;
            if (result) { stop(); found(result.rawValue); return; }
            timer = window.setTimeout(read, 180);
          } catch { fail(); }
        };
        await read();
      } catch { fail(); }
    }
    return {state, videoId, checkFormats, start, stop};
  }
  export const component = {
    props: ['schoolId', 'page', 'permissions', 'request', 'download'],
    components: { 'operation-field': field, 'operation-pager': pager },
    render: PigeRenders.operations,
    setup(props: any) {
      const base = '/schools/' + props.schoolId + '/operations';
      const s = Vue.reactive({
        form: null as Form | null,
        values: {} as Row,
        options: {} as Record<string, Row[]>,
        data: {} as Row,
        stock: {} as Row,
        products: [] as Row[],
        lists: [] as Row[],
        checklists: [] as Row[],
        receptionLists: [] as Row[],
        student: '',
        account: '',
        lines: [] as Row[],
        report: { headers: [], rows: [] } as Row,
        kind: 'faturamento',
        start: '',
        end: '',
        category: '',
        filter: '',
        financeQuery: '',
        materialQuery: '',
        audienceFilter: '',
        studentQuery: '',
        reportView: 'saldos',
        appliedStockQuery: '',
        activeFilter: '',
        saleFilter: '',
        person: '',
        classId: '',
        unitId: '',
        service: '',
        status: '',
        product: '',
        place: '',
        movementKind: '',
        lot: '',
        quick: '',
        detail: null as Row | null,
        error: '',
        notice: '',
        busy: false,
        key: '',
        edit: '',
        section: 0,
        resumeWarning: false,
        filtersOpen: props.page === 'finMatch',
        productPage: 1,
        moreProducts: false,
        productQuery: '',
        financeFilter: '',
        financeFrom: '', financeUntil: '',
        appliedReportQuery: '',
        appliedReportKind: '',
        context: null as { field:string; row:Row } | null,
        preview: null as Row | null,
      });
      const can = (p: string) => props.permissions.includes(p);
      const call = (path: string, body?: Row, method = 'POST') =>
        props.request(base + path, body ? { method, body: JSON.stringify(body) } : {});
      const dialogTarget = Vue.inject<HTMLElement | string>('school-dialog-host', 'body') || 'body';
      const scanInput = Vue.useId() + '-list-code';
      const emptySheet = () => ({
        mode: '' as ''|'pick'|'issue'|'scan'|'check'|'issued'|'received',
        model: null as Row|null, list: null as Row|null, key: '', code: '',
        students: [] as Row[], total: 0, page: 1, query: '', search: '',
        guardian: '', name: '', day: '',
        quantities: {} as Record<string,number|string>,
      });
      const sheet = Vue.reactive(emptySheet());
      const camera = useListCamera(code => {
        if (sheet.mode !== 'scan' || s.busy) return;
        sheet.code = code;
        void guarded(scanList);
      });
      const sheetTitle = {
        '': '', pick: 'Escolher aluno', issue: 'Lista por aluno', issued: 'Lista individual',
        scan: 'Ler QR Code ou barras', check: 'Conferir materiais', received: 'Recebimento registrado',
      };
      const hasPending = (l: Row) => l.items.some((i: Row) => i.pending > 0 && !i.optional);
      const canMark = (l: Row) => l.items.some((i: Row) => i.pending > 0);
      const marked = Vue.computed(() => Object.keys(sheet.quantities));
      const sheetDirty = () => Boolean((sheet.mode === 'check' || sheet.mode === 'issue')
        && (marked.value.length || sheet.guardian || sheet.name));
      const personName = () => sheet.guardian === 'other' ? sheet.name.trim() :
        sheet.list?.guardians.find((g: Row) => g.id === sheet.guardian)?.name || '';
      function printList(l: Row, pending = false) {
        return download('/students/' + encodeURIComponent(l.student_id) + '/lists/' + encodeURIComponent(l.id)
          + '/print.pdf?pending=' + pending, pending ? 'conferencia-de-materiais.pdf' : 'lista-de-materiais.pdf');
      }
      function openScanner() {
        if (!can('materials.receive') || !clearDialog()) return;
        sheet.mode = 'scan';
        void camera.checkFormats();
        void Vue.nextTick(() => document.getElementById(scanInput)?.focus());
      }
      async function pickPage(page = 1) {
        const params = new URLSearchParams({q: sheet.search, page: String(page), size: '10'});
        const result = await call('/lists/' + encodeURIComponent(sheet.model!.id) + '/students?' + params);
        sheet.students = result.items;
        sheet.total = result.total;
        sheet.page = page;
      }
      async function chooseList(row: Row) {
        if (!can('materials.receive') || !clearDialog()) return;
        sheet.model = row;
        sheet.mode = 'pick';
        await pickPage();
      }
      async function anotherStudent() {
        const {model, search, query, page} = sheet;
        Object.assign(sheet, emptySheet(), {model, search, query, mode: 'pick'});
        await pickPage(page);
      }
      function beginIssue() {
        if (!can('materials.receive') || !sheet.list) return;
        s.error = '';
        Object.assign(sheet, {mode: 'issue', key: newKey(), guardian: '', name: ''});
      }
      async function issueFor(id: string, student: string, newRecipient = false) {
        if (!can('materials.receive') || (sheet.mode !== 'pick' && !clearDialog())) return;
        // Relê todos os itens, inclusive os que uma busca na tela de origem omitiu.
        const lists: Row[] = await call('/students/' + encodeURIComponent(student) + '/lists');
        const l = lists.find(item => item.id === id);
        if (!l) throw new Error('Esta lista não está mais disponível para o aluno. Atualize a consulta.');
        sheet.list = l;
        if (!newRecipient && l.recipient_name && l.code) sheet.mode = 'issued';
        else beginIssue();
      }
      function configureCheck(list: Row) {
        sheet.list = list;
        sheet.mode = 'check';
        sheet.day = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Bahia'}).format(new Date());
        sheet.key = newKey();
      }
      async function scanList() {
        camera.stop();
        const code = sheet.code.replace(/[\s-]/g, '').toUpperCase();
        if (!listCode.test(code)) throw new Error('Confira o código da lista. Ele começa com LM e tem 28 caracteres.');
        configureCheck(await call('/list-scan', {code}));
      }
      async function checkFor(l: Row) {
        if (!can('materials.receive') || !clearDialog()) return;
        configureCheck(await call('/list-scan', {code: l.code}));
      }
      function markItem(item: Row, checked: boolean) {
        if (checked) sheet.quantities[item.product_id] = item.pending / 1000;
        else delete sheet.quantities[item.product_id];
      }
      const outstanding = Vue.computed<Row[]>(() =>
        sheet.mode === 'check' ? sheet.list?.items.filter((item: Row) => item.pending > 0) ?? [] : []);
      function markAll() {
        // Respeita quantidades parciais já preenchidas e ignora itens quitados ou dispensados.
        for (const item of outstanding.value) {
          if (sheet.quantities[item.product_id] === undefined) markItem(item, true);
        }
      }
      function remaining(item: Row): number {
        const units = Number(sheet.quantities[item.product_id] || 0);
        return item.pending - Math.round(units * 1000);
      }
      async function submitSheet() {
        if (sheet.mode === 'scan') return scanList();
        if (sheet.mode === 'pick') { sheet.search = sheet.query.trim(); return pickPage(); }
        const l = sheet.list;
        if (!l || !can('materials.receive') || !['issue','check'].includes(sheet.mode)) return;
        if (!personName()) throw new Error('Selecione a pessoa responsável ou informe o nome.');
        const issuing = sheet.mode === 'issue';
        const who = sheet.guardian !== 'other' ? {guardian_id: sheet.guardian} :
          issuing ? {recipient_name: personName()} : {delivered_by: personName()};
        if (issuing) {
          const result = await call('/list-issues', {key: sheet.key, student_id: l.student_id, list_id: l.id, ...who});
          l.code = result.code;
          l.recipient_name = personName();
          sheet.mode = 'issued';
        } else {
          const items = marked.value.map(product_id => ({product_id, quantity: sheet.quantities[product_id]}));
          if (!items.length) throw new Error('Marque os materiais recebidos.');
          await call('/list-receipts', {key: sheet.key, code: l.code, revision: l.revision, day: sheet.day, items, ...who});
          l.delivered_by = personName();
          for (const item of l.items) item.pending = remaining(item);
          sheet.mode = 'received';
        }
        // Uma falha na atualização da consulta nunca deve repetir a gravação.
        if (props.page === 'supplyDesk') {
          if (s.student !== l.student_id) {
            s.studentQuery = '';
            s.student = l.student_id;
            if (!choices('alunos').some(a => a.id === s.student)) {
              set('alunos', [{id: s.student, name: l.student_name}, ...choices('alunos')]);
            }
          }
          try { await switchReceptionStudent(); }
          catch { s.error = 'Registro salvo. Use Atualizar para consultar o saldo mais recente.'; }
        }
      }
      let initialDialog = '';
      const dialogValues = () => JSON.stringify([s.values, s.quick], (_key, value) =>
        value instanceof File ? [value.name, value.size, value.lastModified] : value);
      const dialogDirty = () => sheetDirty() || Boolean(s.form && dialogValues() !== initialDialog);
      const dialogTitle = () => sheet.mode ? sheetTitle[sheet.mode] : s.form ? (s.edit ? 'Editar produto' : s.form.name) : props.page === 'supplyLists' ? 'Itens da lista' : 'Detalhe do lançamento';
      // Minimizar mantém a tela original montada. Somente o fechamento explícito
      // pode descartar o formulário e seus valores, inclusive quando está oculto.
      function clearDialog(closing = false) {
        const host = typeof dialogTarget === 'string' ? document.body : dialogTarget;
        if (!closing && (sheet.mode || s.form || (s.detail && host.querySelector('[data-task-paused] .operation-dialog')))) {
          s.resumeWarning = true;
          return false;
        }
        if (sheet.mode) { camera.stop(); Object.assign(sheet, emptySheet()); }
        s.resumeWarning = false;
        s.form = null;
        s.context = null;
        s.detail = null;
        s.preview = null;
        s.quick = '';
        s.error = '';
        return true;
      }
      function openDetail(row: Row) {
        if (!clearDialog()) return;
        s.detail = row;
      }
      async function closeDialog() {
        if (s.busy) return;
        if (dialogDirty() && !await PigeDialogs.confirmDiscard()) return;
        if (!s.busy) clearDialog(true);
      }
      function submitLabel() {
        const path = s.form?.path || '';
        if (path.endsWith('/preview')) return 'Ver prévia';
        if (path === 'products') return 'Salvar produto';
        if (path === 'finance-policy') return 'Salvar configurações';
        if (path === 'instruments') return 'Solicitar emissão';
        if (path === 'sale-eligibility') return 'Verificar seleção';
        if (path === 'product-import') return 'Importar produtos';
        if (path === 'titles') return 'Registrar título';
        return s.form?.name || 'Registrar';
      }
      const choices = (k: string): Row[] => s.options[k] || [];
      function set(k: string, rows: Row[]) {
        s.options[k] = rows.map((r) => ({
          id: r.id,
          name: k === 'entries' ? [r.reference || s.data.titles?.find((t:Row)=>t.id===r.title_id)?.label || r.kind, financeDay(r.day), financeAmount(r.amount)].filter(Boolean).join(' · ') : r.name || r.label || r.description || r.reference || r.memo || r.id,
        }));
      }
      const searchId = new Map<string, number>();
      async function lookup(k: string, q = '') {
        if (['pessoas', 'alunos', 'turmas', 'anos', 'séries', 'unidades', 'produtos', 'usuarios'].includes(k))
        {
          const id = (searchId.get(k) || 0) + 1;
          searchId.set(k, id);
          const year = s.form?.path === 'lists' && ['turmas', 'alunos'].includes(k) ? s.values.year_id : undefined;
          if (year === '') { set(k, []); return; }
          const rows = await call('/options/' + encodeURIComponent(k) + '?q=' + encodeURIComponent(q)
            + (year ? '&year_id=' + encodeURIComponent(year) : ''));
          if (id !== searchId.get(k) || year && (s.form?.path !== 'lists' || s.values.year_id !== year)) return;
          // Um filtro em outra linha não pode apagar produtos, pessoas ou unidades já selecionados.
          const selected = new Set<string>();
          function collect(fields: Field[], values: Row) {
            for (const field of fields) {
              const value = values[field.name];
              if (field.source === k && value) selected.add(value);
              if (field.children) for (const child of value || []) collect(field.children, child);
            }
          }
          if (s.form) collect(s.form.fields, s.values);
          const retained = choices(k).filter(v => selected.has(v.id) && !rows.some((row: Row) => row.id === v.id));
          const options = [...rows, ...retained];
          // O vínculo salvo pode estar fora dos primeiros resultados da busca.
          const missing = [...selected].filter(value => !options.some(item => item.id === value));
          for (let i = 0; i < missing.length; i += 100) {
            const params = new URLSearchParams({limit: '100'});
            if (year) params.set('year_id', year);
            const ids = missing.slice(i, i + 100);
            for (const value of ids) params.append('selected_id', value);
            try {
              const linked: Row[] = await call('/options/' + encodeURIComponent(k) + '?' + params);
              options.push(...linked.filter(item => ids.includes(item.id)));
            } catch {
              // A opção de vínculo atual mantém o valor mesmo se a consulta auxiliar falhar.
            }
            if (id !== searchId.get(k) || year && (s.form?.path !== 'lists' || s.values.year_id !== year)) return;
          }
          set(k, options);
        }
      }
      async function filterChoices(k: string, q: string) {
        try { await lookup(k, q); }
        catch (e) { s.error = e instanceof Error ? e.message : String(e); }
      }
      const formList = () => (actions[props.page] || []).filter((v) => can(v.permission));
      async function guarded(fn: () => Promise<unknown>) {
        if (s.busy) return;
        s.busy = true;
        s.error = '';
        try {
          await fn();
        } catch (e) {
          s.error = e instanceof Error ? e.message : String(e);
        } finally {
          s.busy = false;
        }
      }
      const titleReport = Vue.computed(() => ['receber','pagar','previsto'].includes(s.kind));
      const supportsAccount = Vue.computed(() => ['caixa','conciliação'].includes(s.kind));
      const supportsDetails = Vue.computed(() => !['auditoria','conciliação'].includes(s.kind));
      function switchReport() {
        if (!titleReport.value) s.status = '';
        if (!supportsAccount.value) s.account = '';
        if (!supportsDetails.value)
          Object.assign(s, {person:'', student:'', unitId:'', classId:'', service:'', category:''});
        return guarded(getReport);
      }
      // A última linha de totalização vem do servidor e é comum a todas as páginas.
      const reportTotal = Vue.computed(() => {
        const rows = s.report.rows;
        const last = rows[rows.length - 1];
        return s.appliedReportKind !== 'auditoria' && last?.[0] === 'TOTAL' ? last : null;
      });
      const reportRows = Vue.computed(() => reportTotal.value ? s.report.rows.slice(0,-1) : s.report.rows);
      const reportRecords = Vue.computed(() => {
        const source = [...(s.data.invoices || []), ...(s.data.titles || []), ...(s.data.entries || [])];
        return new Map<string, Row>(source.map((row: Row) => [row.id, row]));
      });
      const reportAmounts = new Set([
        'Bruto','Descontos','Juros','Cancelado','Líquido','Valor','Liquidado','Saldo','Movimento','Recebido',
        'Pago','Valor no extrato','Abertura no caixa','Fechamento no caixa','Conciliado','Pendente','Divergente',
      ]);
      function reportCell(index: number, value: string | number) {
        const column = s.report.headers[index];
        if (value === '' || value == null) return '';
        if (column === 'Situação') return states[value] || value;
        if (reportAmounts.has(column) && Number.isFinite(Number(value))) return money(Number(value)*100);
        if (['Competência','Data','Vencimento','Data de caixa'].includes(column)) return financeDay(String(value));
        return value;
      }
      const reportQuery = () =>
        new URLSearchParams(
          Object.fromEntries(
            Object.entries({
              start: s.start,
              end: s.end,
              category: s.category,
              account_id: s.account,
              person_id: s.person,
              student_id: s.student,
              class_id: s.classId,
              unit_id: s.unitId,
              service: s.service,
              status: s.status,
            }).filter(([, v]) => v),
          ),
        ).toString();
      const reportDirty = Vue.computed(() => s.appliedReportQuery !== reportQuery() || s.kind !== s.appliedReportKind);
      const stockQuery = () =>
        new URLSearchParams(
          Object.fromEntries(
            Object.entries({
              product_id: s.product,
              location_id: s.place,
              kind: s.movementKind,
              lot: s.lot,
              class_id: s.classId,
              student_id: s.student,
              sector: s.service,
            }).filter(([, v]) => v),
          ),
        ).toString();
      async function quickProduct() {
        const r = await call('/products', { description: s.quick });
        s.quick = '';
        await lookup('produtos', r.description);
        const empty = s.values.items.find((item: Row) => !item.product_id);
        if (empty) {
          empty.product_id = r.id;
          if (empty.quantity === '') empty.quantity = 1;
        } else s.values.items.push({ product_id: r.id, quantity: 1, unit: '', due: '', optional: false });
      }
      async function getReport() {
        if (s.start && s.end && s.start > s.end) throw Error('A data final deve ser igual ou posterior à inicial.');
        const kind = s.kind, query = reportQuery();
        s.report = await call('/report/' + encodeURIComponent(kind) + '?' + query);
        s.appliedReportQuery = query;
        s.appliedReportKind = kind;
      }
      function resetReport() {
        Object.assign(s, {start:'', end:'', category:'', account:'', person:'', student:'', classId:'', unitId:'', service:'', status:''});
        return guarded(getReport);
      }
      // A API do catálogo aceita offset sem total. O registro adicional indica a próxima página.
      async function loadProducts(page: number, query = s.productQuery): Promise<void> {
        const offset = (page - 1) * pageSize;
        const rows: Row[] = await call('/products?offset=' + offset + '&limit=' + (pageSize + 1) + '&' + query);
        if (!rows.length && page > 1) return loadProducts(1, query);
        s.productQuery = query;
        s.productPage = page;
        s.moreProducts = rows.length > pageSize;
        s.products = rows.slice(0, pageSize);
      }
      const catalogPager = Vue.computed(() => ({
        page: s.productPage, more: s.moreProducts, load: (page: number) => guarded(() => loadProducts(page)),
      }));
      async function searchProducts() {
        const query = new URLSearchParams({ q: s.filter, category: s.category });
        if (s.activeFilter) query.set('active', s.activeFilter);
        if (s.saleFilter) query.set('for_sale', s.saleFilter);
        await loadProducts(1, query.toString());
      }
      function clearStatementLines() {
        s.lines = [];
        set('statementLines', []);
      }
      function selectStatementAccount(event: Event) {
        const select = event.target as HTMLSelectElement;
        if (s.busy) {
          select.value = s.account;
          return;
        }
        void guarded(async () => {
          s.account = select.value;
          clearFinanceSearch();
          await reload();
        });
      }
      async function reload() {
        const statementAccount = props.page === 'finMatch' ? s.account : '';
        if (props.page === 'finMatch') clearStatementLines();
        if (props.page.startsWith('fin')) {
          s.data = await call('/finance');
          for (const k of ['accounts', 'titles', 'invoices', 'recurrences', 'entries', 'closings'])
            set(k, s.data[k]);
          set(
            'draftInvoices',
            s.data.invoices.filter((v: Row) => v.kind === 'invoice' && v.state === 'draft'),
          );
          set(
            'expenses',
            s.data.invoices.filter((v: Row) => v.kind === 'expense'),
          );
          if (statementAccount && can('finance.reconcile')) {
            const lines: Row[] = await call('/statement-lines/' + statementAccount);
            if (s.account === statementAccount) {
              s.lines = lines;
              set('statementLines', lines.filter(x => x.state !== 'matched'));
            }
          }
          if (props.page === 'finReports') await getReport();
        } else {
          if (props.page === 'products') await searchProducts();
          if (props.page.startsWith('supply')) {
            s.lists = await call('/lists');
            set('lists', s.lists);
            if (!s.student) { s.checklists = []; set('deliveries', []); }
            if (s.student) {
              s.checklists = await call('/students/' + s.student + '/lists');
              set(
                'deliveries',
                s.checklists.flatMap((l) =>
                  l.items.flatMap((i: Row) =>
                    i.history.map((e: Row) => ({
                      id: e.id,
                      name: i.description + ' · ' + e.day + ' · ' + e.kind + ' · ' + e.id,
                    })),
                  ),
                ),
              );
            }
          }
          if (can('stock.read') && (props.page.startsWith('stock') || props.page === 'supplyDesk')) {
            const query = stockQuery();
            s.stock = await call('/stock?' + query);
            s.appliedStockQuery = query;
            for (const k of ['locations', 'movements', 'requests', 'inventories']) set(k, s.stock[k]);
          }
        }
      }
      function fieldsFlat(fs: Field[]): Field[] {
        return fs.flatMap((v) => [v, ...fieldsFlat(v.children || [])]);
      }
      async function startForm(form: Form, row?: Row, context?: {field:string; row:Row; preset:Row}) {
        if (!clearDialog()) return false;
        s.form = form;
        s.edit = row?.id || '';
        s.section = 0;
        s.key = newKey();
        s.notice = '';
        s.error = '';
        s.values = { ...initial(form.fields), ...form.preset };
        if (row && props.page === 'products') {
          Object.assign(s.values, structuredClone(Vue.toRaw(row.specs)), row);
          s.values.unit_prices = Object.entries(row.specs.unit_prices || {}).map(([id, v]) => ({
            id,
            price: Number(v) / 100,
          }));
          for (const k of ['price', 'cost']) s.values[k] = row.specs[k] == null ? '' : row.specs[k] / 100;
        }
        if (form.path === 'sale-eligibility') {
          const catalog: Row[] = await call('/products?limit=500&' + s.productQuery);
          set('sale', catalog.filter((p) => p.active && p.for_sale));
        }
        if (form.path === 'stock-valuation') s.values.method = s.stock.valuation;
        if (form.path === 'finance-policy') Object.assign(s.values, s.data.policy);
        if (s.student && 'student_id' in s.values && form.path !== 'lists') s.values.student_id = s.student;
        if (s.account && 'account_id' in s.values) s.values.account_id = s.account;
        if(context){
          s.context = {field:context.field,row:context.row};
          Object.assign(s.values,context.preset,{[context.field]:context.row.id});
        }
        initialDialog = dialogValues();
        await Promise.all(
          [
            ...new Set(
              fieldsFlat(form.fields)
                .map((v) => v.source)
                .filter(Boolean),
            ),
          ].map((v) => lookup(v!)),
        );
        return true;
      }
      function financeAction(path:string,row:Row,suggestion?:Row) {
        const form=actions[props.page]?.find(f=>f.path===path);
        if(!form || !can(form.permission))return;
        let field='id', preset:Row={};
        if(path==='cash'){
          if(!['finReceive','finPay'].includes(props.page) || row.balance<=0)return;
          field='title_id'; preset={amount:row.balance/100};
        } else if (path.startsWith('recurrence-actions/')) {
          preset = { due: row.data.next };
        } else if(path.startsWith('statement-')){
          if(row.state==='matched' || !s.account || row.account_id!==s.account)return;
          field='line_id';
          if(suggestion){
            const item=row.suggestions?.find((x:Row)=>x.id===suggestion.id && x.type===suggestion.type);
            if(!item)return;
            preset={kind:'títulos',allocations:[{[item.type==='cash'?'entry_id':'title_id']:item.id,amount:Math.abs(item.amount)/100}]};
          }
        }
        return guarded(()=>startForm(form,undefined,{field,row,preset}));
      }
      const expensesForReview = Vue.computed(() =>
        (s.data.invoices || []).filter((d: Row) => d.kind === 'expense' && ['draft','approved'].includes(d.state)));
      const targets: Record<string, string> = { Turma: 'class_id', Série: 'grade_id', Aluno: 'student_id' };
      function visibleFields() {
        const form = s.form;
        if (!form) return [];
        if (s.context) {
          // Pausar e retomar têm efeito imediato. A API ainda recebe a data do próximo ciclo.
          const immediate = ['recurrence-actions/pausar','recurrence-actions/retomar'].includes(form.path);
          return form.fields.filter(f=>f.name!==s.context!.field && !(immediate && f.name==='due'));
        }
        if (form.path !== 'lists') return form.fields;
        return form.fields.filter(f => !Object.values(targets).includes(f.name) || targets[s.values.audience] === f.name);
      }
      const sections = Vue.computed(() => {
        if (!s.form) return [];
        const remaining = new Map(visibleFields().map(f => [f.name, f]));
        const groups: { title: string; fields: Field[] }[] = [];
        for (const [title, names] of formGroups[s.form.path] || []) {
          const fields = names.filter(name => remaining.has(name)).map(name => remaining.get(name)!);
          if (!fields.length) continue;
          for (const field of fields) remaining.delete(field.name);
          groups.push({title, fields});
        }
        if (remaining.size) groups.push({title: groups.length ? 'Outros dados' : dialogTitle(), fields: [...remaining.values()]});
        return groups;
      });
      function showSection(index: number, event: Event) {
        s.section = index;
        const button = event.currentTarget as HTMLElement;
        button.scrollIntoView({block:'nearest', inline:'nearest'});
        button.closest('.modal-workspace')?.querySelector('.modal-body')?.scrollTo(0, 0);
      }
      async function submitForm(event: Event) {
        const form = event.currentTarget as HTMLFormElement;
        const invalid = form.querySelector<HTMLInputElement>('input:invalid,select:invalid,textarea:invalid');
        if (invalid) {
          s.section = Number(invalid.closest<HTMLElement>('[data-operation-section]')?.dataset.operationSection || 0);
          await Vue.nextTick();
          form.querySelector('[aria-current="step"]')?.scrollIntoView({block:'nearest', inline:'nearest'});
          invalid.reportValidity();
          return;
        }
        if (!s.preview) await submit();
      }
      Vue.watch(() => [s.form?.path, s.values.year_id, s.values.audience], () => {
        if (s.form?.path !== 'lists') return;
        for (const k of Object.values(targets)) s.values[k] = '';
        const source = {Turma:'turmas', Série:'séries', Aluno:'alunos'}[s.values.audience as 'Turma'|'Série'|'Aluno'];
        if (source) lookup(source).catch((e: Error) => {s.error=e.message;});
      });
      Vue.watch(() => [s.form?.path, s.values.student_id], async () => {
        if (s.form?.path !== 'deliveries') return;
        const id = s.values.student_id;
        s.values.list_id = ''; s.values.product_id = ''; s.receptionLists = [];
        set('applicableLists', []); set('listProducts', []);
        if (!id) return;
        try {
          const rows: Row[] = await call('/students/' + encodeURIComponent(id) + '/lists');
          if (s.form?.path !== 'deliveries' || s.values.student_id !== id) return;
          s.receptionLists = rows;
          set('applicableLists', rows.map(l => ({id:l.id, name:l.name+' · '+l.audience.kind+': '+l.audience.name+' · '+l.audience.year+' · '+l.period})));
        } catch (e) { if (s.values.student_id === id) s.error = String(e); }
      });
      Vue.watch(() => s.values.list_id, () => {
        if (s.form?.path !== 'deliveries') return;
        s.values.product_id = '';
        const row = s.receptionLists.find(l => l.id === s.values.list_id);
        set('listProducts', (row?.items || []).map((i: Row) => ({id:i.product_id, name:i.description})));
      });
      async function publishList(row: Row) {
        if (!await startForm(actions.supplyLists[1])) return;
        s.values.list_id = row.id;
        initialDialog = dialogValues();
      }
      function serialize(fields: Field[], values: Row): Row {
        const out: Row = {};
        for (const field of fields) {
          const v = values[field.name];
          if (field.type === 'rows') {
            out[field.name] = (v || []).map((row: Row) => serialize(field.children!, row));
            continue;
          }
          if (v === '' || v == null) continue;
          out[field.name] =
            field.type === 'money' ? Math.round(Number(v) * 100) : field.type === 'integer' ? Number(v) : v;
        }
        return out;
      }
      async function payload(): Promise<Row> {
        const form = s.form!,
          v = Object.assign({}, form.preset, serialize(form.path === 'lists' ? visibleFields() : form.fields, s.values));
        delete v.audience;
        if (form.path !== 'products' && form.path !== 'sale-eligibility' && form.path !== 'instruments')
          v.key = s.key;
        for (const k of ['file_id', 'photo_id'])
          if (v[k] instanceof File) {
            const file = new FormData();
            file.append('file', v[k]);
            const purpose =
              props.page === 'products'
                ? 'product'
                : props.page === 'supplyDesk'
                  ? 'delivery'
                  : props.page.startsWith('stock')
                    ? 'stock'
                    : 'finance';
            v[k] = (await props.request(base + '/uploads/' + purpose, { method: 'POST', body: file })).id;
          }
        if (form.path === 'paid-expenses') {
          const { account_id, day, method, reason, key, ...expense } = v;
          const allocations = Object.fromEntries(
            (expense.allocations || []).map((r: Row) => [r.label, r.amount]),
          );
          return {
            account_id,
            day,
            method,
            reason,
            key,
            expense: { ...expense, key, side: 'pagar', allocations },
          };
        }
        if (v.file_id === '') delete v.file_id;
        if (form.path === 'products' && s.edit) v.version = s.values.version;
        if (v.ids) v.ids = v.ids.map((r: Row) => r.id);
        if (v.title_ids) v.title_ids = v.title_ids.map((r: Row) => r.title_id);
        if (v.teachers) v.teachers = v.teachers.map((r: Row) => r.id);
        if (v.managers) v.managers = v.managers.map((r: Row) => r.id);
        if (v.unit_prices) v.unit_prices = Object.fromEntries(v.unit_prices.map((r: Row) => [r.id, r.price]));
        if (v.users) v.users = v.users.map((r: Row) => r.id);
        for (const k of ['minimum', 'maximum'])
          if (v[k]) v[k] = Object.fromEntries(v[k].map((r: Row) => [r.product_id, r.quantity]));
        if (v.allocations && form.path !== 'statement-matches')
          v.allocations = Object.fromEntries(v.allocations.map((r: Row) => [r.label, r.amount]));
        if (form.path === 'lists')
          v.items = v.items.map(({ substitute, ...r }: Row) => ({
            ...r,
            substitutes: substitute ? [substitute] : [],
          }));

        if (form.path === 'statements/preview') {
          const file = v.content as File;
          v.filename = file.name;
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (bytes.length > 4000000) throw Error('O extrato excede 4 MB.');
          let raw = '';
          for (let i = 0; i < bytes.length; i += 8192)
            raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
          v.file_base64 = btoa(raw);
          delete v.content;
        }
        if (form.path === 'product-import') {
          const file = v.productCSV as File;
          if (!file) throw Error('Selecione um arquivo CSV.');
          v.content = await file.text();
          delete v.productCSV;
        }
        return v;
      }
      // A remoção e a inclusão de linhas não emitem um evento input.
      Vue.watch(() => s.form?.path === 'draft-batches/preview' ? JSON.stringify(s.values.ids) : '',
        () => { s.preview = null; });
      async function submit(confirm = false) {
        if (confirm && !s.preview) return;
        await guarded(async () => {
          const form = s.form!;
          const body = await payload();
          const path =
            form.path === 'product-import'
              ? 'product-csv'
              : form.path.endsWith('/preview') && confirm
                ? form.path.replace('/preview', '/confirm')
                : form.path;
          const res = await call('/' + path + (s.edit ? '/' + s.edit : ''), body, s.edit ? 'PUT' : 'POST');
          if (form.path.endsWith('/preview') && !confirm) {
            s.preview = res;
            return;
          }
          s.notice =
            res.stage === 'aguardando_fatura'
              ? 'Fatura enviada à ponte. Após a confirmação do CRM, use o mesmo título para emitir.'
              : res.eligible
                ? 'Seleção disponível para venda.'
                : form.path === 'finance-policy' ? 'Configurações financeiras salvas.'
                : form.path === 'products' ? 'Produto salvo.'
                : form.path === 'lists' ? 'Lista salva.'
                : form.path === 'deliveries' ? 'Conferência registrada.'
                : 'Operação registrada.';
          if (form.path === 'deliveries') s.student = body.student_id;
          s.form = null;
          s.preview = null;
          await reload();
        });
      }
      async function reserveDemand(row: Row) {
        if (!await startForm(actions.stockRequests[0])) return;
        Object.assign(s.values, row.data, { kind: 'requisição', request_id: row.id });
        set('requests', [...s.stock.requests, row]);
        initialDialog = dialogValues();
      }
      function records(): Row[] {
        let rows: Row[] = [];
        switch (props.page) {
          case 'products':
            return s.products;
          case 'supplyLists':
            return s.lists;
          case 'finInvoices':
            return (s.data.invoices || []).filter((v: Row) => v.kind === 'invoice');
          case 'finPay':
          case 'finReceive':
            return (s.data.titles || []).filter(
              (v: Row) => v.side === (props.page === 'finPay' ? 'pagar' : 'receber'),
            );
          case 'finCash':
            return s.data.entries || [];
          case 'finMatch':
            return s.lines;
          case 'finRules':
            return s.data.recurrences || [];
          case 'stockPlaces':
            return s.stock.locations || [];
          case 'stockCount':
            return s.stock.inventories || [];
          case 'stockRequests':
            return s.stock.requests || [];
          case 'stockLedger':
            return s.stock.movements || [];
          default:
            return rows;
        }
      }
      const readable = (r: Row) =>
        r.name || r.label || r.description || r.memo || r.data?.description || r.reference || r.kind;
      const resultLabel = (r: Row) => states[r.status || r.state] || r.status || r.state || '';
      const financeColumns: Record<string,string[]> = {
        finReceive:['Lançamento','Vencimento','Valor','Saldo a receber','Situação'],
        finPay:['Lançamento','Vencimento','Valor','Saldo a pagar','Situação'],
        finInvoices:['Fatura','Competência','Valor total','Parcelas','Situação'],
        finRules:['Recorrência','Próximo ciclo','Intervalo','Situação'],
        finCash:['Movimento','Data','Conta','Valor'],
        finMatch:['Histórico','Data','Valor','Sugestões','Situação'],
      };
      const financeDay = (value?: string) => value?.match(/^\d{4}-\d{2}-\d{2}/) ? value.slice(0,10).split('-').reverse().join('/') : value || '—';
      const financeAmount = (value: number | null | undefined) => value == null ? '—' : money(value);
      const accountName = (id: string) => (s.data.accounts || []).find((a: Row) => a.id===id)?.name || '—';
      function financeDate(r: Row): string {
        switch (props.page) {
          case 'finReceive': case 'finPay': return r.due || '';
          case 'finInvoices': return r.data?.competence || '';
          case 'finRules': return r.data?.next || '';
          default: return r.day || '';
        }
      }
      function financeCells(r: Row): string[] {
        const label = readable(r) || '—', date = financeDay(financeDate(r));
        switch (props.page) {
          case 'finReceive': case 'finPay': return [label,date,financeAmount(r.amount),financeAmount(r.balance),resultLabel(r)||'—'];
          case 'finInvoices': return [label,date,financeAmount(r.data?.total),String(r.data?.installments ?? '—'),resultLabel(r)||'—'];
          case 'finRules': return [label,date,r.data?.interval ? r.data.interval+(r.data.interval===1?' mês':' meses') : '—',resultLabel(r)||'—'];
          case 'finCash': return [label,date,accountName(r.account_id),financeAmount(r.amount)];
          case 'finMatch': return [label,date,financeAmount(r.amount),(r.suggestions || []).map((v: Row)=>v.ref+' '+money(v.amount)).join(' · ') || '—',resultLabel(r)||'—'];
          default: return [];
        }
      }
      const listSearch = (value:string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
      // Same list vocabulary and controls as Cadastro Único, without changing the ledger or its scopes.
      const materialPages:Record<string,string> = {
        products:'Descrição, código ou código de barras', supplyLists:'Nome da lista, público ou período',
        supplyDesk:'Material ou lista do aluno', stockPlaces:'Nome do local, prateleira, produto ou lote',
        stockRequests:'Material, local, lote, situação ou setor', stockLedger:'Material, operação, local, lote ou motivo',
        stockCount:'Material, local, lote ou situação', stockReports:'Material, local ou lote',
      };
      const available = Vue.computed(() => {
        const forms = formList();
        if (props.page==='stockPlaces') return [...forms.filter(v=>v.path==='locations'), ...forms.filter(v=>v.path!=='locations')];
        return forms;
      });
      const columns:Record<string,string[]> = {
        products:['Material','Código','Código de barras','Categoria','Situação','Uso'],
        supplyLists:['Lista','Público','Ano letivo','Período','Situação'],
        stockPlaces:['Local','Prateleira','Responsáveis'],
        balances:['Material','Local','Lote','Físico','Reservado','Disponível'],
        stockRequests:['Material','Local','Lote','Quantidade solicitada','Setor','Situação'],
        demands:['Solicitação docente','Local','Quantidade','Motivo'],
        stockLedger:['Material','Data','Operação','Local','Lote','Variação física','Saldo anterior','Saldo final','Motivo'],
        stockCount:['Material','Local','Lote','Saldo na contagem','Contado','Diferença','Situação'],
      };
      const formatQty=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
      const quantity=(n:number|null|undefined)=> n==null?'—':formatQty.format(n/1000);
      const nameMaps=Vue.computed(()=>{
        const locations=new Map<string,string>((s.stock.locations||[]).map((r:Row)=>[r.id,r.name]));
        const products=new Map<string,string>(choices('produtos').map((r:Row)=>[r.id,r.name]));
        for(const r of s.stock.movements||[])if(r.data?.description)products.set(r.product_id,r.data.description);
        return {locations,products};
      });
      function materialCells(key:string,r:Row) {
        const d=r.data||{}, a=r.audience||{}, place=nameMaps.value.locations.get(r.location_id||d.location_id)||'—';
        const name=r.name||d.description||r.description||'—', lot=r.lot||d.lot||'—', status=resultLabel(r)||'—';
        switch(key){
          case 'products': return [name,r.code||'—',r.specs?.barcode||'—',r.specs?.category||'—',r.active?'Ativo':'Inativo',r.for_sale?'Disponível para venda':'Uso interno'];
          case 'supplyLists': return [name,[a.kind,a.name].filter(Boolean).join(': ')||'—',a.year||'—',d.period||'—',status];
          case 'stockPlaces': return [name,d.shelf||'—',d.managers?.length ? d.managers.length+' vinculado(s)' : 'Sem restrição por responsável'];
          case 'balances': return [nameMaps.value.products.get(r.product_id)||'Produto '+r.product_id,place,lot,quantity(r.physical),quantity(r.reserved),quantity(r.available)];
          case 'demands': return [name,place,d.quantity??'—',d.reason||'—'];
          case 'stockRequests': return [name,place,lot,quantity(d.requested),d.sector||'—',status];
          case 'stockCount': return [name,place,lot,quantity(d.before),quantity(d.counted),quantity(d.counted-d.before),status];
          case 'stockLedger': return [name,financeDay(r.created_at),r.kind,place,lot,quantity(r.delta),quantity(r.before),quantity(r.after),d.reason||'—'];
          default:return [];
        }
      }
      const materialGroups=Vue.computed(()=>{
        const key=props.page, query=listSearch(s.materialQuery);
        function group(section:string,title:string,rows:Row[]){
          const entries=rows.map(row=>({row,cells:materialCells(section,row)}))
            .filter(({row,cells})=>(section!=='supplyLists'||!s.audienceFilter||row.audience?.kind===s.audienceFilter)
            && (!query||listSearch(cells.join(' ')).includes(query)));
          return {section,title,entries,headers:columns[section],total:rows.length};
        }
        if(!materialPages[key]||key==='supplyDesk')return [];
        const balance=()=>group('balances','Saldos por material e local',s.stock.balances||[]);
        if(key==='stockReports')return [s.reportView==='kardex'?group('stockLedger','Histórico do Kardex',s.stock.movements||[]):balance()];
        const main=group(key,pages[key],records());
        if(key==='stockPlaces')return [main,balance()];
        if(key==='stockRequests')return [main,group('demands','Solicitações docentes pendentes',s.stock.demands||[])];
        return [main];
      });
      const materialTotal=()=>materialGroups.value.reduce((n:number,g:any)=>n+g.entries.length,0);
      const checklistResults=Vue.computed(()=>{
        const q=listSearch(s.materialQuery);
        return s.checklists.map(l=>({
          ...l,
          pendingRequired: hasPending(l),
          openItems: canMark(l),
          hasHistory: l.items.some((i:Row)=>i.history.length),
          items: (l.items||[]).filter((i:Row)=>!q||listSearch(l.name+' '+i.description).includes(q)),
        })).filter(l=>l.items.length);
      });
      function materialForm(path:string,row:Row,kind?:string){
        const form=actions[props.page]?.find(f=>f.path===path);
        if(!form||!can(form.permission))return;
        return guarded(async()=>{
          if (!await startForm(form)) return;
          if(path==='stock-movements')Object.assign(s.values,{kind,request_id:row.id,product_id:row.data.product_id,location_id:row.data.location_id,lot:row.data.lot});
          else s.values.id=row.id;
          initialDialog=dialogValues();
        });
      }
      async function searchReceptionStudent(){
        s.student=''; s.checklists=[]; s.materialQuery=''; set('deliveries',[]);
        await lookup('alunos',s.studentQuery);
      }
      async function switchReceptionStudent(){
        s.checklists=[]; set('deliveries',[]); s.materialQuery='';
        await reload();
      }
      function resetMaterialFilters(){
        s.materialQuery=''; s.audienceFilter='';
        if(props.page==='products'){s.filter='';s.category='';s.activeFilter='';s.saleFilter='';return guarded(reload);}
        if(props.page==='stockReports'){s.product='';s.place='';s.movementKind='';s.lot='';s.classId='';s.student='';s.service='';return guarded(reload);}
      }
      const financeList = Vue.computed(() => records());
      const financeFilterId = Vue.useId() + '-finance-filters';
      const financeOptions = Vue.computed(() => {
        const statuses = new Set(financeList.value.map(resultLabel).filter(Boolean));
        // Depois de uma ação, o último registro da situação selecionada pode ter saído da lista.
        if (s.financeFilter) statuses.add(s.financeFilter);
        return Array.from(statuses).sort();
      });
      const financeFilterCount = Vue.computed(() => [s.financeFilter, s.financeFrom, s.financeUntil].filter(Boolean).length);
      const financeSearch: Record<string, string> = {
        finReceive: 'Buscar recebível, vencimento ou valor',
        finPay: 'Buscar título, vencimento ou valor',
        finInvoices: 'Buscar fatura, competência ou valor',
        finRules: 'Buscar recorrência ou próximo ciclo',
        finCash: 'Buscar movimento, conta ou valor',
        finMatch: 'Buscar histórico, data ou valor',
      };
      const financePeriod = Vue.computed(() => financeColumns[props.page]?.[1]);
      function clearFinanceSearch() {
        s.financeQuery = s.financeFilter = s.financeFrom = s.financeUntil = '';
      }
      const financeRows = Vue.computed(() => {
        const query = listSearch(s.financeQuery);
        return financeList.value.filter(r => {
          const date = financeDate(r).slice(0, 10);
          return (!s.financeFilter || (props.page === 'finCash' ? r.account_id : resultLabel(r)) === s.financeFilter) &&
            (!s.financeFrom || date >= s.financeFrom) && (!s.financeUntil || (date && date <= s.financeUntil)) &&
            (!query || listSearch(financeCells(r).join(' ')).includes(query));
        });
      });
      function policyStatus(name: string) {
        const value = s.data.policy[name];
        if (name === 'window') return value === 0 ? 'Mesmo dia' : value + (value === 1 ? ' dia' : ' dias');
        if (name === 'approval') return value ? 'Obrigatória' : 'Opcional';
        return value ? 'Ativado' : 'Desativado';
      }
      Vue.watch(() => [s.filter, s.financeQuery, s.financeFilter, s.financeFrom, s.financeUntil, s.category, s.saleFilter, s.activeFilter,
        s.materialQuery, s.audienceFilter, s.studentQuery], () => { s.notice = ''; });
      const dashboardTotals = () => {
        const titles = (s.data.titles || []) as Row[];
        const total = (test:(r:Row)=>boolean) => titles.filter(test).reduce((n,r)=>n+(r.balance??0),0);
        const today = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia'}).format(new Date());
        return [
          {label:'Saldo a receber',value:total(r=>r.side==='receber'),icon:'billing'},
          {label:'Saldo a pagar',value:total(r=>r.side==='pagar'),icon:'records'},
          {label:'Recebíveis pendentes com vencimento passado',value:total(r=>r.side==='receber' && (r.status==='overdue'||r.status==='partial' && r.due < today)),icon:'clock'},
          {label:'Saldo das contas acessíveis',value:(s.data.accounts || []).reduce((n:number,r:Row)=>n+(r.balance??0),0),icon:'bank'},
        ];
      };
      async function download(path: string, filename: string) {
        await guarded(() => props.download(base + path, filename));
      }
      Vue.onMounted(() =>
        guarded(async () => {
          await reload();
          if (props.page === 'supplyDesk') await lookup('alunos');
          if (['finReports', 'stockReports'].includes(props.page))
            await Promise.all(['pessoas', 'alunos', 'unidades', 'turmas', 'produtos'].map((k) => lookup(k)));
        }),
      );
      return {
        s,
        pages,
        reserveDemand,
        formList,
        can,
        reload, selectStatementAccount,
        guarded,
        startForm, financeAction, expensesForReview,
        submit,
        choices,
        sections, showSection, submitForm, catalogPager, financeOptions, resetReport,
        publishList,
        sheet, camera, scanInput, personName, canMark, hasPending, markItem, markAll, outstanding, remaining, openScanner,
        submitSheet, pickPage, chooseList, issueFor, beginIssue, checkFor, printList, anotherStudent, marked,
        lookup: filterChoices,
        materialPages, available, materialCells, materialGroups, materialTotal, checklistResults, quantity, materialForm, resetMaterialFilters, searchReceptionStudent, switchReceptionStudent,
        reportDirty, financeList, financeSearch, financeFilterId, financeFilterCount, financePeriod, clearFinanceSearch,
        policyFields: actions.finSettings[0].fields, policyStatus,
        records, financeColumns, financeCells, financeRows, financeDay, financeAmount, accountName, dashboardTotals,
        readable,
        resultLabel,
        money,
        getReport, switchReport, titleReport, supportsAccount, supportsDetails, reportRows, reportTotal, reportRecords, reportCell,
        reportQuery,
        stockQuery,
        quickProduct,
        dialogTarget,
        dialogDirty,
        dialogTitle,
        closeDialog,
        openDetail,
        submitLabel,
        download,
        editProduct: actions.products[0],
      };
    },
  };
}
