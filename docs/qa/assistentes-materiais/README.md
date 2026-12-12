# Assistentes da secretaria e listas individuais

As capturas são de testes no Chromium com a aplicação e dados fictícios. Os três PDFs usam um exemplo separado para facilitar a leitura. O caminho de impressão é o mesmo da aplicação.

## Materiais por aluno

1. Em **Materiais → Listas escolares**, monte a lista da turma e publique como de costume. Em **Emitir por aluno**, escolha o aluno e indique quem retira a via. É possível informar outra pessoa. A secretaria pode registrar outra retirada sem criar outro código.
2. Em **Baixar lista em PDF**, a via individual traz o QR Code, as barras Code 128 e o código legível. O portal do aluno oferece segunda via, pendências e comprovante. O código pertence àquela lista do aluno e se mantém nas reimpressões, mesmo após entregas parciais.
3. No Gestor, abra **Listas escolares → Receber por código** ou **Recepção por aluno → Ler QR Code ou barras**. Em celular, autorize a câmera no Gestor e enquadre o QR. Também pode usar um leitor que envia o código seguido de Enter, colar ou digitar. A busca pelo aluno permanece disponível.
4. Confira o aluno e a turma. Informe quem trouxe os materiais e a data. Use **Marcar todos** para selecionar os itens com saldo, inclusive opcionais, ou marque só os que chegaram. Ajuste as quantidades. A seleção total preserva quantidades já digitadas. **Limpar seleção** desfaz a marcação antes de gravar.
5. Clique em **Confirmar recebimento**. Se restar material obrigatório, **Baixar pendências** entrega um PDF com o comprovante da última entrega e o saldo por item. Em nova visita, leia o mesmo código. Quando não restar material obrigatório, use **Baixar comprovante**.

| Operação | Evidência |
| --- | --- |
| Emitir e reimprimir | [Turma](lista-turma.png) · [Via individual](lista-emitida.png) · [Portal do aluno](lista-portal-390.png) |
| Receber | [Atalho na listagem](lista-receber-codigo.png) · [Marcar todos](lista-marcar-todos.png) · [Conferência parcial](lista-conferencia.png) |
| Conferir saldo | [Pendências](lista-parcial.png) · [Histórico](lista-saldos.png) · [Última entrega no celular](lista-conclusao-390.png) |
| Imprimir | [Lista com os dois códigos](lista-individual.pdf) · [Comprovante e saldo](pendencias.pdf) · [Comprovante final](comprovante.pdf) |

![Conferência parcial por aluno](lista-conferencia.png)

### Identificação e consistência

- Cada atribuição vincula o aluno à versão publicada. O QR e as barras codificam o mesmo identificador, sem nome, CPF, dados da escola ou credenciais. A leitura ocorre dentro do Gestor autenticado. Nenhuma baixa ocorre só por ler.
- A emissão e a recepção na secretaria exigem `materials.receive`. O portal confere o vínculo com o aluno. O PDF do portal omite o nome de terceiros. Se o aluno se matriculou depois da publicação, a primeira emissão prepara a atribuição antes de baixar a via.
- A conferência usa a revisão consultada, chave de idempotência e transação por escola. Se outro operador alterar o saldo, reabra a conferência. Itens repetidos, fora da lista ou acima do saldo são recusados. A entrega individual mantém o controle de custódia separado do estoque geral.
- A via mostra a última entrega válida do lote apresentado, considerando correções. Devoluções sem indicação de lote descontam primeiro da última entrega do mesmo material físico. A lista de pendências considera obrigatórios e desconta dispensas.
- A câmera exige contexto seguro, dispositivo compatível e permissão. O navegador pode ler QR e barras com BarcodeDetector. Sem leitor nativo de QR, o Gestor lê o QR localmente com jsQR. As imagens da câmera ficam no aparelho. A entrada por teclado permanece disponível.

## Assistentes em janela

- **Matrículas → Assistente de matrícula**. Selecione um aluno ou lote de até 100, informe o destino e a data, simule e revise antes de confirmar. Voltar mantém as escolhas e permite corrigir os dados. A confirmação cria matrículas em preparação. A efetivação continua explícita. Histórico permite retomar lotes gravados. **Nova matrícula** preserva o formulário simples.
- **Estrutura acadêmica → Preparar ano letivo**. Escolha a origem e o destino, confira as turmas e os conflitos, volte para ajustar ou confirme. A consulta prévia não cria turmas. O cadastro manual permanece disponível.
- A listagem e os filtros permanecem na tela de origem. Minimize para consultar a tela, retome a janela ou feche com o botão de fechar ou Esc. O fluxo de descarte protege alterações não salvas.

| Rotina | Evidência |
| --- | --- |
| Matrículas | [Listagem](enrollment-list-390.png) · [Alunos](enrollment-students-1440.png) · [Destino em lote](enrollment-batch-destination-1440.png) · [Simulação](enrollment-preview-390.png) · [Resultado](enrollment-result-390.png) |
| Estrutura acadêmica | [Listagem](estrutura-academica.png) · [Origem](ano-origem.png) · [Destino](ano-destino.png) · [Conferência](02-previa-ano-letivo.png) · [Celular](ano-previa-360.png) |

## Verificação técnica

- Em `backend`, execute `python -m pytest -q tests/test_supply_checklist.py tests/test_supply_print.py`. A suíte verifica isolamento, reimpressão, concorrência, correção, saldo e paginação. O banco padrão é descartável. Para os testes em PostgreSQL, use somente uma base de teste isolada.
- Na raiz, execute `npm ci --prefix frontend --ignore-scripts` e `npm run build --prefix frontend`. Os testes de navegador ficam em `scripts/e2e-finance-materials.py`, `scripts/e2e-school-workflows.py`, `scripts/e2e-school-operations.py`, `scripts/e2e-usability.py` e `scripts/e2e-movement-year.py`.
- Os códigos dos três PDFs foram decodificados com ZBar a 150, 200 e 300 dpi. [Hashes SHA-256 e 18 leituras](codigos.json). Os testes do navegador simulam leitor e câmera. Não houve impressão física, integração com hardware real ou alteração de dados de produção.

As rotas da secretaria usam o prefixo `/api/v1/schools/{school_id}/operations`. A seleção de alunos utiliza `GET /lists/{list_id}/students`. Emissão, consulta por código e recebimento usam POST em `/list-issues`, `/list-scan` e `/list-receipts`. A impressão usa `GET /students/{student_id}/lists/{list_id}/print.pdf`. A família usa `/api/v1/family/students/{student_id}/supply-lists/{list_id}`, com POST em `/prepare` quando necessário e GET em `/print.pdf`. O parâmetro `pending=true` gera a via de conferência.

A mudança reaproveita documentos, entregas, autenticação e permissões existentes. Não requer migração ou parâmetros de instalação. Para reverter a aplicação, restaure as imagens anteriores em conjunto e preserve os registros de entrega.
