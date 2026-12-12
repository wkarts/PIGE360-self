# Edição de documentos e operação da Secretaria

Base de desenvolvimento `efa6d9adf65cf0db67db6a0d73f200c7a61ed740` de `develop`. As capturas usam uma escola de teste e pessoas fictícias. O teste lê o PDF e confere a formatação depois de salvar e reabrir.

## Modelos e contratos

1. Pesquise o modelo por nome, categoria ou ano. Use **Editar** ou crie um modelo. Em **Dados e configuração do modelo**, confira a categoria, o período, a vigência e a exigência de assinatura.
2. Escreva diretamente na folha. Use **Ampliar editor** para trabalhar com a tela inteira. Selecione um ou mais parágrafos para aplicar título, subtítulo, numeração ou marcadores. Os prefixos de listas fazem parte do texto. No celular, o seletor de parágrafos fica na barra inferior.
3. Para personalizar as margens, abra **Cabeçalho e rodapé**. Escolha uma das áreas na própria folha e use a mesma barra para formatar. Cada parte tem seu histórico de desfazer. Selecione **Corpo do contrato** para voltar ao ponto onde parou. Clique novamente em **Cabeçalho e rodapé** para recolher os controles.
4. Posicione o cursor no cabeçalho, no corpo ou no rodapé e escolha **Inserir campo**. Pesquise aluno, escola, matrícula ou responsável. Os termos destacados ficam vinculados aos dados da emissão. Defina a obrigatoriedade em **Parâmetros dos campos**.
5. Confira a **Prévia PDF** antes de salvar. Na edição, os campos aparecem identificados por nome. Na emissão, os valores vêm do registro escolhido. O PDF é a referência de paginação, timbre e fontes. O zoom só altera o tamanho na tela.
6. Salve o modelo. A nova versão preserva o histórico das vias anteriores. Na emissão, confira o aluno, as pendências e os responsáveis pelas assinaturas.

![Editor de modelo em tela ampliada](contrato-1366.png)

[Prévia gerada pelo sistema](contrato-exemplo.pdf) · [Celular](contrato-360.png) · [Escolha de campos](campos-1366.png) · [Biblioteca no celular](contratos-360.png)

### Cabeçalho e rodapé

[Editar o cabeçalho](cabecalho-1366.png) · [Editar o rodapé](rodape-1366.png) · [Cabeçalho no celular](cabecalho-360.png) · [Rodapé no celular](rodape-360.png)

O cabeçalho e o rodapé se repetem nas páginas de conteúdo do contrato. A folha de assinaturas mantém seu formato próprio. Cada margem aceita até 500 caracteres. A prévia também confere se o texto cabe no espaço reservado. Se necessário, reduza a fonte ou a quantidade de linhas. A emissão confere novamente o espaço com os valores preenchidos.

### Teclado

| Atalho no editor | Ação |
| --- | --- |
| Ctrl+B, Ctrl+I, Ctrl+U | Negrito, itálico e sublinhado |
| Ctrl+Z, Ctrl+Y | Desfazer e refazer |
| Ctrl+F | Localizar e substituir o trecho escolhido |
| Ctrl+S | Salvar |
| Esc | Fechar a ferramenta aberta ou sair do modo ampliado |

### Importar um arquivo do Word

Use um DOCX de até 8 MB. O formato binário antigo DOC precisa ser convertido para DOCX antes da importação. Para preservar o desenho original, revise o mapeamento e confira o PDF no modo Word. Para alterar cláusulas, escolha **Editar uma cópia**. A cópia inicia inativa e preserva o arquivo original. Formatação direta compatível é aproveitada. A cópia usa um cabeçalho e um rodapé para todas as páginas, inclusive se o arquivo tiver seções diferentes. Tabelas viram texto na cópia e elementos complexos podem mudar de posição ou deixar de aparecer. Revise antes de ativar.

[Exemplo de cópia editável](copia-editavel-1366.png)

## Relatórios

Em **Relatórios**, abra **Editar modelos de relatórios** com um perfil que administra a escola. Escolha a família e altere a abertura ou o encerramento. Para a ficha de matrícula, escolha as declarações do responsável. A prévia trabalha com dados de exemplo. O salvamento aplica as alterações pendentes nas próximas emissões da escola.

As tabelas, os cálculos e os registros escolares continuam gerados pelo sistema. A orientação, a identidade, a marca d’água e o modelo de boletim permanecem disponíveis em **Boletins e fichas escolares**.

![Texto de abertura de relatório gerencial](editor-relatorio-1366.png)

[Editor de relatório no celular](editor-relatorio-360.png)

## Secretaria e família

- A [visão geral](visao-geral-1366.png) traz atalhos e indicadores. A busca do menu filtra apenas opções disponíveis para a pessoa conectada.
- Em [Estrutura acadêmica](estrutura-360.png), confira unidade, ano, série e turno antes de preparar as turmas. O filtro usa o catálogo já carregado e separa registros arquivados.
- Em [Inscrições online](inscricoes-360.png), a fila abre primeiro. Use processo, situação, unidade e ano para localizar a ficha. A publicação e o link de inscrição ficam em **Processos e link público**. A família revisa as etapas antes do envio.
- Em [Matrículas](matriculas-360.png), use o assistente individual ou em lote. Confira vagas e pendências antes da confirmação. A seleção é mantida entre páginas. O diagnóstico considera permissões, assinatura, dados do aluno, responsável e vínculo acadêmico.

## Validação técnica

O editor usa ProseMirror empacotado localmente. A PWA versiona o código pelo conteúdo. Os modelos continuam trazendo texto simples. O formato `rich_text` mantém uma linha por parágrafo, com alinhamento e trechos validados no servidor. As três áreas do contrato usam o JSON da revisão com as chaves `rich_text`, `header_rich_text` e `footer_rich_text`. O componente compartilhado ativa as margens apenas nos modelos de contrato. Os relatórios usam as preferências versionadas da escola. Não há migração, variável de ambiente nova ou serviço adicional.

Execute com Node 22 e Python 3.13, dependências do projeto e Chromium instalado. Os dois testes abaixo usam HTTP e SQLite descartável.

```sh
npm ci --prefix frontend --ignore-scripts
npm run typecheck --prefix frontend
npm run build --prefix frontend
python scripts/e2e-usability.py --evidencias ci-evidence/usability
python scripts/e2e-document-editor.py --evidencias ci-evidence/document-editor
python scripts/ci/validate.py
```

A conferência visual cobriu os fluxos acima. As sessões conectadas da escola foram consultadas em modo de leitura. A validação local usa dados sintéticos, sem envio a famílias ou assinatura com o certificado da escola.
