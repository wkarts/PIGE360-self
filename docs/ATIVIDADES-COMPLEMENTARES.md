# Atividades Complementares

No Gestor, abra **Secretaria → Atividades**:

- **Cadastros**: Atividades, Turmas, Tipos de atividade, Programas e Espaços compartilhados.
- **Ofertas e campanhas**: Ofertas e combos; Campanhas.
- **Inscrições**: inscrições online e pelo Gestor, conforme a permissão de inscrição ou faturamento.
- **Agenda e presença**: encontros das turmas e acesso às chamadas.

Os itens abrem guias de trabalho nativas. Dentro de **Cadastros** e **Ofertas e campanhas**, use as abas da página para alternar listas. O endereço antigo `#/workshops` continua abrindo Cadastros. Uma instalação nova exibe o catálogo vazio. Cada cadastro, oferta e publicação depende de uma ação do operador na escola selecionada.

### Como abrir inscrições online

Em **Inscrições online**, use **Ver processos de matrícula** para a matrícula escolar do ano letivo. Para oficinas ou contraturno, use **Abrir campanhas de atividades**: o Gestor abre a guia **Ofertas e campanhas** na seção **Campanhas**, sem copiar nem converter um processo escolar. Quem só tem permissão de matrícula continua no fluxo escolar; **Atividades** mantém suas próprias permissões.

Cadastre as ofertas e a campanha, informe a janela de inscrição e salve. O rascunho não libera link. Use **Revisar página** e, se estiver tudo certo e você tiver permissão, **Publicar para inscrição online**. Só então use **Abrir link** ou **Baixar QR Code**. Para atender no balcão, use **Atividades → Inscrições → Nova inscrição**; não é necessário criar campanha nem publicar um link.

### Como localizar registros

A busca aparece no alto da lista mesmo quando ela está vazia. Em **Cadastros**, pesquise nome e detalhes; em **Ofertas e campanhas**, também é possível filtrar por formato ou situação. Em **Inscrições**, busque aluno, protocolo, oferta, atividade ou turma. Situação e solicitações da família ficam à vista. Em **Mais filtros**, combine campanha, oferta, turma e data. Em **Agenda e presença**, selecione o período e pesquise por turma, atividade, instrutor ou local.

## A tela deve guiar a operação, não expor a estrutura do banco

O Gestor deve permitir achar cada cadastro sem adivinhar em um seletor genérico. Use cabeçalho, navegação, barra de ações, filtros, tabelas, paginação quando disponível e estados vazios do próprio Gestor. Mostre uma ação principal com o nome do que será criado. O estado vazio explica o próximo passo e, quando houver permissão, oferece a ação que resolve o pré-requisito. Se não há tipo cadastrado, por exemplo, indique **Cadastrar tipo** antes de abrir uma atividade nova. Nunca cadastre tipos, turmas, ofertas ou campanhas automaticamente.

Criação e edição usam o modal compartilhado do Gestor. Use título específico, campos com rótulo, validação ao lado do campo ou no modal, foco inicial e fechamento pelo mecanismo nativo. Mantenha o contexto da listagem quando cancelar, minimizar ou salvar. Ao fechar um cadastro com dados não salvos, o aviso fica dentro do formulário: **Continuar editando** conserva os campos, **Descartar alterações** fecha sem gravar. Não abra um segundo modal para esse descarte. Edição e criação escurecem o fundo sem desfoque; o desfoque fica reservado às confirmações de operação. A matriz de permissões do Gestor continua valendo tanto na tela quanto na API. Não use `window.alert`, `confirm`, novos temas ou um conjunto paralelo de componentes para substituir o padrão do produto.

### Modelo e sequência de trabalho

| Elemento | O que é e quando usar | Exemplo apenas ilustrativo |
| --- | --- | --- |
| Tipo | Classificação exigida no cadastro da atividade. Não é turma nem inscrição. | Esporte, Arte |
| Programa | Agrupamento institucional opcional. | Contraturno |
| Atividade ou oficina | O que se ensina ou pratica. A mesma atividade pode ter várias turmas. | Karatê |
| Espaço compartilhado | Local físico usado por uma ou mais turmas, com limite simultâneo quando informado. | Sala multiuso |
| Turma | Execução da atividade com horário, período e capacidade. Pode ser organizada antes de vincular instrutor. | Karatê de terça, 14h |
| Oferta | O que o participante pode selecionar. Define turmas, elegibilidade, escolhas e tratamento financeiro. | Karatê avulso ou combo com Música |
| Campanha | Janela e página de divulgação que reúne ofertas existentes; só fica pública após revisão e publicação explícitas. | Contraturno do primeiro semestre |
| Inscrição | O protocolo de uma pessoa em uma oferta, com componentes e condições registrados. Não é matrícula escolar. | Inscrição avulsa feita no balcão |

