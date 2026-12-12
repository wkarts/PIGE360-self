# Sites escolares e visitas

## Escolha do modelo

Em **Site da escola → Modelos**, abra a prévia e confira a capa e as páginas internas. A marca e o link Início retornam à capa. **Aplicar páginas e menu ao rascunho** preserva o site publicado. A primeira aplicação guarda uma cópia do editor, inclusive das alterações locais. Restaure essa cópia para desfazer a troca. Ao aplicar modelos em sequência, as páginas existentes são preservadas. Para experimentar várias propostas sem acumular páginas, use a prévia antes de aplicar. O limite continua em 20 páginas.

| Modelo | Composição | Computador | Celular |
| --- | --- | --- | --- |
| Ganhar Asas | Capa panorâmica e seleção de etapas de ensino | [1440 px](asas-1440.jpg) | [390 px](asas-390.jpg) |
| Pátio | Álbum de oficinas em torno do título e três experiências para explorar | [1440 px](patio-1440.jpg) | [390 px](patio-390.jpg) |
| Farol | Navegação lateral, projeto em destaque e agenda ao lado da galeria | [1440 px](farol-1440.jpg) | [390 px](farol-390.jpg) |
| Travessia | Três capítulos fotográficos com troca de imagem, texto e ação | [1440 px](travessia-1440.jpg) | [390 px](travessia-390.jpg) |
| Almanaque | Jornal cultural com manchete, chamadas e cadernos temáticos | [1440 px](almanaque-1440.jpg) | [390 px](almanaque-390.jpg) |
| Mosaico | Blocos geométricos com fotos e atalhos para a família | [1440 px](mosaico-1440.jpg) | [390 px](mosaico-390.jpg) |
| Catálogo do Gestor | Seis modelos disponíveis para novas escolhas | [1440 px](catalogo-1440.png) | [390 px](catalogo-390.png) |

![Catálogo de modelos](catalogo-1440.png)

A instituição fornece o nome, a marca, as cores e a tipografia. O editor aceita os ajustes específicos do site. O lettering de Ganhar Asas acompanha o título original. Um título personalizado usa a tipografia do site. Notícias e eventos vêm do mural público da escola. A instalação mantém os links configurados para inscrição e portal.

Os textos e as fotos iniciais são ilustrativos. Revise as páginas, troque as imagens demonstrativas por fotos autorizadas e confira os destinos antes de publicar. A aplicação mantém o aviso de demonstração enquanto houver fotos do catálogo. Instalar esta versão não troca o modelo publicado.

O catálogo não oferece mais os onze modelos anteriores. Sites publicados e rascunhos criados em versões anteriores continuam editáveis. Os dados das escolas ficam preservados. Para tirar um site antigo do ar, use **Retirar publicação** na instituição correspondente.

## Localização e CNPJ

Em **Identidade e textos**, revise a mensagem e a prévia do rodapé. O endereço vem do cadastro da escola. O link **Ver no mapa** abre o endereço no Google Maps quando o visitante clica. Sem endereço, o site omite esse bloco. Os contatos disponíveis da secretaria aparecem no rodapé.

**Exibir CNPJ da mantenedora no rodapé** começa desmarcado. O documento deve estar válido na mantenedora vinculada à escola. Confira a prévia e publique a alteração. O CNPJ fica fora da página e do JSON públicos quando a opção está desativada.

| Rodapé com dados sintéticos | Computador | Celular |
| --- | --- | --- |
| Configuração no Gestor | [1440 px](rodapes/gestor-1440.png) | [390 px](rodapes/gestor-390.png) |
| Ganhar Asas | [1440 px](rodapes/rodape-asas-1440.png) | [390 px](rodapes/rodape-asas-390.png) |
| Pátio | [1440 px](rodapes/rodape-patio-1440.png) | [390 px](rodapes/rodape-patio-390.png) |
| Farol | [1440 px](rodapes/rodape-farol-1440.png) | [390 px](rodapes/rodape-farol-390.png) |
| Travessia | [1440 px](rodapes/rodape-travessia-1440.png) | [390 px](rodapes/rodape-travessia-390.png) |
| Almanaque | [1440 px](rodapes/rodape-almanaque-1440.png) | [390 px](rodapes/rodape-almanaque-390.png) |
| Mosaico | [1440 px](rodapes/rodape-mosaico-1440.png) | [390 px](rodapes/rodape-mosaico-390.png) |

![Rodapé com endereço e mapa](rodapes/rodape-almanaque-1440.png)

## Agendar e atender uma família

1. Configure o domínio HTTPS do site. O proxy deve conservar o domínio público e a origem do formulário. Consulte a [configuração do publicador](../../../services/website/README.md).
2. No Gestor, em **Site da escola → Visitas**, disponibilize um horário futuro. O horário exibido é o de Brasília. Cada horário atende uma família. A gestão requer a permissão de administrar a escola.
3. Use o botão **Agende uma visita** nos seis modelos ou vincule um botão ao caminho `/site/agendar-visita`. A rota antiga `/agendar-visita` continua disponível para páginas institucionais.
4. A família seleciona a data e o horário, informa os dados de contato e autoriza o retorno. A [solicitação fica pendente](visita-recebida.png). A escola recebe o aviso por e-mail quando configurado. Há uma visita futura ativa por e-mail ou telefone na mesma escola.
5. Confirme ou cancele no Gestor. Os avisos à família utilizam a fila existente, nos canais configurados de e-mail e WhatsApp. Verifique a situação de cada canal. A disponibilidade dos conectores e a entrega externa devem ser verificadas na instalação.

| Etapa | Computador | Celular |
| --- | --- | --- |
| Formulário público | [Escolher horário](visita-1366.png) | [Solicitar visita](visita-390.png) |
| Gestão | [Filtrar e atender](website-visits-1440.png) | [Confirmar ou cancelar](website-visits-390.png) |

## Evidências e reprodução

As capturas usam escolas e dados de teste. A página de visitas foi capturada com um serviço simulado. O teste HTTP integrado usa a aplicação local, o publicador e o Gestor. Os testes de notificações isolam os transportes externos, sem contatar destinatários reais.

- `python scripts/qa/capture-site-models.py --output /tmp/modelos-qa` confere os seis modelos no Chromium, seus menus e páginas internas. Veja as [medições das seis capas e 40 páginas internas](medicoes.json).
- `npm run typecheck --prefix frontend` e `npm run build --prefix frontend` verificam a tipagem, os testes do editor e a PWA.
- `python -m unittest discover -s tests/ci -v` cobre o serviço público e o encaminhamento das requisições.
- No diretório backend, rode `python -m pytest tests/test_website_models.py tests/test_website_footer.py tests/test_website_visits.py tests/test_website_visit_notifications.py` com PostgreSQL isolado para incluir as disputas pelo mesmo horário.
- `python scripts/e2e-portal-polished.py` percorre a publicação, o agendamento, a confirmação e o cancelamento.

A migração `0082_website_visits` cria a agenda vazia. A reversão com visitas gravadas é bloqueada para evitar perda de registros. Preserve a base e os registros antes de qualquer reversão.
