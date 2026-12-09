# Modelos de contratos e documentos por matrícula

Cada escola administra seus próprios modelos. O sistema não inclui dados de alunos,
responsáveis, clientes ou texto jurídico de uma escola no repositório. O administrador
pode importar um DOCX local, revisar o conteúdo editável e configurar sua vigência.

## Fluxo operacional

1. Em **Modelos de documentos**, use `POST /api/v1/schools/{school_id}/document-templates/import-docx`
   com o campo multipart `file` para extrair corpo, cabeçalho e rodapé. Esse passo
   apenas devolve texto editável; não salva o documento original.
2. Troque as lacunas do documento por campos como `{{aluno.nome}}`,
   `{{contratante1.cpf}}`, `{{matricula.serie}}` e `{{financeiro.anuidade}}`.
   Cadastre o modelo com `POST /document-templates`, associando-o a um ano letivo
   quando aplicável. Use `active: false` durante a revisão.
   Modelos com categoria `contract`, `*_contract`, `contract_*` (e equivalentes
   `contrato` em português) exigem `require_signature: true` e A1 configurado;
   o backend impede desativar essa exigência. Outros documentos podem optar
   pela assinatura.
3. Se houver papel timbrado A4, envie PNG ou JPEG pelo endpoint
   `POST /document-templates/{id}/letterhead` (multipart `file`, até 2 MB).
   A imagem é armazenada em arquivos privados e usada como fundo de cada página
   do PDF. Sem imagem, o PDF usa logotipo, nome e cor da identidade institucional.
4. Liste os modelos aplicáveis com `GET /document-templates?enrollment_id={id}`.
   A vigência de calendário é inclusiva; o ano letivo depende da matrícula.
   Assim, uma matrícula do ano seguinte pode ser contratada no ano atual com
   `valid_from`/`valid_until` omitidos.
5. Consulte os campos automáticos e manuais em `GET /document-templates/fields`.
   Faça prévia pura com `POST /document-templates/{id}/preview` e confira o layout
   com `POST /document-templates/{id}/preview.pdf`. Ambas aceitam
   `{ "enrollment_id": "...", "values": { "financeiro.anuidade": "R$ ..." } }`.
6. Quando `missing_fields` estiver vazio, emita pelo endpoint
   `POST /document-templates/{id}/issue`, com `enrollment_id`, `values` e,
   opcionalmente, `idempotency_key`. O PDF fica disponível pelo endpoint
   `/files/{file_id}/download`. Os emitidos aparecem em
   `/students/{student_id}/documents`.

## Integridade e versões

- O backend preenche dados de escola, aluno, matrícula e responsáveis com os
  cadastros reais da escola. Contratante I prioriza o responsável financeiro;
  depois são considerados os vínculos legais e o contato principal.
- Valores automáticos não podem ser trocados por outro valor no pedido de emissão;
  é preciso corrigir o cadastro de origem. Campos financeiros, testemunhas e
  outros campos definidos no modelo são preenchidos manualmente na prévia.
- Somente os campos marcados como obrigatórios impedem a emissão quando vazios.
  Os opcionais não preenchidos são omitidos, sem imprimir nomes de variáveis nem inventar valores.
- A primeira emissão por modelo, versão e matrícula fica preservada. Uma nova
  requisição com o mesmo conteúdo retorna o documento existente. Para alterar
  dados depois da emissão, use **Reabrir contrato**, informe o motivo e corrija
  o preenchimento. A nova via usa a mesma revisão do modelo e o mesmo número CTR;
  o PDF anterior, seu snapshot e suas assinaturas não mudam.
- Cada salvamento conserva uma revisão imutável, com hash SHA-256. Uma inscrição
  aprovada pode congelar `template_id`, `template_version` e esse hash, e emitir
  exatamente aquela revisão mesmo após alterações no editor.
- O banco mantém hash SHA-256 do PDF, modelo, versão, campos e hash do papel
  timbrado em cada emissão. `GET /issued-documents/{id}/verification` confere
  a integridade do arquivo, sem afirmar assinatura eletrônica quando não existe.

## Formato do DOCX

A importação extrai texto, quebras de parágrafo e células de tabelas em linhas
separadas por ` | `. Não executa macros nem reproduz automaticamente marcas
d'água, imagens, tabelas com mesclagem ou formatação avançada do Word. Confira
e ajuste o texto, associe o papel timbrado separadamente e examine o PDF de
prévia antes de ativar e emitir. O formato final dos emitidos é PDF.

## Reabertura para correção

Na preparação do contrato da matrícula, a lista de vias emitidas oferece **Reabrir contrato**. Informe o motivo e confirme. O preenchimento reaparece com os valores manuais anteriores; os dados automáticos são relidos dos cadastros. Se sair da tela, use **Continuar correção** para retomar o rascunho.

Na inscrição online, use **Reabrir contrato** na etapa do contrato. Para retomar uma inscrição encerrada, use **Reabrir inscrição**. Uma inscrição recusada ou desistida retorna para ajustes no portal; uma efetivada retorna para correção na escola. **Concluir correção** preserva a situação acadêmica, cobranças e comprovante existentes. A alteração do contrato exige as assinaturas da nova via; a assinatura anterior permanece vinculada ao PDF original.

- `GET /enrollments/{id}/contracts` lista as vias e preparações pendentes.
- `POST /issued-documents/{id}/reopen` recebe `version` e `reason` (3 a 1.000 caracteres).
- `POST /admissions/{id}/reopen` e `POST /admissions/{id}/contract-reopen` recebem a versão da inscrição e o motivo.
- Prévia, preparação e emissão usam `issue_revision`. Uma tela desatualizada recebe 409 e deve recarregar a preparação vigente.

A reabertura incrementa a via da matrícula, sem alterar a revisão geral do modelo nem afetar contratos de outros alunos. O modelo congelado pode ser corrigido mesmo após seu prazo de vigência. A emissão seguinte mantém o CTR e identifica **Via corrigida N**. Comandos repetidos ou versões antigas não criam vias duplicadas.

As permissões existentes de leitura/emissão controlam a operação. No processo online, a reabertura contratual exige também permissão de inscrições e Direção/Administração. O assistente integrado consulta contratos e inscrições, prepara o preenchimento e propõe reabertura ou emissão para aprovação, executando os mesmos serviços com escopo e permissões do usuário. Toda reabertura registra motivo e autor na auditoria.

A migração `0080_contract_reopening` inicia os registros existentes na via 1. O downgrade só é permitido antes de usar o recurso, para evitar perda do histórico de correções.