Uma oferta pode exigir turmas fixas e permitir escolha individual em grupos. Exemplo: um grupo com Música ou Karatê e mínimo/máximo 1 permite escolher uma das duas; outro grupo com dois itens e mínimo/máximo 2 exige ambos. A escolha não é automática e é validada pelo servidor. A última vaga de uma turma continua sendo a mesma vaga para avulsa, todos os combos e ambos os canais. A confirmação do combo depende de todos os componentes; nenhuma escolha pode criar vaga extra. Vagas, fila de espera, reserva temporária, troca e cancelamento seguem as regras da turma e mantêm histórico.

### O que a escola pode fazer sem publicar ou cobrar

- Criar tipos, atividades, turmas e ofertas em rascunho operacional, conforme suas etapas. Nenhuma campanha, turma, pessoa, grupo ou dado de exemplo deve ser criado em instalações reais.
- Usar o Gestor para inscrever sem campanha, se a oferta estiver elegível. A inscrição online exige campanha publicada e vigente, com as ofertas expostas pela escola. Revisar a prévia não publica.
- Receber dados sem emitir cobrança. A oferta pode até exibir um valor, mas o modo **Somente coleta de dados** não cria título, pedido financeiro, boleto, Pix, bolsa ou gratuidade. A entidade decide sobre benefícios ou acerto separado. Emissão, quando configurada e autorizada, é uma ação financeira distinta.
- Montar a turma antes de atribuir instrutor. No Cadastro Único, o profissional independente é uma pessoa física e pode atuar como instrutor; isso não o transforma em funcionário ou docente regular. O Portal do Professor mostra apenas turmas vinculadas conforme vigência e permissões. Troca e substituição não apagam a atribuição anterior nem a chamada registrada.
- O aluno e seus responsáveis autorizados consultam as atividades, agenda, inscrições e frequência conforme o vínculo. O ingresso ocorre pela campanha online ou pelo Gestor. Não é necessário criar outra matrícula, alterar o contrato escolar principal, lançar no diário regular ou enviar ao Educacenso.

### Aceite que exige navegar, não apenas abrir a rota

1. Com uma escola fictícia vazia, localizar o primeiro cadastro, criar tipo e retornar a atividades. Em seguida criar uma turma sem instrutor e uma oferta com escolha entre duas turmas.
2. Inscrever pelo Gestor sem campanha no modo de coleta, mantendo o financeiro sem novos títulos. Conferir protocolo, status e filtros da listagem.
3. Revisar a campanha fictícia e confirmar que a prévia não se torna pública. Publicar somente no teste descartável e conferir as escolhas online.
4. Disputar a última vaga entre balcão, avulsa e combo; conferir reserva, expiração e confirmação sem exceder a capacidade da turma.
5. Vincular e substituir instrutores por vigência, abrir a chamada no Portal do Professor e validar o acompanhamento no Portal da Família. Outro operador, professor, aluno ou responsável não pode acessar turmas e pessoas fora do vínculo ou permissão.
6. Conferir com mouse e teclado em desktop e em tela estreita: nomes das ações, ordem dos campos, foco do modal, mensagens, filtros, fechamento e listagem. Comparar as interações com os cadastros já existentes no Gestor antes de aprovar.

## Montar a operação

1. Em **Cadastros e campanhas**, use **Cadastros de apoio** para cadastrar os tipos; programas e espaços são opcionais. Em **Preparar inscrições**, siga **Atividades e oficinas → Turmas → Ofertas e combos**. A etapa **Campanhas** é necessária apenas para a inscrição online.
2. Cadastre as turmas dessa atividade. Informe local, período, dias, horários e capacidade. Use datas avulsas e exceções para diárias, reposições e feriados. Um espaço compartilhado limita participantes simultâneos de turmas distintas. É possível atribuir lotação específica a uma data.
3. Em **Ofertas e combos**, escolha as turmas dos grupos de escolha. Mínimo e máximo iguais a um permitem escolher uma oficina entre alternativas. Para incluir duas obrigatórias, selecione as duas e defina ambos os limites como dois. Marque a permanência que pode conter oficinas no próprio período. O instrutor pode ser definido depois.
4. Abra **Quem pode participar**, **Valores e cobrança** e **Reserva, confirmação e termo de adesão** na oferta para revisar as regras correspondentes. Defina o público, a data de referência para idade, a vigência, o termo e as condições financeiras. Na diária a família escolhe uma data disponível para todos os componentes. Uma avulsa pode usar preço por oficina selecionada. O combo tem preço pelo conjunto.
5. Para operar no balcão, abra **Inscrever pelo Gestor**, escolha o aluno e um responsável legal ativo, selecione a oferta e revise as escolhas. O campo de campanha pode ficar em branco.

## Abrir ou fechar a inscrição online

Cadastre a campanha com suas ofertas, datas, descrição e cartaz opcional. Em **Revisar página**, confira as opções e use **Publicar para inscrição online** para liberar o link e o QR Code. A página pública contém apenas informações da campanha. Ao mudar uma oferta publicada ou uma turma que ela utiliza, revise a campanha, pause e publique novamente para aprovar as novas condições.

