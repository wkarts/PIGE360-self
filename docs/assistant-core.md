> O padrão é o [Core incluído no pacote](assistant/ENTREGA.md). Este documento descreve a compatibilidade v1 para instalações que optaram pelo serviço separado.

# Assistant Core no PIGE360 Self

Integração opcional, desativada por padrão e habilitada por escola. O painel do Gestor usa a sessão do PIGE360. O navegador nunca recebe o destino do Core, segredo ou token de serviço. Dados escolares e execução bancária permanecem no PIGE360.

## Recursos

| Ação | Comportamento |
|---|---|
| Resumo | Contagens de matrículas e pendências de documentos conforme as permissões do operador. |
| Simular cobrança | Prévia com valor e vencimento fictícios; não cria cobrança. |
| Criar cobrança | Busca matrícula real, prepara conferência persistente e exige confirmação antes de chamar o serviço bancário nativo. |

A cobrança suporta registro interno e envio ao provedor PIX/boleto conforme a configuração nativa da escola. O contrato respeita os campos nativos de parcelamento, matrícula/admissão/responsável e cartão recorrente; a interface oferece matrícula, parcelas e modalidade. O provedor deve estar previamente configurado no módulo bancário. **Enfileirada** significa aguardando processamento; não comprova emissão bancária. Acompanhamento, falhas e cancelamentos pertencem ao módulo financeiro.

## Provisionar

1. Aplicar `alembic upgrade head` até `0079_merge_assistant_operations`, que concilia as operações do assistente com oficinas e materiais, e proteger a chave já existente `INTEGRATION_ENCRYPTION_KEY`. Não há variável de ambiente nova na aplicação.
2. Provisionar no backend com uma das opções. O segredo é solicitado no terminal; não passá-lo em argumento ou pelo navegador.

   ```sh
   python -m app.assistant_core_admin provision --mode remote --origin https://core.DOMINIO-DA-INSTALACAO --installation-id escola-rede-a
   python -m app.assistant_core_admin provision --mode private --origin http://assistant-core:8000 --installation-id escola-rede-a
   ```

   Remoto: domínio HTTPS público, certificado válido, sem caminho/porta alternativa. DNS misto ou privado é rejeitado; a conexão usa o IP verificado com SNI/TLS do domínio. Privado: alias fixo `assistant-core:8000`, sem porta publicada, em rede isolada e confiável. Sem redirecionamento ou proxy herdado. A política de saída deve permitir apenas o destino aprovado.
3. Configurar no Core 0.2 o mesmo segredo exclusivo de pelo menos 32 bytes, com chave de instalação `escola-rede-a`. Obter os aliases:

   ```sh
   python -m app.assistant_core_admin aliases --school-id UUID_DA_ESCOLA --user-id UUID_DO_OPERADOR
   ```

4. Na política privada do Core, conceder os escopos necessários ao tenant retornado e aos papéis nativos autorizados:

   ```json
   {"pige":{"installations":{"escola-rede-a":{"secret_env":"CORE_HOST_ESCOLA_REDE_A_SECRET","tenants":{"escola-rede-a:ALIAS_RETORNADO":{"admin":["catalog","action:summary","action:charge_preview","action:create_charge"]}}}}}}
   ```

   Copiar exatamente o `tenant` retornado pelo comando; o exemplo é estrutural. O Core exige estado persistente (`CORE_STATE_FILE`) para liberar escrita. A política legada sem `--installation-id` continua compatível com uma instalação por emissor; manter sua política antiga até migrar as duas pontas. Cada instalação nova deve ter chave própria. Trocar destino/modalidade/identificador desativa adesões para nova revisão administrativa.
5. Gestor → **Integrações → Assistant Core → Habilitar nesta escola** → **Consultar ações liberadas**. O avatar aparece conforme adesão e acesso.

A configuração criptografada fica no banco. O botão administrativo muda apenas a adesão. O usuário não informa URL, segredo, tenant, papel ou comando livre na interface.

## Conferir e confirmar

1. Buscar matrícula; informar descrição, valor, vencimento, parcelas e modalidade.
2. **Avançar para conferência** prepara operação persistente sem efeito financeiro. Conferir responsável, valor total e dados da cobrança.
3. **Confirmar cobrança** obtém nova autorização específica do Core e verifica sessão, papel, vínculo com escola, adesão e permissões locais `banking.read/write`.
4. O PIGE360 bloqueia a operação, verifica expiração de 15 minutos e hash dos dados/cadastro/configuração, e chama o mesmo `banking.create_charges` do financeiro. Cobrança, resultado, auditoria e fila transacional são gravados juntos; uma falha reverte tudo.
5. Repetir a confirmação devolve o recibo persistido. Alterar responsável, configuração, escola, sessão, permissão ou dados exige nova prévia. Cancelar prévia pendente funciona com o Core indisponível; uma operação confirmada segue o fluxo nativo do financeiro.

O Core recebe apenas aliases pseudonimizados, perfil, escopo, validade e nonce no JWT HS256, com corpo vazio na autorização. Não recebe nomes, CPF, matrícula, valores, documentos ou payload de cobrança. Endpoints fixos: `/v1/contracts` e `/v1/authorizations/pige/{ação}`. O `kid` identifica a instalação centralizada e os aliases carregam seu prefixo.

## Rotas e manutenção

Sob `/api/v1/schools/{school_id}/assistant`:

- `GET /settings`, `PUT /settings`, `GET /catalog`;
- `POST /summary`, `POST /charge-preview`;
- `POST /operations/create-charge/preview` com `ChargeInput` nativo e `client_key`;
- `GET /operations/{id}`;
- `POST /operations/{id}/confirm` com `confirm: true` e `preview_hash`;
- `POST /operations/{id}/cancel`.

Rotas autenticadas, protegidas por CSRF nas mutações e sem cache. Operações pertencem à escola, usuário e sessão que as preparou. Resultado confirmado permanece consultável nessa sessão. O financeiro nativo mantém o histórico da cobrança nas sessões futuras.

Testes: `backend/tests/test_assistant_core.py`, `test_assistant_operations.py`, serviço bancário nativo e `scripts/e2e-assistant-core.py`. A CI usa PostgreSQL e Chromium, checkout do Core fixado por SHA e runtime separado. O script permite `--http-only` para APIs sem navegador; a CI executa o fluxo completo. `PIGE_TEST_CORE_CHECKOUT` e `ASSISTANT_TEST_CORE_PYTHON` pertencem apenas ao script de teste.

Para desativar: desligar adesão por escola e revogar instalação no Core. Para remover configuração: `python -m app.assistant_core_admin deprovision`; preservar backups e histórico. O downgrade da migration de operações é bloqueado enquanto houver registros; não apagar auditoria ou cobranças para fazer rollback. Nenhum deploy ou envio bancário real é executado pelos testes.
