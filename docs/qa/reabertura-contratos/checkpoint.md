# Reabertura de contratos e inscrições

Data: 09/12/2026. Origem: develop `bbc7bde3ef929ae07f948c7bb60d2d058d2951fc`.
Branch: `feature/reabertura-contratos-inscricoes-ia`. PR: https://github.com/wkarts/PIGE360-self/pull/182.

## Comportamento entregue

Reabertura com motivo, rascunho retomável e emissão de via corrigida. O mesmo CTR e a mesma revisão do modelo são preservados, sem alterar outros alunos. PDFs e assinaturas anteriores continuam vinculados ao histórico. Inscrição efetivada pode entrar em correção sem gerar nova matrícula, cobrança ou comprovante. Inscrições indeferidas/desistidas voltam para ajustes. O assistente integrado utiliza os mesmos serviços, com permissões, escopo e aprovação das escritas.

## Evidências locais

- Python 3.13, suíte completa: **1.156 aprovados, 4 ignorados, 9 subtestes aprovados**, em 286,79 s. Os quatro testes ignorados exigem PostgreSQL real para concorrência.
- CI por unittest: **292 aprovados, 1 ignorado**, sem falha. Docker Compose não está disponível localmente.
- `python scripts/ci/validate.py`, typecheck e build frontend aprovados. Build `1f2f3c72eb0217b1`.
- Migração com dados anteriores: 4 testes aprovados; upgrade preserva registros/arquivos/assinaturas e downgrade recusa perder correções já utilizadas.
- Chromium real, HTTP e banco temporário: inscrições encerradas reabertas pela interface; contrato online corrigido até a terceira via, PDF com novo valor e matrícula preservada. Sem erro JavaScript/HTTP 500 e sem overflow em 1440/390/320 px.
- Os testes de assinatura utilizam certificados e documentos sintéticos. Integração com provedores externos reais, credenciais da escola e ambiente de produção não foi executada.

`result.json` e capturas registram o teste de navegador. `hashes.json` identifica os arquivos centrais avaliados. Os checks remotos do commit final, incluindo Docker/PostgreSQL, ficam associados à PR.

## Migração e reversão

`0080_contract_reopening` parte da revisão0079 e inicia vias existentes em1. A nova unicidade permite ciclos sucessivos por matrícula/modelo. Não há variável de ambiente nem dependência nova na aplicação.

Use o processo normal de atualização com backup de banco e arquivos. O downgrade é aceito apenas antes de usar a correção. Após uso, a reversão precisa preservar as novas vias e sua ligação com assinaturas; não excluir o histórico para voltar a uma aplicação antiga. Merge, release e deploy não foram executados.
