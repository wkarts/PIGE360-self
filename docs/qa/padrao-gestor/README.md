# Gestor e site da escola

[Revisão visual em PDF](revisao-visual.pdf) · [Demonstração em HTML](revista-escolar.html) · [Capa no computador](revista-escolar.png) · [Capa no celular](revista-celular.png)

O PDF reúne 12 páginas com telas do ambiente de teste. Para navegar pelo site fictício, abra o arquivo HTML no GitHub, use **Download raw file**, salve com a extensão HTML e abra no navegador. As fotos de demonstração já estão no arquivo. A prévia tem nove telas. Os atalhos de matrícula e do portal explicam o destino e não coletam dados.

## Revista escolar

![Demonstração da capa com destaque de robótica, campanha de visitas, notícias e agenda](revista-escolar.png)

Em **Publicidade → Site da escola**, abra os modelos e escolha **Revista escolar** para conferir a composição. A matéria da capa combina uma chamada com uma foto. A campanha e os acessos rápidos aparecem antes de notícias e agenda. As páginas internas oferecem retorno à capa pelo menu, pela marca e pelo rodapé.

Pré-visualizar o modelo preserva o rascunho. Aplicar a composição e publicar são ações distintas. Revise as fotos, os textos, os links e as páginas antes de publicar. O novo modelo é opcional. A correção de navegação atende também aos modelos anteriores.

## Telas do Gestor

| Área | O que conferir |
| --- | --- |
| Navegação | [Ícones e ordem de Cobranças no menu recolhido](menu-financeiro.png) |
| Produtos e materiais | [Busca e filtros](produtos.png), [cadastro por seções](produto-modal.png) e [edição no celular](produto-celular.png) |
| Materiais | [Listas escolares](listas-escolares.png) e [recepção por aluno](recepcao.png) |
| Estoque | [Almoxarifados](almoxarifado.png), [requisições](requisicoes.png), [Kardex](kardex.png), [inventário](inventario.png) e [relatório](estoque.png) |
| Atividades | [Cadastros](atividades.png), [oferta](oferta.png), [oferta no celular](oferta-celular.png), [inscrições](inscricoes.png), [agenda](agenda.png) e [chamada](chamada.png) |
| Protocolos | [Lista e prazos](protocolos.png), [fichas no celular](protocolos-celular.png) e [histórico](atendimento.png) |
| Relatórios | [Catálogo pesquisável](relatorios.png) e [emissão de boletins](boletins.png) |
| Financeiro | [Resumo](financeiro.png), [cobranças](cobrancas.png), [títulos](titulos.png), [recebível](recebivel.png), [conciliação](conciliacao.png) e [consulta](relatorio-financeiro.png) |
| Integrações | [Conta bancária](bancaria.png), [e-mail](email.png) e [Educacenso](educacenso.png) |
| Publicidade | [Notícias e eventos](publicacoes.png) e [escolha de modelos](site.png) |
| Administração e configuração | [Assistente](assistente.png), [diagnóstico](diagnostico.png), [auditoria](auditoria.png), [portabilidade](portabilidade.png) e [certificado A1](certificado.png) |

## Verificação

Ao selecionar outra guia ou trocar de escola, o menu conserva a posição de rolagem e os grupos que o operador recolheu. O destaque acompanha a página ativa. A regressão foi verificada em 1360 × 620 e 390 × 660 px.

O teste de Produtos e materiais salva uma edição com o fornecedor fora dos 50 primeiros resultados e verifica que o vínculo permanece. Na chamada e na ficha de produto, minimizar e retomar mantém o que já foi digitado. No financeiro, a remoção de uma fatura invalida a prévia do lote e exige uma nova conferência.

O Chromium percorreu 35 destinos do Gestor em [360 px](gestor-360.json), [768 px](gestor-768.json) e [1366 px](gestor-1366.json). A medição inclui a área principal, os painéis, as barras de ações e os botões. Os ícones de navegação, links e botões foram conferidos com limite visual de 24 px. As verificações cobrem os estados capturados. Não medem todos os conteúdos possíveis de uma escola.

Os [resultados do site](medidas-site.json) incluem 176 combinações nos 11 modelos. A capa foi verificada em 320, 390, 768 e 1440 px. As páginas internas foram percorridas em 390 e 1440 px. As evidências usam escolas locais descartáveis, dados fictícios e mídias de demonstração do catálogo. Nenhuma cobrança real, assinatura com certificado de cliente ou publicação na escola foi feita.

Para reproduzir com as dependências de desenvolvimento e Chromium instalados, execute na raiz do repositório.

```bash
npm ci --prefix frontend --ignore-scripts
npm run typecheck --prefix frontend
npm run build --prefix frontend
python scripts/ci/validate.py
python scripts/e2e-navigation-protocols.py --evidencias ci-evidence/navigation
python scripts/e2e-academic-pilots.py
python scripts/e2e-workspace.py
python scripts/e2e-settings-panels.py --evidencias ci-evidence/settings
python scripts/e2e-finance-materials.py --screenshots ci-evidence/finance
python scripts/e2e-workshops.py --evidencias ci-evidence/activities
python scripts/e2e-management.py
python scripts/e2e-community.py
python scripts/e2e-online.py
python scripts/qa/capture-manager-views.py --evidencias ci-evidence/manager
python scripts/qa/capture-site-models.py --output ci-evidence/site-models
```

O catálogo de produtos consulta 30 itens por vez no servidor. Nas outras listas de operações e atividades, a paginação divide o conjunto já retornado pela API. A busca textual do estoque restringe a tela. A exportação usa os filtros aplicados na consulta.

As evidências da entrega anterior permanecem em [Edição de documentos e operação da Secretaria](../edicao-escolar/README.md).
