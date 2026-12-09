<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/branding/pige360/symbol.png" width="84" height="84">
  <img src="frontend/public/branding/pige360/logo-horizontal.png" alt="PIGE360 — School Platform" width="320" height="96">
</picture>

# PIGE360 Self

O PIGE360 Self é uma aplicação web de gestão escolar instalada na infraestrutura da instituição. A secretaria acompanha o aluno da inscrição à matrícula, o professor registra o trabalho da turma no Diário e a família consulta os resultados publicados. A escola também administra seus documentos, canais de comunicação e site institucional.

**[Instalar ou atualizar o PIGE360 Self](instalacao.md)** · [Última versão estável e notas da release](https://github.com/wkarts/PIGE360-self/releases/latest) · [Manual da Secretaria](docs/MANUAL-SECRETARIA.md) · [Financeiro, materiais e almoxarifado](docs/FINANCEIRO-MATERIAIS.md)

## Por onde começar

| Quero… | Onde começar |
| --- | --- |
| Preparar a escola para o ano letivo | Cadastre a instituição e as unidades. Em Estrutura acadêmica, confira ano, séries, turnos e turmas. [Operações escolares](docs/operacoes-escolares-recuperacao.md) |
| Organizar as pessoas da comunidade escolar | Use o Cadastro único para atribuir vários tipos à mesma pessoa. Gerencie o login e as permissões em Usuários e acessos. [Cadastros](docs/CADASTROS-E-MODAIS.md) · [Perfis e acesso](docs/ACESSO-CADASTRO-2FA.md) |
| Abrir inscrições | Em Inscrições online, publique um processo com período e ofertas. Use o link gerado pelo gestor. A secretaria confere documentos, vínculos e disponibilidade antes de efetivar a matrícula. [Matrícula online](docs/MATRICULA-ONLINE.md) |
| Preparar contratos para assinatura | Configure o modelo, confira a via vigente e acompanhe as assinaturas exigidas pela escola. [Contratos e assinaturas](docs/ASSINATURAS-CONTRATOS.md) · [Certificados](docs/CERTIFICADOS-FISCAIS-E-AVISOS.md) |
| Registrar aulas e consultar o boletim | No Diário, o professor registra aulas, frequência e avaliações das suas turmas. A família consulta no portal os resultados publicados para os alunos vinculados. [Diário Escolar](docs/DIARIO-ESCOLAR-DIGITAL-BAHIA.md) · [Portal da família](docs/portal-familia-layout.md) |
| Publicar o site ou divulgar uma notícia | Em Publicidade, configure a identidade, escolha o modelo, revise o rascunho na prévia e publique. Em Notícias e eventos, confira o público e o período de exibição. [Site da escola](docs/guias-e-site-escolar.md) |
| Trazer cadastros de um sistema anterior | A importação seletiva permite revisar a prévia e escolher o que aplicar. [Portabilidade de dados](docs/PORTABILIDADE-DE-DADOS.md) |

## Mensagens, cobranças e declarações

O sistema oferece e-mail institucional, notificações e conexão com WhatsApp. Para a pré-matrícula que exige verificação de contato, teste o recebimento do código pelo canal configurado antes de divulgar o processo. [E-mail integrado](docs/EMAIL-INTEGRADO.md) · [Mailcow](docs/MAILCOW.md) · [Instâncias Connect API](docs/CONNECT-API-INSTANCIAS.md)

O financeiro distingue cobranças manuais das cobranças Asaas por Pix e boleto. Uma solicitação encaminhada à ponte de integração tem acompanhamento próprio. Para confirmar pagamento ou efetivar matrícula, valem os estados e as regras do financeiro. [Integrações](docs/INTEGRACOES.md) · [Capacidades da ponte financeira](docs/INTEGRACAO-CRM.md)

O Educacenso trabalha com arquivos. A exportação oficial depende de leiaute do Inep validado para o ano e a etapa. Enquanto faltar essa validação, use os recursos de treinamento. Antes de uma declaração, confira o efeito de substituição sobre os dados já declarados. [Implementação dos leiautes](backend/app/educacenso_codec.py)

## Agente integrado

Em **Administração do sistema → Assistente · IA**, exclusivamente o administrador informa a chave da API e seleciona os modelos de conversa e transcrição em listas consultadas com essa credencial. A lista tem busca e atualização; salvar aplica a escolha. Cada modelo precisa suportar a tarefa escolhida, e o agente não troca a seleção silenciosamente.

- Configuração exclusiva do administrador, na área de Sistema e protegida também na API. O chat não oferece parâmetros nem atalho de configuração.
- Respostas voltadas ao resultado, sem citações automáticas de manuais nem objetos JSON. Dados nativos aparecem em resumos e tabelas; ausência de registros é explícita.
- Arquivos prontos exibem nome, formato, tamanho e botão de download, inclusive durante o envio de outra mensagem. Falha no download permite nova tentativa.
- Interface neutra, sem marca do fornecedor, com indicação do modelo usado.
- Mensagem visível imediatamente, estados e tempo de envio, resposta acompanhada com o chat aberto.
- Anexos com progresso real da transferência, confirmação e erro; originais mantidos na aplicação.
- Gravação com estado e duração. Concluir inicia a transcrição automaticamente e acrescenta o texto ao rascunho; o usuário revisa e envia. Cancelar descarta a captura.
- Sessão, instituição, unidade, ano letivo, permissões e confirmações dos serviços nativos são preservados. Compartilhar resultados e análises exige autorização.

O motor usa uma interface de adaptação de provedores; somente o adaptador documentado está implementado. Neutralidade visual não garante compatibilidade com qualquer API. [Parâmetros, tempo real, validação e limites](docs/assistant/PARAMETROS-E-TEMPO-REAL.md).

O agente pode gerar os arquivos nativos de alunos (CSV), alunos por turma (PDF) e comprovante de protocolo (PDF), conforme `reports.read`. O arquivo permanece privado ao usuário e contexto; sua obtenção revalida as permissões e os filtros. Pedidos de recortes não suportados são recusados, sem gerar um relatório mais amplo silenciosamente.

### Atualização coordenada

A ordem de entrega é **Core primeiro → integração no Escritura/PIGE360 → publicação → atualização da instalação**. Atualize os READMEs dos três projetos junto com cada mudança. O [manifesto](deploy/assistant-image.lock.json) mantém SDK, revisão e digest de referência para a validação e o pacote offline.

A imagem do agente é configurada no `.env`, como as outras dependências, tanto em desenvolvimento quanto em produção:

```dotenv
ASSISTANT_CORE_IMAGE=ghcr.io/wkarts/argws-assistant-core:latest
```

O serviço usa `image: ${ASSISTANT_CORE_IMAGE:-ghcr.io/wkarts/argws-assistant-core:latest}` e `pull_policy: always`. Toda release estável do Core publica `latest`; atualizar a stack consulta o registro. Para fixar uma versão ou digest, altere somente essa variável. A interface acompanha o SDK da aplicação e a integração informa incompatibilidade de versões; atualize aplicação e agente em conjunto.

**Stacks antigas:** substitua uma vez o digest literal em `services.assistant-core.image` pela expressão acima, configure `pull_policy: always` e acrescente a variável ao `.env`. Preserve nome do projeto, credenciais e volumes. Depois use Atualizar/Implantar no Dockge ou execute no diretório da stack:

```sh
docker compose pull app assistant-core
docker compose up -d app assistant-core
```

Recarregue o navegador e confira o modelo, envio, anexos e gravação. Reiniciar um contêiner não baixa uma imagem nova. A publicação no GitHub não atualiza automaticamente a instalação. Consulte o [procedimento completo de atualização](instalacao.md), incluindo os demais serviços da stack.

## Como a aplicação está organizada

A interface Vue 3 com TypeScript atende ao navegador e à PWA. A API FastAPI usa PostgreSQL. O armazenamento de fotos e anexos pode ser local ou privado em S3/MinIO. Os workers processam documentos e integrações em segundo plano. O gestor, o site público e os portais têm públicos distintos. O guia de instalação mostra quais serviços e domínios configurar para a release escolhida. A especificação da API em execução fica em `/api/v1/openapi.json`. [Arquitetura](docs/ARQUITETURA-MODULAR-UNIFICADA.md) · [Referência de API do repositório](docs/openapi.json) · [Instalação](instalacao.md)

## Guias de consulta

- **Secretaria e direção.** Para conferir documentos, emitir relatórios e preparar o próximo ano, consulte o [manual de operação](docs/MANUAL-SECRETARIA.md) e o [guia de leitura assistida de documentos](docs/OCR-E-CONSULTAS-CADASTRAIS.md).
- **Atividades Complementares.** A Secretaria organiza oficinas, turmas e ofertas. Em **Inscrições online**, escolha o processo de matrícula escolar ou a campanha de atividades. A família acompanha a inscrição e o instrutor registra a chamada no próprio portal. [Guia de operação](docs/ATIVIDADES-COMPLEMENTARES.md)
- **Administração.** Para configurar ferramentas administrativas, identidade institucional e acesso em duas etapas, consulte [Administração do sistema](docs/ADMINISTRACAO-DO-SISTEMA.md), [identidade visual](docs/IFRAME-WHITELABEL-PERFIL.md) e [contas e 2FA](docs/ACESSO-CADASTRO-2FA.md).
- **Saúde da instalação.** Em Administração → Diagnóstico, consulte o estado do OCR, dos serviços e das filas da escola. O [guia de operação](docs/ADMINISTRACAO-DO-SISTEMA.md#monitoramento-da-stack-e-do-ocr) explica como incluir as sondas do Docker.
- **Atendimento.** Se o site ou um portal não abrir, comece pelo domínio afetado, registre o código de atendimento exibido e siga o [roteiro de diagnóstico](docs/site-portal-incident.md).

## Qual versão estou consultando?

A [última release estável](https://github.com/wkarts/PIGE360-self/releases/latest) identifica a versão publicada. Na instalação, a rota `/health/live` do gestor informa a versão em execução. Para consultar o manual correspondente, selecione essa tag no GitHub. A documentação de `develop` acompanha o código em validação e pode descrever recursos que ainda aguardam release. [Histórico de releases](https://github.com/wkarts/PIGE360-self/releases) · [Fluxo GitHub e GHCR](docs/ci-cd/FLUXO-GITHUB-GHCR.md)

## Primeiro dia de homologação

Uma sugestão de aceite é percorrer a escola com três contas fictícias. A secretaria prepara uma turma e efetiva uma matrícula. O professor registra e publica um resultado. O responsável entra no portal e confere se vê o aluno vinculado e o mesmo período publicado. Esse percurso verifica configuração, permissões e publicação antes de convidar as famílias. [Roteiro de treinamento](docs/TREINAMENTO-NAVEGANTES.md)

Para quem desenvolve ou mantém a instalação, os testes da API ficam em [backend/tests](backend/tests), as regressões da interface em [frontend/tests](frontend/tests) e a sequência executada nas PRs em [validação contínua](.github/workflows/ci.yml).

O assistente apresenta consultas em tabelas, oferece o download nos cartões dos relatórios e distingue propostas aguardando aprovação de operações concluídas. O formulário de administração da IA permanece em Sistema. Os resultados respeitam o portal, a escola, a unidade e o período selecionados.

Contratos emitidos e inscrições online encerradas podem ser reabertos para corrigir erros humanos. A interface e o assistente usam as mesmas operações, preservando matrícula, cobranças, documentos e assinaturas anteriores. Consulte [reabertura de contratos](docs/MODELOS-CONTRATUAIS.md#reabertura-para-correção) e [inscrição online](docs/MATRICULA-ONLINE.md).

A [ficha de matrícula completa](docs/FICHA-MATRICULA.md) reúne identificação, família, saúde, autorizações e dados escolares, com coleta no cadastro e na inscrição online, horários por turno, declarações da escola e emissão pelo assistente integrado.
