# Ficha de matrícula completa

A ficha de matrícula reúne os dados do aluno, responsáveis e vínculo escolar já existentes. Os complementos são preenchidos na ficha única do aluno e na inscrição online. Não há novo cadastro de pessoa, responsável ou matrícula.

## Preenchimento no Gestor

Abra a ficha do aluno no Cadastro Único e confira identificação, documentação, endereço, contatos e filiação. Em dados específicos do aluno, complete informações familiares, saúde, deficiências/TEA/altas habilidades, aprendizagem e autorização de imagem. Os familiares continuam vinculados pelo cadastro de pessoas; marque **Autorizado a retirar** somente nos vínculos correspondentes.

As respostas **Não informado**, **Sim** e **Não** são distintas. Foto cadastrada não autoriza uso de imagem. Uma resposta negativa incompatível com tipos selecionados deve ser corrigida; trocar a resposta não apaga automaticamente as seleções. Dados desconhecidos não recebem valores presumidos.

| Informação | Fonte |
|---|---|
| Nome, nascimento, sexo, cor/raça, documentos e nacionalidade | Cadastro da pessoa |
| Idade | Calculada na emissão, com base no nascimento |
| Endereço, telefones e e-mail | Cadastro da pessoa |
| Pai e mãe | Filiação da pessoa, sem buscar parentes por coincidência de nome |
| Estado civil, ocupação e contatos dos responsáveis | Pessoas vinculadas ao aluno |
| Pessoas autorizadas a buscar o aluno | Vínculos ativos com autorização de retirada |
| Contato de emergência | Cadastro da pessoa do aluno |
| Escola de origem | Origem da matrícula, ou escola anterior do aluno |
| Plano, alergias, medicamentos e condições médicas | Dados de saúde já existentes do aluno |
| Religião, com quem reside e hospital de preferência | Complementos da ficha do aluno |
| Respostas médicas e tipos de deficiência/TEA/altas habilidades | Complementos estruturados da ficha |
| Transtornos de aprendizagem | Complementos estruturados da ficha |
| Autorização de imagem | Resposta explícita da ficha, independente de foto ou WhatsApp |
| Série/etapa, turma, unidade, ano e situação | Vínculo acadêmico existente |
| Entrada e saída | Cadastro do turno, sem horários presumidos |
| Observações | Registros do aluno e da matrícula |
| Declarações | Preferências de relatórios da escola |

Os dados de deficiência e aprendizagem são declarados para atendimento escolar. O preenchimento não produz diagnóstico nem altera automaticamente o arquivo do Educacenso.

## Inscrição online

O responsável informa os mesmos complementos no portal e pode revisar os dados antes de enviar. A Secretaria visualiza a ficha declarada na análise da inscrição. Na criação de um aluno novo, a aprovação transfere esses dados aos cadastros nativos. Quando há aluno existente, os dados oficiais são preservados e o conteúdo declarado permanece disponível para conferência e atualização pelo operador.

Estado civil e ocupação do responsável integram seu cadastro. A autorização de imagem permanece opcional e separada dos termos de inscrição e das comunicações por WhatsApp. Requisições de clientes anteriores que omitem os complementos não apagam o conteúdo já recebido.

## Emissão e apresentação

Use **Ficha de matrícula PDF** na matrícula ou na emissão de documentos do aluno. É possível emitir durante a pré-matrícula; o PDF identifica a situação real e não efetiva o vínculo. O ano letivo, turma, turno e horários vêm da matrícula selecionada.

A ficha tem foto, identidade institucional, documentos de identificação completos, campos familiares e médicos, autorizações, dados escolares, observações, declarações e espaço de assinatura. O conteúdo pode ocupar várias páginas; campos e declarações extensos não são cortados para impor uma página única. Retrato e paisagem continuam disponíveis. A ficha cadastral resumida mantém seu formato anterior e suas máscaras de documentos.

Em **Relatórios → Boletins e fichas escolares**, a escola pode personalizar as declarações da ficha. O texto padrão trata da veracidade das informações e do caráter administrativo do documento. A escola pode incluir seus próprios termos; regras específicas de medicação, emergência ou regimento não são presumidas pelo sistema. Emitir o PDF não registra assinatura nem aceita os termos em nome do responsável.

Cada PDF emitido preserva seu snapshot e hash. Alterar os cadastros ou as declarações produz novo conteúdo em uma emissão posterior, sem regravar documentos anteriores.

## Assistente integrado

Os campos tipados participam da criação e correção de alunos pelo adaptador do PIGE360. A operação `reports.enrollment-form.issue` prepara a ficha da matrícula indicada, mostra o conteúdo para aprovação e emite pelo serviço nativo, com download privado. Mudanças nos dados entre prévia e aprovação exigem nova conferência.

Essa capacidade usa o contrato já disponível no Assistant Core. O SDK compartilhado não é alterado para registrar uma operação escolar específica.

## Persistência e compatibilidade

A migração `0081_enrollment_form_details`, posterior à reabertura de contratos, adiciona `students.enrollment_details` e os horários do turno. Mantém os dados atuais intactos. O DTO é validado no backend e as atualizações parciais preservam complementos omitidos. Horários aceitam `HH:MM` ou vazio.

O downgrade só é permitido sem dados preenchidos nas colunas novas; uma resposta negativa também é dado informado e deve ser preservada. A inscrição online guarda a declaração no snapshot existente e não cria uma segunda ficha oficial. Não há nova variável de ambiente ou dependência da aplicação.
