# Banco de imagens dos modelos V2

Os seis JPEGs originais (`garden`, `community`, `library`, `theatre`, `lab`, `sport`) são ilustrações geradas por IA, extraídas dos mockups aprovados de Projetos e Comunidade. Não são fotografias de clientes nem evidência de atividades de uma escola real.

As imagens fazem parte do catálogo e podem permanecer nos sites publicados. A leitura do catálogo não altera configurações nem publicações. As versões anteriores gravavam `design.demonstration` e enviavam `confirm_demonstration`. O servidor mantém compatibilidade com esses dados e exibe os sites já publicados sem a faixa. A revisão de textos, datas e links é interna ao Gestor.

Arquivos públicos permitidos: `garden.jpg`, `community.jpg`, `library.jpg`, `theatre.jpg`, `lab.jpg`, `sport.jpg`, `preschool.jpg`, `aviao.jpg`, `patio.jpg`, `farol.jpg`, `travessia.jpg`, `almanaque.jpg` e `mosaico.jpg`. A rota aceita apenas esses nomes, entrega `image/jpeg` com `nosniff` e cache de 24 horas. Prévia administrativa embute esses arquivos como dados JPEG para funcionar entre domínios sem dependência de cookies.

Não substituir silenciosamente estas imagens por fotos reais. Fotos enviadas pela escola continuam usando o armazenamento e as verificações de propriedade/publicação do site escolar.

As capas de Ganhar Asas, Pátio, Farol, Travessia, Almanaque e Mosaico são ilustrações geradas por IA para o catálogo. Os seis arquivos foram otimizados em JPEG. A identidade visual é lida da configuração institucional em tempo de exibição.

## Fotografia infantil licenciada

`preschool.jpg` é uma fotografia ilustrativa de Senjuti Kundu, já usada no mockup Infância V2 aprovado, e NÃO uma imagem de IA ou de cliente. Fonte oficial: https://unsplash.com/photos/girl-with-paint-of-body-JfolIjRnveY ; arquivo original https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9 ; licença verificada em 22/10/2026: https://unsplash.com/license. Origem: asset2.jpg da referência; apenas redução proporcional para1200px, otimização de codificação JPEG e remoção de metadados, sem recorte ou alteração da composição. O texto alternativo inclui crédito e informa que não representa alunos da escola. Não implica endosso ou vínculo institucional.

## Aplicação e recuperação

`POST /schools/{id}/website/apply-model` recebe `{model_id, website}`. O objeto `website` contém o estado atual do editor, inclusive alterações ainda não salvas, e a versão esperada. Sob o mesmo lock/transação, a primeira aplicação guarda esse estado em `model_checkpoint` e grava o modelo somente em `draft`. Aplicações seguintes conservam o primeiro checkpoint. Páginas institucionais, domínios, identidade, topo fixo e barra mobile são preservados na composição aplicada. O site publicado não muda.

Após recarregar, a configuração privada informa `has_checkpoint`; o conteúdo da cópia não é enviado nas respostas. `POST /schools/{id}/website/restore-model` recebe `{version}`, restaura a cópia no rascunho e limpa o checkpoint atomicamente. A restauração inclui URLs e identidade do estado anterior; continua sem publicar. Versões obsoletas retornam 409. Fotos privadas usadas pela cópia não podem ser excluídas e não se tornam públicas por estarem no checkpoint.

A migração `0055_website_model_checkpoint` adiciona uma coluna JSON nullable. Upgrade preserva configurações e rascunhos existentes. Downgrade remove exclusivamente a cópia de recuperação: os conteúdos publicados e rascunhos permanecem, mas o checkpoint será perdido. Antes de um rollback que remova a coluna, restaurar a cópia necessária ou manter backup do banco.


## Catálogo e compatibilidade

O Gestor, a prévia de um modelo e a aplicação ao rascunho compartilham os seis identificadores em `WebsiteModelId`. Os temas de base e as direções retiradas ainda são aceitos nos documentos salvos para preservar a edição, a publicação e a recuperação das páginas de cada instituição. A seleção de um modelo novo depende do catálogo vigente. A remoção de modelos do catálogo não executa alterações em massa nas bases das escolas.

A localização no rodapé usa o endereço da escola. A opção `design.show_cnpj` nasce desmarcada e acompanha o rascunho. Quando habilitada, usa o documento válido da mantenedora vinculada, já utilizado nos contratos.

A fonte local [Caveat Bold](https://github.com/googlefonts/caveat), de The Caveat Project Authors, usa a [SIL Open Font License 1.1](Caveat-OFL.txt). A compilação do frontend copia o WOFF2 latino de peso 700 e a licença de `@fontsource/caveat` para o diretório de distribuição. A segunda linha do slogan personalizado de Ganhar Asas usa essa fonte local.
