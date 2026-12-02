# Checkpoint da integração · 02/12/2026

Origem PIGE360: `06264e297a442e0db98835091a07b26472c4ca53` (PR #148).
Core usado na interoperabilidade e fixado na CI: `b9875ad1123fc214f39286d19c5518202cf60fd7` (wkarts/ARGWS-Assistant-CORE#2).
Integração irmã Escritura: `09c48cc557e00374b26b491d606820c5f36e8fe7` (codisplanfiscalai/escritura-integrada#131).

Conciliação com develop: `0d4500e39d0261273023ee7bd8ed5abbe9922cf9`. Preservados os módulos de oficinas, materiais, estoque e financeiro; migration de junção `0079_merge_assistant_operations` mantém um único head Alembic sem reescrever migrations anteriores.

Validação local:

- 32 testes aprovados: contrato/transporte, autorização, operações assistidas e operações bancárias. Incluem duas confirmações simultâneas, duas prévias simultâneas, revogação, expiração, mudança de responsável, troca de sessão, cancelamento e rollback após falha do serviço nativo.
- HTTP entre PIGE360 e Core reais aprovado: resumo, prévia sem efeito, confirmação e repetição sem duplicidade.
- Typecheck, build Vue/PWA, verificações de sintaxe e `scripts/ci/validate.py` aprovados.
- 289 testes de políticas/CI aprovados (1 teste exclusivo de Windows não aplicável localmente).
- CI do Core aprovada em Python, Chromium e Docker, na revisão acima.

Ambiente local Python 3.12 e Node 24. A CI do PIGE360 usa as versões canônicas Python 3.13/Node 22, PostgreSQL e Chromium. Docker e o binário Chromium não estão disponíveis neste executor; as respectivas provas são feitas no GitHub Actions. Resultado atualizado dos checks pertence ao SHA final da PR; este checkpoint não substitui os checks.

Os arquivos de distribuição rastreados foram recompilados; seus hashes constam em `frontend/dist/build-info.json` e no manifesto do service worker. Configuração de produção, concessões por escola, chaves reais e homologação do provedor bancário dependem do ambiente instalado. Nenhuma cobrança real, publicação de release, merge em main ou deploy foi executado.
