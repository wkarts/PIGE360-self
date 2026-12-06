# Parâmetros e uso do assistente

## Administração

A configuração fica em **Administração do sistema → Assistente · IA**. Somente um usuário com perfil `admin` e permissão nativa `integrations.manage` pode abrir essa área, consultar modelos ou salvar parâmetros. A API valida a autorização em cada chamada, inclusive quando o endereço é acessado diretamente.

O chat flutuante atende os usuários autorizados nos seus contextos. Ele não oferece atalho para alterar parâmetros. A chave configurada nunca é devolvida pela API nem apresentada ao operador.

## Modelo e conexão

O administrador seleciona o modelo no catálogo retornado pela conexão configurada. A interface usa nomes neutros para o assistente e mantém o provedor como detalhe da integração. Os parâmetros de execução ficam no sistema; a conversa utiliza a seleção salva pelo administrador.

## Respostas e arquivos

O assistente prioriza o pedido e a execução das operações nativas disponíveis. A documentação serve para esclarecer regras internamente; referências só entram na resposta quando solicitadas.

Resultados são apresentados em texto, resumos e tabelas legíveis. A interface não despeja JSON, hashes ou caminhos internos. Operações sem resultados informam a ausência; falhas não são apresentadas como sucesso. Aprovações de alterações mantêm os dados necessários para revisão.

Os relatórios nativos de alunos em CSV, alunos da turma em PDF e comprovantes de protocolo em PDF geram arquivos privados na conversa. Cada download revalida usuário, escola, contexto, operação e permissões. Relatórios que não suportam unidade ou ano específico recusam esse recorte, em vez de gerar silenciosamente um arquivo mais abrangente.

O arquivo pronto pode ser baixado enquanto outra mensagem está em processamento. A ação mostra seu próprio andamento e permite nova tentativa em caso de falha.

## Mensagens, anexos e gravação

Envio, upload, processamento e resposta exibem seu estado na conversa. O histórico usa os identificadores persistidos para recuperar o estado ao reabrir.

A gravação mostra duração e estado. Ao encerrar, a transcrição é preparada para revisão no campo de mensagem; o usuário pode ajustar o texto antes de enviar. As permissões de anexos e a escolha de compartilhar resultados continuam sendo respeitadas.

## Distribuição

O SDK incorporado é o Core **0.8.0**. No Compose online:

```dotenv
ASSISTANT_CORE_IMAGE=ghcr.io/wkarts/argws-assistant-core:latest
```

O Compose usa a variável e consulta a imagem ao atualizar. A aplicação e o serviço Core devem ser atualizados juntos para manter a compatibilidade. O pacote offline e os testes usam o digest validado de `deploy/assistant-image.lock.json`. O GitHub publica os artefatos; a aplicação da atualização no servidor é feita pelo administrador.

## Verificação

A PR valida backend, controle de acesso, downloads privados, frontend compilado, navegação administrativa, Chromium e publicação Docker. Os ensaios usam dados sintéticos e não consomem a API paga para avaliar a redação de respostas.
