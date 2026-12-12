"""Versioned demonstration compositions. Reading the catalog never changes a school."""
from pathlib import Path
from copy import deepcopy
from typing import Literal, get_args

ASSET_NAMES=frozenset({'garden','community','library','theatre','lab','sport','preschool','aviao','patio','farol','travessia','almanaque','mosaico'})
ASSET_ROOT=Path(__file__).with_name('site_model_assets')
ASSET_PREFIX='/api/v1/public/website-model-assets/'


def image(name,caption=''):
    if name=='preschool':
        return {'url':ASSET_PREFIX+name+'.jpg','alt':'Fotografia ilustrativa de infância: criança brincando com tinta. Senjuti Kundu / Unsplash. Não representa alunos desta escola.','caption':caption,'focal_x':50,'focal_y':25 if name=='theatre' else 50}
    return {'url':ASSET_PREFIX+name+'.jpg','alt':caption or 'Ilustração gerada por IA: '+{'garden':'grupo cultivando uma horta','community':'encontro de famílias na escola','library':'estudantes compartilhando uma leitura','theatre':'grupo em apresentação teatral','lab':'estudantes construindo um circuito','sport':'estudantes jogando basquete',
            'aviao':'estudante sorrindo com um avião de papel amarelo',
            'patio':'criança com as mãos pintadas na oficina de cores',
            'farol':'estudantes montando um robô sobre rodas',
            'travessia':'estudantes em uma trilha com vista para a mata e o mar',
            'almanaque':'estudante tocando violoncelo durante o ensaio',
            'mosaico':'jogadora de basquete com a bola na quadra da escola'}[name],
            'caption':caption,'focal_x':50,'focal_y':25 if name=='theatre' else 50}


def link(label,target='#visita'):return {'label':label,'url':target}
def item(title,text='',photo=None,label='Saiba mais',target='#visita',eyebrow=''):
    return {'title':title,'text':text,'image':image(photo) if photo else None,'action':link(label,target) if label else None,'eyebrow':eyebrow}
def section(id,kind,title,text='',*,layout='default',photo=None,items=None,eyebrow='',action=None):
    return {'id':id,'kind':kind,'title':title,'text':text,'layout':layout,'image':image(photo) if photo else None,
            'items':items or [],'eyebrow':eyebrow,'action':action,'visible':True}

WebsiteModelId = Literal['asas', 'patio', 'farol', 'travessia', 'almanaque', 'mosaico']


WEBSITE_MODEL_IDS = get_args(WebsiteModelId)


def design(sections, hero, direction, gallery=None):
    return dict(composition_version=2, direction=direction, demonstration=True, configured=True,
                header_sticky=direction not in ('asas', 'travessia', 'almanaque'), mobile_actions=False, heading_style='inherit',
                topline='', hero_caption='', footer_text='', eyebrow='', hero_image=image(hero),
                hero_gallery=gallery or [], sections=sections)


VISIT_URL = '/site/agendar-visita'


