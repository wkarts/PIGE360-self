# Financeiro escolar, materiais e almoxarifado

## Atualização e conferência inicial

Em homologação, restaure uma cópia fictícia com cobrança, matrícula, responsável e diário. Anote os identificadores e saldos, aplique a atualização normal do PIGE360 e compare os registros. A revisão Alembic `0078_finance_materials` sucede `0077_workshops` e cria dez tabelas sem carga inicial. O primeiro acesso às consultas não importa dados para elas. Cobranças existentes aparecem em Contas a receber com seu identificador original. Um vínculo ou uma baixa explícita pode acrescentar metadados ao mesmo identificador.

Os lançamentos pertencem à entidade ativa. Unidades escolares compartilham seu catálogo. Os perfis personalizados permitem separar lançamento, aprovação, baixa, estorno, conciliação, fechamento, reabertura e exportação. A entidade consegue restringir o acesso por usuário a cada conta e local. Os perfis do portal continuam dependentes dos vínculos da escola. Faça backup antes da atualização. A reversão da migração recusa apagar tabelas com dados operacionais.

## Homologar o financeiro

1. Abra **Financeiro → Caixa e contas bancárias**. Cadastre um caixa de teste em reais, com saldo inicial, responsáveis e data de corte. Em **Configurações financeiras**, defina a aprovação de despesas, a conciliação automática por referência inequívoca e sua janela de datas. A emissão bancária exige habilitação separada.
2. Em **Contas a receber**, lance R$ 120,00 para uma pessoa fictícia do Cadastro Único. Selecione o aluno quando o recebível fizer parte do acompanhamento da família. Confira o saldo e a ausência de instrumento bancário. Para documentar esse mesmo recebível em uma fatura, selecione o título ao criar a fatura do mesmo pagador e valor, depois efetive.
3. Em **Faturas**, crie outro rascunho de R$ 90,00 com três parcelas e efetive. Repita a efetivação e confira três títulos de R$ 30,00. Registre uma baixa de R$ 10,00 na primeira parcela. O faturamento deste documento é R$ 90,00, o caixa recebeu R$ 10,00 e o saldo a receber é R$ 80,00. Compare a tela com PDF e planilha usando o mesmo período.
4. Em **Recorrências**, informe periodicidade, início e condições. Gere duas competências distintas. Repita a segunda e pause a regra. Verifique a permanência das duas ocorrências e a interrupção das posteriores. O processamento agendado depende de habilitação na regra e das permissões atuais de quem o autorizou.
5. Em **Contas a pagar e despesas**, lance uma despesa parcelada para fornecedor existente. Com aprovação exigida, aprove antes da efetivação. Pague parte de uma parcela, confira o comprovante, estorne com motivo e confira novamente o caixa e o saldo. Uma transferência entre contas deve ter duas pontas de mesmo valor e sinal oposto.
6. Em **Conciliação**, escolha a conta, importe OFX ou mapeie colunas, datas e separador decimal do CSV. Revise o período e as linhas antes da confirmação. Use a identificação original do banco quando disponível. Reimporte o arquivo e confira duplicadas e hash no histórico. Em um crédito líquido de R$ 97,00 com tarifa de R$ 3,00, vincule a baixa bruta de R$ 100,00 e informe a tarifa. Se já houver baixa, selecione o lançamento existente. Confira saldos e pendências antes de fechar o período. Uma correção posterior exige lançamento compensatório ou reabertura autorizada.
7. No **Portal do Aluno/Responsável**, entre como pagador autorizado e consulte o saldo e o comprovante do aluno. Tente o mesmo acesso com responsável sem vínculo e com conta docente. Para validar perfis e restrição por entidade, repita com uma segunda escola fictícia.

### Compatibilidade bancária

