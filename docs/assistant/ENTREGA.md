# Assistente integrado — revisão para develop

A revisão de respostas usa o SDK 0.8.0: resultados formatados localmente, arquivos com download independente e parâmetros restritos ao administrador em Sistema. Os relatórios nativos de alunos (CSV), alunos por turma (PDF), comprovante de protocolo (PDF) e emissão da ficha completa de matrícula (PDF) têm ferramentas e testes de geração/download; a matriz registra esses quatro casos.

Esta revisão **não é a conclusão integral do escopo acordado**. A [matriz por operação](native-inventory.md) e o [JSON verificável](native-inventory.json) relacionam o produto por rota nativa, permissão, risco, consulta/prévia/execução, confirmação, reversão e evidência. Testes de telas manuais e a existência de APIs não contam como cobertura do agente.

A atualização do chat e dos destinos está descrita em [CONVERSA-CONTEXTO.md](CONVERSA-CONTEXTO.md); a matriz de cobertura de operações continua válida.

## Distribuição e identidade

O Core 0.8.0/contrato 2.0 é incluído em `backend/app/_assistant_vendor`; `core.lock.json` registra a revisão exata e a integridade por arquivo. O digest publicado consta em `deploy/assistant-image.lock.json`. O Escriture distribui os mesmos arquivos. Os quatro Composes normais incluem o Core por `ASSISTANT_CORE_IMAGE` no `.env`, com `latest` como padrão, `pull_policy: always`, rede privada e volumes próprios. O manifesto por digest permanece como referência dos testes e da imagem offline. O host continua executando os serviços nativos. Não há clone, porta pública, servidor central nem variável de ambiente adicional da aplicação. Veja [IA-API.md](IA-API.md).

O estado privado fica no volume nativo ao lado de `documents`, em `assistant/`; cada instalação gera identidade e chave próprias. O backend deriva usuário, escola e portal da sessão nativa e valida unidade/ano selecionados. O catálogo não concede permissões. O JWT nativo é cifrado no binding privado da fila; expiração/revogação impede execução e monitoramento até nova autenticação. A chave da API de IA fica cifrada no Core. Originais não são enviados; compartilhar análises/resultados exige política administrativa e consentimento revogável por conversa.

Gestor, Portal do Professor e Portal da Família carregam o mesmo painel responsivo, com transporte autenticado de cada superfície. O proxy dos portais admite apenas caminhos/métodos do SDK, mantém CSRF e encaminha contexto; permissões continuam sendo verificadas no backend. Instalações com a integração v1 explicitamente configurada mantêm seu painel legado em uma seção de compatibilidade. O padrão novo é o avatar móvel e o chat por IA, com + anexos e voz revisável. A página administrativa do assistente configura a API.

## Cenários e cobertura

`backend/tests/test_assistant_operator.py` envia PDF textual fictício pela conversa, executa o OCR nativo, apresenta os dados para revisão e cria/corrige o aluno pelos handlers nativos. O cadastro aparece no Gestor e, após vínculo nativo explícito de responsável, no recorte do portal da família. Isso não compartilha a conversa privada do operador. Outro usuário da mesma escola não acessa mensagens, resultados, anexos ou avisos; perfil financeiro não ganha direito de criar aluno.

O catálogo reúne 47 operações tipadas: Cadastro Único (pessoa/aluno/professor/colaborador), seis cadastros da estrutura acadêmica, matrícula em rascunho/consulta, contexto familiar, agenda docente, quatro relatórios e o fluxo de reabertura e correção de inscrições e contratos. Há provas de criação/correção, versões concorrentes, permissões, reenvio sem duplicidade e filtros por unidade/ano. A ficha individual também confere a matrícula no recorte e limita os vínculos devolvidos; a consulta manual sem filtros mantém seu conteúdo completo. Matrícula não efetiva, assina contrato, cobra ou transmite implicitamente. Consultas dos portais respeitam os vínculos nativos e abrangem a instituição autorizada; recortes adicionais não suportados são recusados.

Faltam ferramentas e provas por módulo para assinatura/validação de contratos, demais etapas de pré-matrículas, Diário/notas/presenças/boletins, oficinas, financeiro/ARGWS-CRM-Finance, materiais, protocolos, comunicação, Educacenso, administração e outras operações listadas. O recorte de reabertura e correção contratual está descrito abaixo. As rotinas manuais permanecem disponíveis. O catálogo parcial não é apresentado como cobertura integral. O chat usa o serviço de IA após configuração; sem API habilitada informa a indisponibilidade da conversa. Não há modelo de IA local. A prova de OCR usa PDF textual; OCR de imagens/digitalizações continua dependendo do worker/ferramentas nativas e exige sua homologação pelo agente.

## Reabertura de inscrições e contratos

