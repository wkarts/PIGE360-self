# Assistente integrado — revisão para develop

Esta revisão **não é a conclusão integral do escopo acordado**. A [matriz por operação](native-inventory.md) e o [JSON verificável](native-inventory.json) relacionam o produto por rota nativa, permissão, risco, consulta/prévia/execução, confirmação, reversão e evidência. Testes de telas manuais e a existência de APIs não contam como cobertura do agente.

## Distribuição e identidade

O Core 0.3.0/contrato 2.0 é incluído em `backend/app/_assistant_vendor`, commit `82a95072150ebab5b1f97900793048f252284f56`, SHA-256 agregado `54a81e309c9e7e4e62dd536fe023be3f8c4a35840fd3a24f9fc613253e70343d`. O Escriture distribui os mesmos arquivos. O Dockerfile já copia o backend e a interface no pacote. Use o instalador e Compose normais: não há servidor central do Core, instalação avulsa, porta adicional ou download de código/modelo na inicialização. Nenhuma variável nova foi adicionada à aplicação.

O estado privado fica no volume nativo ao lado de `documents`, em `assistant/`; cada instalação gera identidade e chave próprias. O backend deriva usuário, escola e portal da sessão nativa e valida unidade/ano selecionados. O catálogo não concede permissões. O JWT nativo é cifrado no binding privado da fila; expiração/revogação impede execução e monitoramento até nova autenticação. Credenciais e documentos não vão para provedores externos.

Gestor, Portal do Professor e Portal da Família carregam o mesmo painel responsivo, com transporte autenticado de cada superfície. O proxy dos portais admite apenas caminhos/métodos do SDK, mantém CSRF e encaminha contexto; permissões continuam sendo verificadas no backend. Instalações com a integração v1 explicitamente configurada mantêm seu painel legado. O padrão novo é integrado.

## Cenários e cobertura

`backend/tests/test_assistant_operator.py` envia PDF textual fictício pela conversa, executa o OCR nativo, apresenta os dados para revisão e cria/corrige o aluno pelos handlers nativos. O cadastro aparece no Gestor e, após vínculo nativo explícito de responsável, no recorte do portal da família. Isso não compartilha a conversa privada do operador. Outro usuário da mesma escola não acessa mensagens, resultados, anexos ou avisos; perfil financeiro não ganha direito de criar aluno.

As 32 operações tipadas incluem Cadastro Único (pessoa/aluno/professor/colaborador), seis cadastros da estrutura acadêmica, matrícula em rascunho/consulta, contexto familiar e agenda docente. Há provas de criação/correção, versões concorrentes, permissões, reenvio sem duplicidade e filtros por unidade/ano. A ficha individual também confere a matrícula no recorte e limita os vínculos devolvidos; a consulta manual sem filtros mantém seu conteúdo completo. Matrícula não efetiva, assina contrato, cobra ou transmite implicitamente. Consultas dos portais respeitam os vínculos nativos e abrangem a instituição autorizada; recortes adicionais não suportados são recusados.

Faltam ferramentas e provas por módulo para contratos/assinatura, pré-matrículas completas, Diário/notas/presenças/boletins, oficinas, financeiro/ARGWS-CRM-Finance, materiais, protocolos, comunicação, Educacenso, administração e outras operações listadas. As rotinas manuais permanecem disponíveis. O catálogo parcial não é apresentado como cobertura integral. O perfil local sugere ferramentas por regras; não é modelo de linguagem geral. A prova de OCR usa PDF textual; OCR de imagens/digitalizações continua dependendo do worker/ferramentas nativas e exige sua homologação pelo agente.

## Backup e limites operacionais

O backup nativo PostgreSQL inclui `assistant-state.zip` quando há estado. A restauração offline valida os arquivos antes de restaurar o banco, preserva o diretório privado anterior e instala o estado recuperado. Propostas não retomam sozinhas; sessões são removidas da cópia e acompanhamentos são pausados. Banco, originais e chave devem vir do mesmo ponto de recuperação. Não duplicar esse estado para criar outra instalação simultânea.

Atualizações usam o pacote versionado do host, com backup prévio. Rollback exige parar host/workers e restaurar o ponto consistente com a imagem anterior fixada. O pacote offline, falhas intermediárias de restauração, atualização/rollback e múltiplas réplicas ainda não estão homologados nesta revisão. Não se afirma suporte a múltiplas réplicas pela existência de leases locais.

Avisos são privados, limitados a consultas, com fuso, frequência, deduplicação, pausa, silenciamento e encerramento. Não autorizam reparo. Canais externos, retenção automática e monitoramento independente da sessão ainda faltam. Excluir conversa remove conteúdo e originais privados; registros oficiais/recibos nativos seguem a política da aplicação.

## Validação e dependências

- 1.115 testes da suíte ampla passaram; um teste de assinatura falhou por `socksio` ausente no ambiente local e passou após instalar essa dependência de teste. Quatro testes de concorrência exigem PostgreSQL real e não rodaram localmente.
- PostgreSQL no CI da revisão `0edae6c`: [1.122 testes aprovados](https://github.com/wkarts/PIGE360-self/actions/runs/46925027509/job/143617480963), incluindo o operador integrado. As correções posteriores precisam do CI dos seus próprios commits.
- 9 cenários do operador e 12 testes de operador/perfis aprovados localmente após a revisão de unidade/ano.
- 39 testes direcionados de assistentes v1/v2, portal docente e regressões de backup aprovados; 18 testes adicionais de escopo/agente/portal aprovados após ajustes.
- 290 testes de políticas CI aprovados, um não aplicável à plataforma; build, typecheck e `scripts/ci/validate.py` aprovados. Chromium e Docker dependem dos resultados do CI de cada commit; os testes locais não substituem essas evidências.
- `scripts/e2e-assistant-embedded.py` executa pacote nativo, anexos/OCR, desktop/celular, ausência de efeitos antes da aprovação e uso manual com estado do Core indisponível, produzindo evidências por commit no CI.

Ordem proposta: [Core #2](https://github.com/wkarts/ARGWS-Assistant-CORE/pull/2) → atualização dos hosts nesta #148 e PR coordenada do Escriture. [CI da revisão anterior do Core aprovado](https://github.com/wkarts/ARGWS-Assistant-CORE/actions/runs/46925709377), com regressão de carregamento do painel. A revisão fixada atual acrescenta a validação de argumentos antes de consultas nativas e tem 38 testes locais aprovados. Nenhum merge, deploy, dado real, cobrança, envio externo ou transmissão foi autorizado ou executado nesta entrega.