A emissão nova pelo ARGWS-CRM-Finance depende de um contrato que suporte a operação bancária. Na revisão verificada, o destino expõe a ponte de solicitações v1 e exige `issue_charge: false`. O Gestor informa a indisponibilidade quando esse canal é escolhido. Os contratos v2/v3 documentados do lado PIGE e as integrações legadas continuam com suas origens anteriores. [Contrato da ponte no repositório do destino](https://github.com/wkarts/ARGWS-CRM-Finance/blob/35ab71cd66b9a4d0284634bc4d818f85bea421a0/docs/pige-bridge-v1.md)

Para testar Pix e boleto, use o canal Asaas **já existente**, quando explicitamente habilitado na entidade, com a modalidade permitida e o pagador validado. A emissão direta reaproveita o título. Tentativas repetidas reutilizam a mesma operação. A troca de modalidade de um instrumento já emitido exige conferência do cancelamento na origem. Os testes automatizados usam um provedor em memória. Pagamentos a fornecedores são registrados a partir de pagamentos realizados. A suíte não requer credenciais bancárias.

## Homologar materiais e estoque

1. Em **Cadastros → Produtos e materiais**, crie “Lápis HB” só com a descrição. Tente cadastrar “ lapis  hb ” e repetir um código de embalagem. Um produto distinto pode ficar sem código. Ative **Disponível para venda** e consulte a elegibilidade. Desmarque e repita a consulta. Essa verificação também ocorre no servidor. O módulo não transmite NF-e ou NFC-e.
2. Em **Materiais → Listas escolares**, prepare e publique uma lista para uma turma e período fictícios. Faça duas entregas parciais em **Recepção por aluno**, dispense uma unidade e confira pendência, comprovantes e histórico no portal da família vinculada. Confira que a quantidade recebida em custódia não apareceu no almoxarifado. Uma destinação coletiva formal exige comando, local e autorização próprios.
3. Em **Estoque → Almoxarifados**, cadastre dois locais. Registre entrada de dez unidades no primeiro. Reserve cinco e entregue duas, identificando o destinatário. Confira físico oito, reservado três e disponível cinco. Transfira parte do saldo disponível para o segundo local. Registre o consumo em sala somente na utilização. Consulte o Kardex dos dois locais e o comprovante. Reverter uma transferência verifica ambas as pontas.
4. Para requisição docente, autorize o professor no almoxarifado. No Portal do Professor, solicite o material para uma turma atribuída. No Gestor, abra a solicitação, separe a reserva e confirme o atendimento. O docente recebe um protocolo e vê apenas os locais autorizados para solicitação.
5. Em **Inventário**, registre a contagem, confira a divergência e efetive o ajuste com motivo. Se houver movimento entre a contagem e o ajuste, refaça a contagem. O Kardex mantém o lançamento compensatório e a origem. A escola pode habilitar valorização por custo de referência. O movimento guarda o custo disponível naquele momento e apenas o perfil com acesso a valores o consulta.
6. Consulte e exporte saldos, reposição e Kardex por produto, local, lote, destinatário e tipo de operação. Uma futura venda pode consultar a elegibilidade e referenciar uma saída já efetivada pelo identificador. A consulta não movimenta estoque.

## Reprodução automatizada

- Backend e concorrência real com PostgreSQL de teste configurado pelo mecanismo existente do repositório: `cd backend && python -m pytest -q tests/test_finance_materials.py`. Execute também a suíte completa com `python -m pytest -q`.
- PWA e navegação com base temporária e pessoas fictícias: `npm ci --prefix frontend --ignore-scripts`, `npm run build --prefix frontend` e `python scripts/e2e-finance-materials.py --chromium /caminho/do/chromium`.
- Estrutura e CI: `python scripts/ci/validate.py` e `python -m unittest discover -s tests/ci -v`.

O extrato aceita até 4 MB e 10.000 linhas por arquivo. A impressão de relatório em PDF aceita até 4.000 linhas. Use períodos menores para imprimir relatórios maiores.

### Listas por série, turma ou aluno

Em **Materiais → Listas escolares → Montar lista**, selecione o ano, o público (série, turma ou aluno), o registro da escola, o período e os itens. Salve o rascunho; a publicação é explícita. A lista por série abrange suas turmas naquele ano. A individual exige matrícula ativa no ano. Uma lista não substitui outra só porque coincide o período ou o material: a conferência e o histórico pertencem à combinação **lista + aluno + item**. A revisão explícita conserva o histórico das vinculações anteriores.

Em **Recepção por aluno**, escolha o aluno para ler suas listas publicadas. Na conferência, selecione a lista e um dos itens dela. **Entrega** registra o que a escola recebeu em custódia, **uso pelo aluno** baixa da custódia sem reabrir a pendência, **devolução** registra a retirada e **dispensa** reduz o exigido, sem movimentar produto. Nenhuma dessas ações lança entrada ou saída no estoque próprio. A destinação coletiva continua sendo uma operação distinta e explícita, com permissão e local de destino. O portal familiar mostra o acompanhamento e os comprovantes somente dos alunos vinculados.

### Consultar as listas e o estoque no Gestor

- **Produtos e materiais:** a busca por descrição, código ou código de barras consulta o catálogo da escola. Use categoria, situação e uso comercial para restringir. **Listas escolares:** a busca inclui o nome do público e o período; o seletor “Lista por” distingue turma, série e aluno. Ver itens ou publicar parte da própria lista.
- **Recepção por aluno:** pesquise e selecione o aluno. Cada lista tem seu próprio quadro de previsto, recebido, dispensado, pendente, em custódia e utilizado, com os comprovantes do item. A busca da lista não troca de aluno.
- **Almoxarifados:** consulte locais e saldos físicos, reservados e disponíveis por material, local e lote. **Requisições e dispensação:** as solicitações docentes pendentes ficam separadas das requisições já reservadas; “Atender requisição” abre o formulário com a reserva identificada, sem aplicar baixa até a confirmação do operador.
- **Movimentações e Kardex:** filtre por material, operação, local, lote ou motivo e consulte o comprovante na linha. **Inventário:** compare saldo e contagem antes de revisar um ajuste; somente a confirmação autorizada altera o estoque.
- **Relatórios:** selecione saldos ou histórico do Kardex. Produto, local e lote restringem ambos; os demais filtros restringem o histórico. A exportação usa os filtros efetivamente aplicados. O campo de busca livre filtra somente a tabela na tela.

Evidências de navegação com dados fictícios: [conferência no desktop](evidencias/buscas-materiais/supplyDesk-1366.png) e [inventário no celular](evidencias/buscas-materiais/stockCount-390.png).
