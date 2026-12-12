# Créditos e Sobre o sistema

Na parte de baixo do site, abra **Análise e desenvolvimento**. A autoria fica recolhida em todas as capas e páginas internas do catálogo. Os contatos da secretaria, o endereço e o CNPJ, quando habilitado, continuam no bloco da escola. No Gestor e nos portais, entre na conta e clique em **Sobre o sistema** no rodapé. O diálogo mostra a instituição, a versão instalada e os contatos do desenvolvedor. Pressione Esc ou use Fechar para voltar à tela anterior.

Os números permitem ligar ou abrir uma conversa no WhatsApp. O link do e-mail abre o aplicativo de correio. Nenhum desses canais envia mensagens ao abrir os créditos.

## Aplicação

| Ambiente de teste | Computador | Celular | Tela estreita |
| --- | --- | --- | --- |
| Gestor | [1440 px](creditos-gestor-1440.png) | [390 px](creditos-gestor-390.png) | [320 px](creditos-gestor-320.png) |
| Aluno e responsável | [1440 px](creditos-aluno-1440.png) | [390 px](creditos-aluno-390.png) | [320 px](creditos-aluno-320.png) |
| Professor | [1440 px](creditos-professor-1440.png) | [390 px](creditos-professor-390.png) | [320 px](creditos-professor-320.png) |

![Sobre o sistema em uma conta de teste](creditos-gestor-1440.png)

## Rodapé dos seis sites

| Modelo | Computador | Celular |
| --- | --- | --- |
| Almanaque recolhido | [1440 px](almanaque-1440-closed.jpg) | [390 px](almanaque-390-closed.jpg) |
| Ganhar Asas | [1440 px](asas-1440-open.jpg) | [390 px](asas-390-open.jpg) |
| Pátio | [1440 px](patio-1440-open.jpg) | [390 px](patio-390-open.jpg) |
| Farol | [1440 px](farol-1440-open.jpg) | [390 px](farol-390-open.jpg) |
| Travessia | [1440 px](travessia-1440-open.jpg) | [390 px](travessia-390-open.jpg) |
| Almanaque | [1440 px](almanaque-1440-open.jpg) | [390 px](almanaque-390-open.jpg) |
| Mosaico | [1440 px](mosaico-1440-open.jpg) | [390 px](mosaico-390-open.jpg) |

![Créditos do rodapé no Almanaque](almanaque-1440-open.jpg)

## Reprodução e manutenção

As capturas mostram dados escolares de teste e a versão da compilação local. A marca e os contatos profissionais são os fornecidos pelo desenvolvedor. A ficha de autoria em [contact.json](../../../backend/app/credits/contact.json) é compartilhada entre o publicador e a compilação das interfaces. O logotipo é servido localmente. A página institucional e o diálogo usam as permissões de imagem existentes.

- `npm run build --prefix frontend` recompila a interface e incorpora a versão do pacote.
- `python scripts/e2e-portal-polished.py` usa o site e os portais independentes com HTTP local. Verifica as imagens do catálogo no publicador, a ausência de créditos nas telas de acesso, a navegação por teclado, o foco, os destinos dos contatos e o tamanho dos diálogos sem enviar mensagens.
- `python scripts/qa/capture-site-models.py --output /tmp/qa-sites` percorre as seis capas e as páginas internas no Chromium. Consulte as [104 medições](medicoes.json).
- `python -m unittest discover -s tests/ci -v` verifica, entre outros pontos, os caminhos de imagens permitidos em cada serviço.
- No backend, `python -m pytest tests/test_website_footer.py tests/test_website_models.py` verifica rodapé, contatos e composições dos sites.

[Guia do catálogo, visitas e configuração de endereço e CNPJ](../sites-e-visitas)