O responsável acessa o link e entra com a conta do Portal da Família. O aluno vinculado determina a elegibilidade da oferta. Se a entidade admitir público externo, o formulário externo recebe os dados do participante e do responsável sem consultar o Cadastro Único publicamente. A política da oferta define a situação inicial das solicitações externas. O participante externo recebe protocolo e pode consultá-lo na Secretaria. Escola, aluno e responsável já vinculados usam a área autenticada para acompanhamento.

**Pausar** interrompe o fluxo online. **Encerrar** retira a página de inscrição e mantém pedidos e histórico. A inscrição de balcão utiliza a vigência da oferta.

## Analisar inscrições e vagas

A lista **Inscrições** reúne os dois canais e permite filtrar campanha, oferta, turma, data e situação. O protocolo identifica o pedido. A reserva ocupa as vagas até a expiração configurada. A confirmação exige disponibilidade em todos os componentes. Quando houver lotação compartilhada, a permanência e a oficina do mesmo participante no mesmo espaço contam uma vez no horário de sobreposição.

Use **Analisar** para reservar, confirmar, colocar em espera ou cancelar. Na expiração a vaga volta a estar disponível mesmo antes de alguém abrir a lista. Para reconsiderar uma reserva expirada, faça nova reserva e confirme depois de conferir vaga e condição de pagamento. **Trocar turma** verifica o destino antes de liberar a origem. Os termos e preços aceitos ficam no comprovante. As solicitações de troca e cancelamento da família aparecem no histórico da inscrição.

## Operar a agenda e a chamada

Em **Turmas → Instrutores**, pesquise a pessoa física no Cadastro Único. Informe titular, auxiliar ou substituto, a vigência e o motivo. Na troca de titular, selecione o vínculo que termina na véspera. Uma cobertura temporária usa função de substituto com data final. A escola cria o login separadamente em **Usuários e acessos**. O papel **Instrutor de Atividades** utiliza o Portal do Professor. Docentes regulares também podem receber vínculos operacionais de oficina.

No Portal do Professor, abra **Rotina docente → Minhas Oficinas e Atividades**. Selecione o período, abra a chamada e registre a frequência por participante. Entrada, saída e observação são opcionais. O histórico conserva autor e data de cada correção. No Gestor, **Agenda e presença** mostra lotação, confirmados e chamadas. A família acompanha as aulas e a frequência do estudante em **Atividades Complementares**. O responsável pode baixar o comprovante em PDF.

## Financeiro

- **Somente coleta de dados** recebe os dados e permite reserva e confirmação. O preço anunciado é opcional. O aceite dessa modalidade não cria título, instrumento de pagamento ou benefício.
- **Acerto separado pela entidade** mantém a decisão financeira com a escola. Para faturar posteriormente uma adesão específica, um operador com acesso financeiro pode registrar valor e justificativa em **Autorizar cobrança posterior**. A autorização e a emissão são ações distintas.
- **Emitir pelo CRM** usa a ponte existente do ARGWS-CRM-Finance da instituição. Configure a etapa em que a emissão fica disponível. Em **Faturar pelo CRM**, informe o cliente CRM e o vencimento. O PIGE registra o título e enfileira uma fatura v2 atomicamente. A ponte existente cuida da entrega e da emissão posterior do instrumento. Em indisponibilidade, consulte a solicitação antes de repetir. O vínculo único protege a competência de emissão duplicada.
- Uma oferta mensal permite emissão explícita por competência do vencimento, uma diária por data e uma oferta única por adesão. Benefícios exigem aprovação, vigência, motivo e valor final. Condições e cobranças individuais têm acesso financeiro restrito.
- Ative a exigência de pagamento para confirmar somente se aplicável. A confirmação usa o recebimento já registrado ou conciliado. Uma reserva expirada requer revisão, inclusive com pagamento tardio.
- Cancelar interrompe novas emissões. Nas trocas e cancelamentos com títulos já emitidos, o Gestor abre revisão conforme a política da oferta. O financeiro registra o valor do acerto e a referência do comprovante do CRM. O registro desse acerto não executa estorno bancário.

O módulo mantém inscrições, lotação e chamadas em tabelas próprias. A família continua com os vínculos do Cadastro Único. A escrituração regular e o Educacenso seguem seus fluxos originais.

## Validação isolada

Na pasta `backend`, execute `python -m pytest -q tests/test_workshops.py` com as dependências de desenvolvimento. Para o teste com PostgreSQL, utilize um banco descartável e o mecanismo de testes existente. O roteiro de navegador usa o frontend compilado e sempre inicia SQLite e servidor locais descartáveis. Na raiz, execute `python scripts/e2e-workshops.py` com Chromium instalado no Playwright, ou passe `--chromium /caminho/do/chromium`. O roteiro cobre publicação, inscrição familiar, confirmação pelo Gestor e chamada em viewport de 390 px.

## Atualização e retorno

A revisão Alembic `0077_workshops` cria sete tabelas e amplia o papel aceito em `users`. Em uma revisão de aplicação, conserve o banco e as inscrições. O downgrade da migração verifica previamente as tabelas do módulo e as contas e perfis de instrutor. Se já houver dados, preserve-os e use retorno do código compatível ou o backup validado da instituição.
