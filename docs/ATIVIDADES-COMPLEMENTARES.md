# Atividades Complementares

No Gestor, abra **Secretaria → Atividades Complementares**. Uma instalação nova exibe o catálogo vazio. Cada cadastro, oferta e publicação depende de uma ação do operador na escola selecionada.

## Montar a operação

1. Em **Cadastros e campanhas**, crie os tipos de atividade utilizados pela entidade. Programas são opcionais. Cadastre cada atividade uma vez.
2. Cadastre as turmas dessa atividade. Informe local, período, dias, horários e capacidade. Use datas avulsas e exceções para diárias, reposições e feriados. Um espaço compartilhado limita participantes simultâneos de turmas distintas. É possível atribuir lotação específica a uma data.
3. Em **Ofertas e combos**, escolha as turmas dos grupos de escolha. Mínimo e máximo iguais a um permitem escolher uma oficina entre alternativas. Para incluir duas obrigatórias, selecione as duas e defina ambos os limites como dois. Marque a permanência que pode conter oficinas no próprio período. O instrutor pode ser definido depois.
4. Defina o público, a data de referência para idade, a vigência, o termo e as condições financeiras. Na diária a família escolhe uma data disponível para todos os componentes. Uma avulsa pode usar preço por oficina selecionada. O combo tem preço pelo conjunto.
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