def current_model(key: WebsiteModelId):
    visit = link('Agende uma visita', VISIT_URL)
    invitation = section('visita', 'cta', 'Venha conhecer a escola.',
                         'Explore os espaços, converse com a equipe e tire suas dúvidas.',
                         eyebrow='Matrículas', action=visit)
    introductions = [
        ('infantil', 'Educação Infantil', 'Quando brincar é descobrir',
         'Quanto azul cabe numa gota de tinta? Entre histórias, música e brincadeiras, as crianças exploram as cores, aprendem novas palavras e fazem as primeiras amizades.',
         'preschool', 'A roda de leitura abre o ateliê de cores. Depois de misturar tintas com esponjas, cada criança mostra a sua pintura e conta como chegou à sua cor favorita.'),
        ('iniciais', 'Fundamental I', 'Da semente à primeira frase',
         'A turma mede o crescimento das folhas, escreve um diário da horta e divide as tarefas de cuidado.',
         'garden', 'Em duplas, os alunos medem as folhas e anotam as diferenças da semana. Na sala, organizam um gráfico e escrevem juntos as legendas para o diário da horta.'),
        ('finais', 'Fundamental II', 'Ideias que ganham movimento',
         'Um carrinho precisa vencer uma rampa. Para montar o protótipo, os estudantes combinam ciência, programação e trabalho em equipe.',
         'lab', 'Cada grupo desenha o carrinho, testa motores e rodas e altera uma variável por vez. Na apresentação, a equipe compara os resultados e conta o que faria diferente.'),
    ]
    school = section('espacos', 'gallery', 'Um passeio pela escola', items=[
        item('Pátio', 'Entre uma aula e outra, o pátio reúne colegas, professores e famílias.', 'community', ''),
        item('Biblioteca', 'Um espaço para descobrir autores e dividir histórias com os amigos.', 'library', ''),
        item('Oficina', 'Em pequenos grupos, a turma testa ideias e aprende com cada tentativa.', 'lab', ''),
    ])
    common_pages = [
        ('escola', 'A escola', 'Veja alguns dos lugares onde a turma aprende e convive.', [school, invitation]),
        ('matriculas', 'Matrículas', 'Conheça as etapas de ingresso e converse com a secretaria.', [
            section('ingresso', 'steps', 'Da inscrição à matrícula', items=[
                item('Escolha a etapa', 'Consulte os turnos e as turmas que atendem à sua família.', label=''),
                item('Acompanhe a inscrição', 'Guarde o protocolo para verificar o andamento e responder a pedidos da secretaria.', label=''),
                item('Confirme a matrícula', 'A secretaria orienta a entrega dos documentos e a assinatura do contrato.', label=''),
            ]), invitation]),
        ('noticias', 'Notícias', '', [section('mural', 'news', '')]),
        ('agenda', 'Agenda', '', [section('encontros', 'agenda', '')]),
    ]
    news = section('noticias', 'news', 'Notícias da escola', action=link('Todas as notícias', '/noticias'))
    agenda = section('agenda', 'agenda', 'Agenda escolar', action=link('Ver agenda', '/agenda'))
    visit_school = link('Conheça a escola', '/escola')
    if key == 'asas':
        name = 'Ganhar Asas'
        description = 'Uma capa panorâmica com avião de papel, etapas interativas e visita à escola.'
        headline = 'Aprender é ganhar asas.'
        intro = 'Da Educação Infantil ao Ensino Fundamental, cada pergunta abre caminho para uma nova descoberta.'
        levels, level_pages = [], []
        for slug, label, title, copy, photo, day in introductions:
            levels.append(item(title, copy, photo, 'Como é um dia de aula?', '/' + slug, label))
            level_pages.append((slug, label, title, [
                section('rotina', 'split', 'Um dia na turma', day, photo=photo, action=visit)]))
        stages = section('ensino', 'cards', 'Cada fase, uma descoberta', eyebrow='Etapas de ensino', items=levels)
        projects = section('vida', 'gallery', 'Por dentro da escola', eyebrow='Vida escolar', items=[
            item('Um livro, muitos finais', 'A turma cria novos desfechos para a mesma história.', 'library', 'Conhecer a biblioteca', '/escola', 'Leitura'),
            item('A quadra recebe os jogos de integração', 'Times de diferentes turmas aprendem a jogar juntos.', 'sport', 'Consultar a agenda', '/agenda', 'Esporte'),
            item('Do primeiro ensaio ao palco', 'Os estudantes inventam personagens, criam falas e desenham figurinos.', 'theatre', 'Ler notícias', '/noticias', 'Arte e cultura')])
        layout = design([stages, projects, news, agenda, invitation], 'aviao', direction=key)
        layout['hero_image'].update(focal_x=69, focal_y=45)
        layout.update(eyebrow='', primary_action=visit, secondary_action=visit_school,
                      menu=[link('A escola', '/escola'), link('Ensino', '#ensino'),
                            link('Vida escolar', '#vida'), link('Agenda', '/agenda')])
        common_pages += level_pages
    elif key == 'patio':
        name = 'Pátio'
        description = 'Álbum de descobertas com recortes de fotografias e oficinas para explorar em família.'
        headline = 'Onde a curiosidade vira brincadeira'
        intro = 'Um pouco de tinta, uma semente, uma história. A aventura começa com o que temos nas mãos.'
        workshops = [
            ('cores', 'Cores em movimento', 'patio', 'O que acontece quando o amarelo encontra o azul?',
             'Com as mãos, folhas e esponjas, as crianças carimbam um grande painel. Depois, comparam as marcas e dão nomes às cores que inventaram.'),
            ('horta', 'O tempo de uma semente', 'garden', 'Quanto tempo leva para aparecer a primeira folha?',
             'A turma acompanha o crescimento de uma muda. A cada visita à horta, um novo desenho registra as mudanças.'),
            ('teatro', 'De faz de conta', 'theatre', 'Quem inventou o final da história?',
             'Um tecido vira cortina e uma cadeira vira castelo. A turma escolhe os personagens e convida as famílias a assistir à peça.'),
        ]
        activities = section('oficinas', 'gallery', 'Mãos à obra', eyebrow='Oficinas da escola',
                             items=[item(title, question, photo, 'Explorar a oficina', '/' + slug)
                                    for slug, title, photo, question, _ in workshops])
        common_pages += [(slug, title, question, [
            section('experiencia', 'split', 'Como a turma participa', text, photo=photo, action=visit)])
            for slug, title, photo, question, text in workshops]
        layout = design([activities, news, agenda, invitation], 'patio', key,
                        [image(p) for p in ('garden', 'theatre', 'library')])
        layout.update(eyebrow='Infância e descobertas', primary_action=visit,
                      secondary_action=link('Explorar oficinas', '#oficinas'),
                      menu=[link('A escola', '/escola'), link('Oficinas', '#oficinas'),
                            link('Notícias', '/noticias'), link('Agenda', '/agenda')])
    elif key == 'farol':
        name = 'Farol'
        description = 'Um projeto em destaque, navegação lateral e a agenda da comunidade na mesma tela.'
        headline = 'Como nasce um robô?'
        intro = 'Na oficina de robótica, as turmas transformam um desenho em um carrinho capaz de seguir a pista.'
        common_pages.append(('projeto', 'Oficina de robótica', 'Uma pista, um carrinho e muitas tentativas.', [
            section('bancada', 'split', 'Da bancada à pista',
                    'A turma montou o circuito, escolheu os sensores e testou os motores em dupla. Para contornar cada curva, foi preciso mudar a velocidade das rodas.',
                    photo='farol', action=visit),
            section('caderno', 'steps', 'O que aprendemos', items=[
                item('Desenhar', 'O esboço ajuda a explicar os componentes aos colegas.', label=''),
                item('Testar', 'Uma mudança por vez permite entender o efeito de cada escolha.', label=''),
                item('Apresentar', 'No fim do percurso, a equipe compartilha os erros e as soluções.', label='')])]))
        explore = section('caminhos', 'cards', 'Explore a escola', items=[
            item('Espaços da escola', 'Conheça a biblioteca, o pátio e a oficina.', 'library', 'Visitar', '/escola'),
            item('Calendário', 'Acompanhe os próximos eventos.', 'sport', 'Consultar', '/agenda'),
            item('Ingresso', 'Confira as etapas da matrícula.', 'community', 'Ver orientações', '/matriculas')])
        layout = design([agenda, news, explore, invitation], 'farol', key,
                        [image(p) for p in ('sport', 'library', 'theatre')])
        layout.update(eyebrow='Projeto em destaque', primary_action=link('Conhecer o projeto', '/projeto'),
                      secondary_action=visit, menu=[link('A escola', '/escola'), link('Projetos', '/projeto'),
                                                    link('Agenda', '/agenda'), link('Notícias', '/noticias')])
    elif key in ('travessia', 'almanaque', 'mosaico'):
        if key == 'travessia':
            name = 'Travessia'
            description = 'Capa de cinema em três capítulos para percorrer a escola por dentro e por fora.'
            headline = 'Além da sala de aula'
            intro = 'Na trilha entre a mata e o mar, a turma investiga como a paisagem se transforma.'
            group, label, group_title, kind = 'percursos', 'Percursos', 'Por onde vamos aprender?', 'cards'
            stories = [
                ('trilha', 'Natureza', 'A mata vista da trilha', intro, 'travessia',
                 'O grupo marca três pontos no mapa. Em cada parada, registra a temperatura, desenha a vegetação e compara a umidade do solo. No retorno, as anotações viram um guia para a próxima turma.'),
                ('cultivo', 'Horta', 'O tempo da terra', 'Da primeira semente à colheita, um diário ilustrado conta a história de cada canteiro.', 'garden',
                 'Cada equipe cuida de uma espécie e escolhe como acompanhar seu crescimento. Fotografias semanais e desenhos em escala ajudam a comparar as plantas que recebem mais sol com as que ficam à sombra.'),
                ('memorias', 'Comunidade', 'Histórias do nosso bairro', 'Em uma roda de conversa, os estudantes descobrem como era a rua da escola antes de eles nascerem.', 'community',
                 'As famílias escolhem uma lembrança para partilhar. A turma organiza os relatos em uma linha do tempo e cria um mapa dos lugares que marcaram a vida do bairro.'),
            ]
            eyebrow, first, second = 'Diário de campo', link('Explorar a trilha', '/trilha'), visit
        elif key == 'almanaque':
            name = 'Almanaque'
            description = 'Jornal cultural com manchete, cadernos de leitura, notícias e programação.'
            headline = 'A escola encontra seu ritmo'
            intro = 'Nos bastidores do ensaio, a turma descobre que tocar em conjunto começa por saber ouvir.'
            group, label, group_title, kind = 'cadernos', 'Cadernos', 'Cadernos de cultura', 'cards'
            stories = [
                ('musica', 'Música', 'O primeiro ensaio', intro, 'almanaque',
                 'O violoncelo começa sozinho. As palmas da turma marcam o pulso e, pouco a pouco, cada instrumento encontra sua entrada. Entre uma tentativa e outra, os estudantes conversam sobre o que mudou quando passaram a ouvir o colega.'),
                ('leitura', 'Leitura', 'Um livro passa de mão em mão', 'As dedicatórias dos leitores abrem uma conversa na biblioteca.', 'library',
                 'Quem termina um livro deixa uma pergunta em um marcador de papel. O leitor seguinte pode responder ou escrever outra. No encontro de sexta, a turma lê as trocas e escolhe a próxima história.'),
                ('palco', 'Artes', 'Antes de abrir a cortina', 'O grupo de teatro mostra o que acontece nos bastidores.', 'theatre',
                 'A turma adaptou um conto para o palco. Enquanto um grupo ensaiava, outro criava o cenário com tecidos reutilizados. Na estreia, o público também ouviu como foram feitos os sons da peça.'),
            ]
            eyebrow, first, second = 'Reportagem de capa', link('Ler reportagem', '/musica'), visit
        else:
            name = 'Mosaico'
            description = 'Painel de fotos e blocos geométricos com atalhos para a rotina das famílias.'
            headline = 'Uma escola em movimento'
            intro = 'Da quadra ao laboratório, cada estudante pode descobrir algo que gosta de fazer em equipe.'
            group, label, group_title, kind = 'experiencias', 'Experiências', 'O que você quer experimentar?', 'gallery'
            stories = [
                ('esportes', 'Esportes', 'É dia de jogo', 'No basquete, ler o jogo começa por olhar em volta.', 'mosaico',
                 'Com três passes antes de cada arremesso, a turma aprende a abrir espaços e procurar os colegas. A cada rodada, as equipes revezam as funções de jogar, observar e organizar a partida.'),
                ('artes', 'Artes', 'O palco é da turma', 'Um mesmo personagem pode ter tantas vozes quanto a turma imaginar.', 'theatre',
                 'Em pequenos grupos, os estudantes interpretam a mesma cena de maneiras diferentes. A plateia comenta o que percebeu nos gestos, no tom de voz e na escolha dos figurinos.'),
                ('ciencia', 'Ciência', 'Do desenho ao protótipo', 'Rodas, fios e um desafio de construção para resolver em grupo.', 'lab',
                 'Depois de esboçar o projeto em papel, cada equipe monta um protótipo. A turma faz uma previsão, registra os testes e modifica apenas uma peça por vez para entender o resultado.'),
            ]
            eyebrow, first, second = 'Vida escolar', visit, link('Conhecer os esportes', '/esportes')
        cards = section(group, kind, group_title, items=[
            item(title, lead, photo, 'Ler a história' if key == 'almanaque' else 'Conhecer a atividade', '/' + slug, topic)
            for slug, topic, title, lead, photo, body in stories])
        common_pages += [(slug, title, lead, [
            section('historia', 'split', topic, body, photo=photo, action=visit)])
            for slug, topic, title, lead, photo, body in stories]
        blocks = [news, cards] if key == 'almanaque' else [cards, news]
        layout = design([*blocks, agenda, invitation], key, key, [image(story[4]) for story in stories[1:]])
        if key == 'travessia':
            layout['hero_image'].update(focal_x=82, focal_y=45)
        if key == 'mosaico':
            layout['hero_image'].update(focal_y=30)
        layout.update(eyebrow=eyebrow, primary_action=first, secondary_action=second,
                      menu=[link('A escola', '/escola'), link(label, '#' + group),
                            link('Notícias', '/noticias'), link('Agenda', '/agenda')])
    else:
        raise ValueError('Modelo indisponível no catálogo.')
    layout['pages'] = [
        dict(slug=slug, model_origin=key + ':' + slug, title=title, published=True,
             introduction=lead, show_family_links=slug == 'matriculas', sections=deepcopy(sections))
        for slug, title, lead, sections in common_pages
    ]
    return dict(id=key, name=name, description=description,
                demonstration_notice='Conteúdo ilustrativo. Revise as fotos, os textos e os links antes da publicação.',
                website=dict(theme='horizon', headline=headline, introduction=intro, about='', notice='', design=layout))


def catalog():
    # Stored sites already contain their full design. Only new selections use this list.
    return {'items': [current_model(key) for key in WEBSITE_MODEL_IDS]}


def rewrite_links(value,mapping):
    """Rewrite only exact authored destinations, never strings in editorial text."""
    if isinstance(value,dict):
        return {key:(mapping.get(child,child) if key=='url' and isinstance(child,str) else rewrite_links(child,mapping)) for key,child in value.items()}
    if isinstance(value,list):return [rewrite_links(child,mapping) for child in value]
    return value
