# Ficha de matrícula completa

Data: 09/12/2026. Continuação da PR #182, branch `feature/reabertura-contratos-inscricoes-ia`, a partir de `7efac88401a88cf479e9bc1b804b6535d5ee1f97`. Base develop: `bbc7bde3ef929ae07f948c7bb60d2d058d2951fc`.

## Entrega

Ficha do aluno, inscrição online e PDF passam a incluir informações familiares, saúde, emergência, deficiências/TEA/altas habilidades, aprendizagem e autorização de imagem. A emissão reúne os responsáveis vinculados, pessoas autorizadas a buscar, dados acadêmicos e horários do turno. Declarações são configuradas pela escola. Não foram incorporados o timbre, os dados ou o documento original da escola ao repositório.

A IA registra `reports.enrollment-form.issue` no adaptador nativo do PIGE360, com prévia, escopo, permissões, aprovação e download privado. Usa o SDK existente; não exige nova release do motor compartilhado. O conhecimento embarcado e o inventário de operações foram atualizados.

## Evidências locais

- Python 3.13: suíte ampla com 1.209 aprovados, quatro testes reservados ao PostgreSQL e nove subtestes aprovados. Uma fixture de migração antiga tentava inserir colunas novas antes do upgrade; foi corrigida para refletir o esquema antigo e o teste afetado passou em execução focal.
- Migração0080→0081, validação dos complementos, atualização parcial e downgrade sem perda: 30 testes focais aprovados. A resposta `false` é preservada como dado informado.
- Ficha PDF: sete cenários, incluindo ambas orientações, snapshot, permissões, campos desconhecidos, escape e conteúdo extenso. Conjunto focal de relatórios: 16 aprovados.
- Inscrição: quatro novos testes e 55 de regressão aprovados. Alunos existentes não são sobrescritos pela declaração online.
- IA: 15 testes novos e 12 de regressão aprovados. A virada do dia da Bahia invalida a aprovação anterior e atualiza data/idade na nova prévia.
- CI local: 293 testes executados com sucesso, um ignorado por ausência do Docker Compose. Validador, typecheck e build aprovados. Build final: `a7d38e010d6a963c`.
- E2E completo de portal/Secretaria: 61 verificações aprovadas, sem erro JavaScript ou falha HTTP. O seletor do quadro principal de revisão foi ajustado para coexistir com o quadro complementar da ficha.
- E2E de atividades aprovado: aguarda abas habilitadas antes do teste de teclado e encerra os recursos de teste mesmo após falha. Uma falha sintética terminou com exit1 em8,8s, preservando a assertion sem deixar o processo preso.
- E2E HTTP/Chromium no build final: portal, edição real no Gestor, aprovação e PDF original/corrigido. `Não declarada` preservado do formulário ao PDF. Reaberturas anteriores também aprovadas. Telas1440/390/320 px sem overflow, erros JavaScript ou HTTP500.
- Exemplos PDF usam somente pessoas e instituições fictícias. Retrato completo: três páginas; paisagem: cinco. Conteúdo extremo testado em seis/onze páginas, sem truncamento.

Os resultados do CI remoto, incluindo PostgreSQL e Docker, ficam vinculados ao SHA publicado na PR. Não foram usadas credenciais da escola nem executados provedores externos reais ou a instalação de produção.

## Atualização e preservação

A migração aditiva `0081_enrollment_form_details` adiciona JSON ao aluno e horários ao turno. Não altera vínculos existentes, status da matrícula ou histórico de documentos. Não cria variável de ambiente nem dependência nova. O downgrade recusa apagar qualquer complemento ou horário informado.

A reabertura de contratos permanece na migração anterior0080. Merge, release e deploy não foram executados.

Os hashes em `hashes.json` identificam fontes/testes deste incremento. `result.json`, capturas e PDFs registram o E2E final.
