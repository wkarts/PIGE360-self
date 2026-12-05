# Conversa progressiva e destino das operações

O Assistant Core 0.6.1 mantém o painel móvel e redimensionável. Arraste o cabeçalho, use o canto inferior para redimensionar ou expanda a janela. Alt + setas funciona nos controles de movimento e tamanho. Esc fecha. O botão + recebe anexos; a voz, quando configurada, continua gerando um rascunho revisável.

Mensagens aparecem ao enviar e a resposta é acompanhada progressivamente. É possível digitar a próxima mensagem enquanto a atual chega. Reabrir apenas retoma o acompanhamento; não repete a inferência. Interromper resposta impede próximos passos, preservando as propostas existentes. Gravações continuam exigindo aprovação da versão exata da proposta. Se houver reinício durante uma resposta, ela é marcada como interrompida, sem repetição automática.

No Gestor, o chat recebe os filtros de ano letivo e unidade/turma da tela corrente. Sem recorte, usa Todos. Os nomes aparecem no cabeçalho. O pedido pode escolher explicitamente outro ano ou unidade da mesma instituição em `scope.period`/`scope.unit`, por nome completo ou ID; `all` libera o respectivo filtro. A política de precedência pertence ao Core. O PIGE resolve os cadastros reais e valida acesso, matrículas, permissões e versões nos serviços nativos.

Exemplo: a navegação está em 2026 e o pedido é “consulte os alunos de 2027 da Unidade Centro”. A ferramenta recebe esse destino, a prévia o mostra e a consulta usa os filtros nativos de 2027. Isso não move a conversa privada nem autoriza outra instituição. Mudar a seleção da tela abre a conversa daquele contexto. Links e tarefas do contexto anterior permanecem nele.

Os portais do Professor e da Família usam o mesmo chat e transporte privado. Suas consultas continuam limitadas às atribuições e vínculos nativos. O catálogo atual desses portais não implementa todos os recortes acadêmicos; a consulta de contexto familiar e a agenda não permitem ampliar permissões com um filtro.

O compartilhamento de resultados é uma preferência revogável da conversa quando permitido pela administração. Originais ficam na aplicação. Mudanças de configuração, consentimento ou permissão são revalidadas antes de continuar. Não é treinamento do modelo; os manuais autorizados são empacotados e citados por versão.

## Verificação desta revisão

- `backend/tests/test_assistant_operator.py`: destino explícito por nome, leitura em outro ano, filtro livre, correção nativa aprovada, prévia no destino correto e histórico mantido no contexto original; contexto inexistente recusado.
- `tests/ci/test_portal_webmail.py`: rotas exatas de fila/acompanhamento/cancelamento e preferência privada nos dois portais; configurações administrativas continuam bloqueadas.
- `scripts/e2e-assistant-embedded.py`: três mensagens consecutivas, retomada no celular, janela móvel/redimensionável, upload e OCR nativos, prévia editável e modo manual com Core indisponível.
- Testes do próprio Core: transporte progressivo, reinício sem replay, isolamento e protocolo entre processos.

A inferência nos testes é fixture de protocolo, sem chave real, cobrança ou comunicação externa. Isso comprova a integração e a interface, não a qualidade de um modelo real nem cobertura de todas as operações. A matriz de lacunas continua válida. A versão e o digest distribuídos estão em `deploy/assistant-image.lock.json` e `backend/app/_assistant_vendor/core.lock.json`.
