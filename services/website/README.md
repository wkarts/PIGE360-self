# Serviço do site institucional

O serviço atende o domínio recebido pelo reverse proxy e carrega somente a publicação pública daquela escola. Cadastre a origem HTTPS do site em **Gestão → Comunidade → Site institucional**, com a unidade escolar correta selecionada no sistema. `public_url` deve conter apenas a origem, por exemplo `https://escola.exemplo.com.br`; caminhos, parâmetros e fragmentos não são aceitos. A API impede publicar o mesmo domínio em duas escolas ativas.

O serviço sempre envia o `Host` recebido à API e tenta resolver a escola pela origem configurada. Domínio desconhecido recebe 404; conflito de configuração recebe 409. A seleção não escolhe uma escola arbitrariamente. `WEBSITE_SCHOOL_ID` continua disponível como fallback legado para uma instalação de escola única, usado somente se o Host não tiver publicação associada. Assim um ID antigo não sobrepõe o domínio correto; após validar a origem, deixe a variável vazia para tornar a configuração explícita.

`WEBSITE_INTERNAL_TOKEN` é opcional para compatibilidade. Quando configurado, o site usa a rota interna autenticada; mantenha o valor correspondente no app e no serviço, sem expô-lo ao navegador. A seleção por domínio retorna apenas conteúdo já publicado como público.

`/health/live` confirma que o processo está ativo. `/health/ready` confirma que a API e o banco passaram pela readiness do app; ela não confirma que exista uma publicação para o domínio atual. Falhas do site incluem um código de atendimento. Os logs registram categoria, status HTTP do upstream, rota lógica, código de atendimento e impressão digital do Host, sem guardar o Host completo, corpo da API ou tokens.

## Transição de instalação legada

1. Pelo sistema, confirme qual unidade controla o domínio e publique nela a origem HTTPS exata.
2. Em implantação autorizada, deixe `WEBSITE_SCHOOL_ID` vazio e atualize somente a imagem/serviço `website`, preservando o projeto Compose, volumes, demais variáveis e segredos.
3. Valide o domínio, um domínio desconhecido (404), `/health/ready` e o portal; mantenha a configuração anterior para rollback.

A resolução por domínio usa a configuração existente por escola e não requer migração adicional de banco. Nenhum dado de produção é movido ou recriado nessa transição.

## Agendamento de visitas

Para usar a agenda, atualize o aplicativo, aplique a migração `0082_website_visits` e atualize o serviço do site. O destino `/site/agendar-visita` apresenta os horários liberados pela escola no fuso de Brasília. Sem horários, a página mostra os contatos disponíveis da secretaria. O responsável informa a etapa de interesse, nome, e-mail e WhatsApp e autoriza o contato. A solicitação entra pendente na escola. A confirmação é feita pela equipe.

Essa página requer que o proxy preserve o `Host` público cadastrado com HTTPS e a origem do formulário. O serviço aceita somente o formulário HTML de mesma origem e encaminha os campos autorizados à API de visitas. Quando há uma chave interna configurada, envia também o IP da conexão direta com o serviço. Se houver um proxy reverso, esse será o IP do proxy. Não repassa cookies, credenciais do navegador ou cabeçalhos de encaminhamento do visitante.

A agenda nunca escolhe a escola pelo identificador legado. As páginas institucionais antigas continuam com sua regra anterior, inclusive publicações existentes em `/agendar-visita`. A política de envio de formulários fica liberada somente na página de visita com horários e apenas para a mesma origem.

## Marketing e métricas

Atualize também a imagem do serviço **website**. No Gestor, abra **Site institucional → Marketing e métricas** e informe somente os identificadores públicos que pretende usar. Verifique o domínio HTTPS da escola e publique a revisão. O serviço só habilita a integração ao resolver a publicação por domínio próprio, separado do Gestor e dos portais. Rascunhos, prévias, formulários, mensagens de erro e o acesso legado por identificador de escola ficam fora da medição.

| Configuração | Comportamento no site publicado |
| --- | --- |
| Verificações Google e Meta | Inserem os tokens nas metatags de verificação, sem carregar scripts de terceiros. |
| Google Analytics 4 | Registra a visualização e o evento `generate_lead` após uma solicitação de visita recebida. |
| Google Ads | Usa o identificador `AW-…`. Para contabilizar o pedido de visita, informe também o rótulo da ação de conversão. |
| Google Tag Manager | Carrega o contêiner informado e usa a camada de dados para os eventos. Revise as tags do contêiner para evitar duplicar a configuração direta. |
| Meta Pixel | Registra `PageView` e `Lead`. A configuração automática do pixel fica desabilitada. |
| Política de privacidade | Adiciona o link HTTPS ao rodapé e ao aviso, quando houver rastreadores. |

O visitante pode aceitar ou recusar. **Preferências de cookies** no rodapé permite mudar a decisão. O navegador guarda a escolha localmente por escola e configuração. Quando o armazenamento fica indisponível, um aceite só vale para a página aberta. Revogar recarrega a página para descarregar as tags. Isso interrompe novos carregamentos e não apaga informações já enviadas aos provedores.

O formulário de visita usa uma autorização independente para a escola entrar em contato. O evento de conversão exige um aceite anterior para métricas e uma resposta de sucesso HTTP 201. Mede a solicitação recebida, ainda pendente de confirmação pela secretaria. A integração não envia campos do formulário. Use códigos de campanha sem dados pessoais. A página mantém apenas parâmetros UTM e identificadores de clique reconhecidos e validados ao ativar as tags.

A política de segurança limita os provedores, sem habilitar JavaScript personalizado do editor, scripts inline sem nonce ou avaliação dinâmica de código. Use um contêiner GTM de confiança e confira os destinos e acionadores publicados nele. Tags que dependam de outros domínios ou de execução dinâmica podem ser bloqueadas. O ensaio local `python scripts/e2e-site-consent.py --evidencias ci-evidence/site-consent` intercepta os pedidos para terceiros e verifica a fila de eventos com uma escola fictícia.