O assistente integrado localiza inscrições pelo nome do aluno, número ou situação com `admissions.list`, consulta seus dados e o contrato vinculado com `admissions.detail` e consulta as vias de uma matrícula com `contracts.list`. As consultas respeitam a instituição, unidade e ano letivo da conversa; um destino diferente deve ser informado explicitamente no escopo da operação.

Para uma inscrição recusada ou com desistência, `admissions.reopen` devolve o mesmo registro para correção. Para uma inscrição efetivada, o fluxo nativo abre a correção contratual e preserva o vínculo acadêmico. A ação não cria outro aluno ou matrícula e não recalcula cobrança. A permissão e as condições da inscrição são verificadas novamente antes de executar.

`admissions.contract.reopen` reabre a via atual a partir da inscrição online. `contracts.reopen` recebe o documento emitido e sua versão. Ambas preparam uma nova revisão de emissão da mesma matrícula, mantendo os arquivos e as assinaturas anteriores no histórico. A correção do contrato online exige direção ou administração, além das permissões de inscrição e documentos. A justificativa informada aparece na auditoria nativa.

O fluxo de correção usa `contracts.preparation.detail` para ler os valores e a versão do rascunho, `contracts.preparation.save` para guardar os campos corrigidos, `contracts.preview` para conferir o texto e suas pendências e `contracts.issue` para emitir a nova via. `contracts.templates.list` consulta os modelos nativos disponíveis. Os valores obrigatórios, campos automáticos, modelo vinculado e regras de assinatura seguem os serviços da aplicação. O assistente não modifica o modelo global ao corrigir o preenchimento de uma matrícula.

Cada escrita exige a prévia e a aprovação explícita do operador. Até essa aprovação, a proposta não altera a inscrição, o contrato ou o rascunho. Alterações nas inscrições, rascunhos, modelos, documentos ou assinaturas depois da prévia invalidam a aprovação anterior; o operador precisa conferir uma nova proposta. O recibo privado evita repetir a execução da mesma operação. Consultas e a prévia textual não exigem aprovação e não assinam documentos.

`backend/tests/test_assistant_reopening.py` cobre catálogo/permissões, consulta por unidade/ano, reabertura com aprovação, correção dos valores e nova emissão pelos serviços nativos, preservação do arquivo anterior, isolamento da matrícula e invalidação da prévia quando inscrição, rascunho ou assinatura muda. A homologação do chat com um provedor pago e da assinatura real da nova via continua independente desses testes do adaptador.

## Ficha completa de matrícula

`students.create` e `students.correct` recebem os complementos tipados de `enrollment_details`: religião, composição da residência, respostas de saúde, deficiência/TEA/altas habilidades, transtornos de aprendizagem e autorização de imagem. As opções são as mesmas do cadastro nativo; respostas contraditórias ou repetidas são recusadas antes da gravação. Uma correção parcial preserva os demais complementos, e a prévia apresenta o resultado desse mesmo merge nativo. `students.detail` devolve os dados gravados dentro do escopo autorizado.

`reports.enrollment-form.issue` exige aluno e matrícula explícitos e permite selecionar a orientação. A operação usa `documents.issue` e requer `students.read`, `documents.write` e `documents.read`. O vínculo entre aluno e matrícula, instituição, unidade e ano letivo são conferidos antes da prévia, da execução e do download. Informar o aluno correto não permite emitir uma matrícula sua de outro recorte.

A prévia compõe o conteúdo e apresenta o snapshot nativo com identificação, responsáveis, dados acadêmicos e seções da ficha, sem gravar arquivo ou documento oficial. Emitir exige aprovação explícita. Mudanças nos cadastros, responsáveis, turno, matrícula, conferência documental, identidade ou preferências de impressão invalidam a aprovação. A emissão cria o documento oficial com snapshot e arquivo preservados; o resultado privado oferece um link para baixar os mesmos bytes após a verificação de integridade nativa. A repetição da mesma operação retorna o recibo existente e não gera outra via. Outro usuário ou contexto não acessa esse arquivo privado.

Os horários de entrada e saída também passam pelo catálogo tipado de turnos. A prévia de correção mantém os horários existentes quando o operador altera somente o nome, acompanhando o comportamento nativo.

Esta ação de negócio é registrada no catálogo nativo do PIGE360 e usa o SDK já instalado; não altera o motor compartilhado nem exige uma versão nova do Core. `backend/tests/test_assistant_enrollment_form.py` contém 15 cenários locais com dados fictícios, incluindo a virada do dia no fuso da Bahia; junto à regressão de `test_assistant_operator.py`, foram aprovados 27 testes em SQLite. Essa prova não substitui a homologação do provedor de IA nem os testes PostgreSQL/HTTP do CI da revisão publicada.

