# Assistant Core no PIGE360 Self

O painel fica **desativado por padrão**. O Gestor mantém as ações como consultas locais tipadas. O navegador usa a sessão do PIGE360 na mesma origem, nunca recebe o URL do Core, o segredo de assinatura ou o token server-to-server e nunca consulta diretamente o Core.

## Provisionar

1. Atualize o PIGE360, aplicando a migration `0077_assistant_core`. Confirme que a chave existente `INTEGRATION_ENCRYPTION_KEY` está configurada e protegida. Não há nova variável de ambiente no PIGE360.
2. No ambiente do backend PIGE360, provisionar com uma destas opções. O segredo é solicitado no terminal, nunca em argumento, arquivo público ou navegador:

   ```sh
   python -m app.assistant_core_admin provision --mode remote --origin https://core.DOMINIO-DA-INSTALACAO
   python -m app.assistant_core_admin provision --mode private --origin http://assistant-core:8000
   ```

   No primeiro caso, use o domínio HTTPS público real, em minúsculas, com certificado válido e sem caminho ou porta alternativa. O backend rejeita IPs não públicos e usa na conexão o IP já verificado, com SNI e validação TLS pelo domínio registrado. DNS de resposta mista é rejeitado. No segundo, a origem é fixa: serviço/alias `assistant-core` na porta interna 8000. Não publique essa porta; use rede privada isolada e confiável. Se a rede privada não for confiável, prefira transporte TLS. Configure a política de egress no ambiente para permitir somente o Core aprovado.
3. Configure o mesmo segredo de assinatura no **Core** para o emissor `pige`, via secret store ou ambiente privado, conforme [contrato do Assistant Core](https://github.com/wkarts/ARGWS-Assistant-CORE). No PIGE o segredo fica criptografado no banco. Use valor exclusivo de pelo menos 32 bytes.
4. Obtenha os identificadores pseudonimizados para o provisionamento, por escola e usuário vinculado:

   ```sh
   python -m app.assistant_core_admin aliases --school-id UUID_DA_ESCOLA --user-id UUID_DO_OPERADOR
   ```

   Registre o `tenant` e os papéis permitidos na configuração privada do Core. Conceda `catalog` e somente as ações necessárias: `action:summary`, `action:charge_preview`. O `subject` pseudonimizado identifica o operador na chamada. A ACL do Core não concede nenhuma permissão que o PIGE360 não tenha.
5. No Gestor da escola ativa: **Integrações → Assistant Core → Habilitar nesta escola**. O avatar é exibido no cabeçalho somente depois do opt-in e conforme o acesso do operador. Clique em **Consultar ações liberadas**.

O botão administrativo apenas muda adesão da escola. URL, segredo e modalidade são definidos no servidor. Alterar origem/modalidade desativa todas as escolas para novo opt-in; rotacionar segredo na mesma origem preserva os pseudônimos e a adesão. Faça a rotação coordenada com o operador do Core.

## Contrato e limites

- Para cada consulta de catálogo e execução de ação, o backend verifica a ACL local e solicita `GET /v1/contracts` com um JWT exclusivo por chamada (HS256, 45 s; emissor `pige`, audiência `assistant-core`, escopo `catalog`, tenant/operador HMAC, perfil local, `iat`, `exp`, `jti`). Credenciais de demonstração não são aceitas no host. Sem proxy, redirecionamentos, retry implícito ou URL vinda do catálogo; resposta tem limite de 64 KiB e erros genéricos.
- O Core retorna descritores `execution: "host"` no contrato 1.0. A operação ocorre no PIGE360; não é feita pelo endpoint executor do Core. O host não envia matrículas, documentos, CPF, nomes, fotos, texto livre, valor ou data de cobrança ao Core. Não carrega avatar, código, HTML ou links remotos. Não há agente autônomo, geração de cobrança real, provedor de IA ou chamada a banco/CRM.
- `summary`: somente contagens de matrículas em rascunho, ativas e suspensas, e pendências documentais apuradas pela mesma lógica do Gestor. Os blocos dependem respectivamente de `enrollments.read` e `documents.read`. A busca documental avisa se a varredura de 5.000 alunos foi limitada.
- `charge_preview`: valor fictício de R$ 0,01 a R$ 100.000,00 e vencimento. Exige `banking.read` e `banking.write`. Retorna `simulated=true` e `external_write=false`; não grava operação nem enfileira ou envia mensagem. Nenhum dado ou identificador de pagador é aceito.
- Endpoints locais por escola: `GET assistant/status`, `PUT assistant/settings` (admin + CSRF e versão), `GET assistant/catalog`, `POST assistant/summary` e `POST assistant/charge-preview` (sessão, escopo e CSRF). Ações sem opt-in, descriptor autorizado ou permissão local falham sem sair do fluxo normal do PIGE.
- A política do Core é consultada novamente em cada ação. Se o serviço ficar indisponível, o painel não gera resposta vazia/sintética nem executa sem autorização. Os módulos nativos de matrícula, pendências e financeiro continuam independentes.

## Validar e reverter

O teste no Gestor usa somente base SQLite descartável e servidor Core em loopback. Em CI, roda com fixture compatível. Para repetir com o Core real em modo isolado, indique o caminho de um checkout local compatível (somente variável do **teste**):

```sh
PIGE_TEST_CORE_CHECKOUT=/caminho/checkout-core python scripts/e2e-assistant-core.py
```

Para rollback operacional desligue no Gestor. Para remover o vínculo local de todas as escolas, execute `python -m app.assistant_core_admin deprovision`, confirme a operação no terminal e revogue o segredo no Core. Nenhum registro escolar é removido. O downgrade de esquema é bloqueado enquanto houver uma instalação provisionada; preserve as configurações/autorização em backup seguro antes de removê-las se precisar de restauração. Desprovisionar elimina a chave dos pseudônimos: um novo provisionamento exigirá novo mapeamento de tenant/grants no Core.