## Backup e limites operacionais

O backup nativo PostgreSQL inclui `assistant-state.zip` quando há estado. A restauração offline valida os arquivos antes de restaurar o banco, preserva o diretório privado anterior e instala o estado recuperado. Propostas não retomam sozinhas; sessões são removidas da cópia e acompanhamentos são pausados. Banco, originais e chave devem vir do mesmo ponto de recuperação. Não duplicar esse estado para criar outra instalação simultânea.

Atualizações usam o pacote versionado do host, com backup prévio. Rollback exige parar host/workers e restaurar o ponto consistente com a imagem anterior fixada. O pacote offline, falhas intermediárias de restauração, atualização/rollback e múltiplas réplicas ainda não estão homologados nesta revisão. Não se afirma suporte a múltiplas réplicas pela existência de leases locais.

Avisos são privados, limitados a consultas, com fuso, frequência, deduplicação, pausa, silenciamento e encerramento. Não autorizam reparo. Canais externos, retenção automática e monitoramento independente da sessão ainda faltam. Excluir conversa remove conteúdo e originais privados; registros oficiais/recibos nativos seguem a política da aplicação.

## Evidências anteriores e dependências

- 1.115 testes da suíte ampla passaram; um teste de assinatura falhou por `socksio` ausente no ambiente local e passou após instalar essa dependência de teste. Quatro testes de concorrência exigem PostgreSQL real e não rodaram localmente.
- PostgreSQL no CI da revisão `0edae6c`: [1.122 testes aprovados](https://github.com/wkarts/PIGE360-self/actions/runs/46925027509/job/143617480963), incluindo o operador integrado. As correções posteriores precisam do CI dos seus próprios commits.
- 9 cenários do operador e 12 testes de operador/perfis aprovados localmente após a revisão de unidade/ano.
- 39 testes direcionados de assistentes v1/v2, portal docente e regressões de backup aprovados; 18 testes adicionais de escopo/agente/portal aprovados após ajustes.
- 290 testes de políticas CI aprovados, um não aplicável à plataforma; build, typecheck e `scripts/ci/validate.py` aprovados. Chromium e Docker dependem dos resultados do CI de cada commit; os testes locais não substituem essas evidências.
- `scripts/e2e-assistant-embedded.py` executa pacote nativo, anexos/OCR, desktop/celular, ausência de efeitos antes da aprovação e uso manual com estado do Core indisponível, produzindo evidências por commit no CI.

Ordem proposta: [Core #3](https://github.com/wkarts/ARGWS-Assistant-CORE/pull/3) → atualização dos hosts nesta #148 e PR coordenada do Escriture. [CI da revisão anterior do Core aprovado](https://github.com/wkarts/ARGWS-Assistant-CORE/actions/runs/46925709377), com regressão de carregamento do painel. A revisão fixada atual acrescenta a validação de argumentos antes de consultas nativas e tem 38 testes locais aprovados. O Core foi promovido para main e sua release publicada com autorização. Esta revisão do hospedeiro não realiza deploy, cobrança, envio externo ou transmissão nem usa dados reais.

## Revisão de conversa por API — 2026-12-02

Core 0.4.0: 71 testes e smoke HTTP; [publicação estável aprovada](https://github.com/wkarts/ARGWS-Assistant-CORE/actions/runs/46994071816), incluindo Chromium desktop/móvel, Docker e promoção do mesmo digest para `0.4.0`, `main` e `latest`. O hospedeiro fixa o digest da [release 0.4.0](https://github.com/wkarts/ARGWS-Assistant-CORE/releases/tag/0.4.0), não um alias móvel. O SDK publicado tem SHA-256 `6ee756680467d7f9299bc5ef0fd3f24d0e05af7582a58e2ce2d12e3e98d96763`, conferido com `SHA256SUMS`, e revisão igual à imagem. Protocolo da API controlado nos testes, sem consumo pago.

O pacote inclui o mesmo SHA/digest nos dois sistemas. `qa_assistant_package.py` valida serviço retirado do Compose normal, duas instalações, HMAC, indisponibilidade, recarga offline e persistência. O resultado desse teste no host depende de acesso de leitura ao pacote GHCR e deve ser conferido no CI deste commit. A release estável substitui a referência candidata que falhava com `manifest unknown`. Quando o pacote for privado, autorize o repositório consumidor no pacote ou configure o segredo `CORE_PACKAGES_TOKEN` com leitura. Não coloque esse token no produto.

As matrizes nativas continuam parciais. A revisão melhora a conversa e a distribuição; não transforma módulos faltantes em operações comprovadas. O backup nativo cobre estado do host; os volumes OCI precisam de cópia consistente própria, conforme IA-API.md. O Core foi integrado e publicado; não houve deploy da aplicação.
