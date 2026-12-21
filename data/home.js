/* data/home.js — Etapa 3: conteúdo estático das novas páginas (home, área de
   cursos/trilhas e "Como funciona?"). Nenhum dado de progresso aqui: tudo
   que depende do aluno é lido em tempo de execução por js/home.js a partir
   das chaves cursos_v2_* (js/storage.js). Os links de recomendações são os
   mesmos dos rodapés ("Para onde ir depois") de cada curso — nada inventado.
   As trilhas NÃO criam pré-requisitos obrigatórios: o aluno explora
   livremente, na ordem que quiser; a trilha é só uma sugestão de caminho. */
(function (root) {
  'use strict';

  root.CURSOS_HOME_DATA = {
    version: 3,
    platform: {
      name: 'Meus Cursos',
      tagline: 'Aprender programando, na prática',
      intro: 'Guias interativos gratuitos, em português, para aprender programação do zero: leia um capítulo curto, execute o exemplo, responda o quiz e marque como concluído. Sem conta, sem instalação — seu progresso fica salvo neste navegador.',
      ctaBeginner: 'Nunca programei? Comece aqui',
      ctaBeginnerHref: '#/snake/snake-licao-0',
      ctaBeginnerNote: 'Lição 00 do Curso Snake: "O que é programar?" — nenhum conhecimento prévio necessário.',
    },

    /* Nível e descrição curta de cada curso (o resto — nº de capítulos,
       grupos, títulos — vem de data/<curso>.js em tempo de execução). */
    courses: {
      'snake': {
        icon: '🐍',
        level: 'Zero absoluto',
        levelNote: 'Para quem nunca programou',
        desc: 'Aprenda programação abrindo o código do jogo da cobrinha, lição a lição: variáveis, condicionais, laços, listas e funções — com minigames. Começa na Lição 00, "O que é programar?".',
        highlight: 'Comece por aqui se nunca programou.',
        execution: 'Os exemplos mostram a saída pré-escrita (demonstrativa) — não executam de verdade.',
      },
      'python': {
        icon: '🐍',
        level: 'Iniciante',
        levelNote: 'Do zero ao projeto final',
        desc: 'A linguagem mais indicada para começar: sintaxe simples, usada em dados, web e automação. Do "O que é Python" ao projeto final, com execução real do código no navegador.',
        highlight: 'Execução real de Python no navegador (Pyodide).',
        execution: 'Execução real no navegador.',
      },
      'html': {
        icon: '</>',
        level: 'Iniciante',
        levelNote: 'Do zero à primeira página',
        desc: 'A estrutura de toda página da web: textos, links, imagens, listas, tabelas e formulários. Pré-visualização real do que você escreve, no navegador.',
        highlight: 'Pré-visualização real da sua página.',
        execution: 'Pré-visualização real no navegador.',
      },
      'css': {
        icon: '{ }',
        level: 'Iniciante',
        levelNote: 'Do zero ao layout bonito',
        desc: 'Cores, fontes, box model, Flexbox, Grid e animações: o visual das páginas. Pré-visualização real do que você escreve, no navegador.',
        highlight: 'Flexbox e Grid com exemplos visuais.',
        execution: 'Pré-visualização real no navegador.',
      },
      'js': {
        icon: '⚡',
        level: 'Iniciante',
        levelNote: 'Do zero à interatividade',
        desc: 'A linguagem que deixa as páginas interativas: DOM, eventos, arrays, JSON e assincronismo. Do zero à lista de tarefas interativa, com execução real.',
        highlight: 'Execução real de JavaScript no navegador.',
        execution: 'Execução real no navegador.',
      },
      'java': {
        icon: '☕',
        level: 'Iniciante',
        levelNote: 'Do zero à orientação a objetos',
        desc: 'Uma das linguagens mais usadas no mercado e nos cursos de faculdade: classes, construtores, herança e interfaces, até o projeto final.',
        highlight: 'O caminho clássico para orientação a objetos.',
        execution: 'Os exemplos mostram a saída pré-escrita (demonstrativa) — não executam de verdade. Para rodar Java, use um compilador online (ver Recomendações).',
      },
      'licao-dia': {
        icon: '📅',
        level: 'Todos os níveis',
        levelNote: 'Um desafio por dia',
        desc: 'Todo dia um desafio novo sorteado entre todos os cursos: revisar um capítulo, responder um quiz, resolver um desafio de código ou ler uma lição do Snake. Mantém sua sequência (streak) e dá XP de aprendizado.',
        highlight: 'A rotina diária que mantém o hábito.',
        execution: 'Os desafios de código mostram a saída pré-escrita (demonstrativa).',
      },
    },

    /* Nomes das 12 conquistas (mesmos ids de js/app.js, ACH_DEFS).
       Usado na home ("conquistas recentes") e na página de Progresso.
       A ordem de desbloqueio é a ordem em que os ids entram na lista
       `unlocked` de cada curso — sem data registrada, não há como ordenar
       por data entre cursos; por isso a página mostra as últimas de cada
       curso, sem inventar uma cronologia global. */
    achievements: {
      'primeiro_capitulo': { icon: '🌱', name: 'Primeiro passo' },
      'meio_caminho': { icon: '🏃', name: 'Meio do caminho' },
      'curso_completo': { icon: '🎓', name: 'Curso completo' },
      'dez_acertos': { icon: '🎯', name: 'Mira certeira' },
      'todos_acertos': { icon: '💯', name: 'Sem erros' },
      'sequencia_3': { icon: '🔥', name: 'Constância' },
      'sequencia_7': { icon: '🔥', name: 'Uma semana!' },
      'code_runner': { icon: '⚡', name: 'Mãos na massa' },
      'code_runner_20': { icon: '🚀', name: 'Programador de verdade' },
      'nivel_5': { icon: '⭐', name: 'Nível 5' },
      'curioso': { icon: '🔍', name: 'Curioso' },
      'favoritou': { icon: '★', name: 'Organizado' },
    },

    /* Trilhas: sugestão de caminho, SEM pré-requisito obrigatório.
       steps: {course, chapter (id prefixado, opcional), label, note} */
    tracks: [
      {
        id: 'iniciantes',
        icon: '🌱',
        title: 'Comece do zero',
        desc: 'Para quem nunca programou. A lógica aparece na prática, dentro das lições do Snake — não há uma matéria separada de "lógica" para decorar antes de começar.',
        steps: [
          { course: 'snake', chapter: 'snake-licao-0', label: 'Curso Snake · Lição 00', note: 'O que é programar? Comece aqui.' },
          { course: 'snake', chapter: 'snake-licao-2', label: 'Curso Snake · Lições 02–03', note: 'Condicionais e laços: a lógica na prática.' },
          { course: 'python', chapter: 'python-intro', label: 'Python', note: 'Sua primeira linguagem completa, do zero ao projeto.' },
          { course: 'js', chapter: 'js-intro', label: 'JavaScript', note: 'Depois do Python, a linguagem da web interativa.' },
        ],
      },
      {
        id: 'web',
        icon: '🌐',
        title: 'Criação de sites (web)',
        desc: 'Do primeiro arquivo HTML ao site interativo: estrutura, visual e comportamento, nessa ordem — cada curso termina num projeto.',
        steps: [
          { course: 'html', chapter: 'html-intro', label: 'HTML', note: 'A estrutura: textos, links, imagens e formulários.' },
          { course: 'css', chapter: 'css-intro', label: 'CSS', note: 'O visual: cores, Flexbox, Grid e responsivo.' },
          { course: 'js', chapter: 'js-intro', label: 'JavaScript', note: 'O comportamento: DOM, eventos e lista de tarefas.' },
        ],
      },
      {
        id: 'java',
        icon: '☕',
        title: 'Java e orientação a objetos',
        desc: 'Um só curso, em três fases: primeiro a base, depois a organização do código, por fim a orientação a objetos.',
        steps: [
          { course: 'java', chapter: 'java-intro', label: 'Java · Introdução e fundamentos', note: 'Capítulos 00–03: o que é Java, estrutura e variáveis.' },
          { course: 'java', chapter: 'java-condicionais', label: 'Java · Fundamentos', note: 'Capítulos 04–09: controle de fluxo, strings e listas.' },
          { course: 'java', chapter: 'java-classes', label: 'Java · Orientação a objetos', note: 'Capítulos 10–13: classes, construtores, herança e interfaces.' },
        ],
      },
      {
        id: 'pratica',
        icon: '🎮',
        title: 'Prática: Snake, projetos e desafios',
        desc: 'Para quem aprende fazendo: monte o jogo lição a lição, entregue os projetos finais de cada curso e volte todo dia para o desafio diário.',
        steps: [
          { course: 'snake', chapter: 'snake-licao-8', label: 'Curso Snake · Projeto final', note: 'Monte o jogo completo com tudo o que aprendeu.' },
          { course: 'python', chapter: 'python-projeto', label: 'Projetos finais', note: 'Python, HTML, CSS, JavaScript e Java têm projeto no capítulo 16.' },
          { course: 'licao-dia', chapter: 'licao-dia-hoje', label: 'Lição do Dia', note: 'Um desafio novo por dia, sorteado entre todos os cursos.' },
        ],
      },
    ],

    /* Novidades: só fatos já acontecidos (datas reais do projeto). */
    news: [
      { date: '2026-12-20', title: 'Nova interface (Etapa 3)', text: 'Esta página inicial, a área de cursos com trilhas de aprendizado e a página "Como funciona?" — tudo navegável por links, com busca global (⌘K) e progresso geral.' },
      { date: '2026-12-20', title: 'Nova arquitetura (Etapa 2)', text: 'Um só motor para todos os cursos, dados separados, migração automática do progresso antigo, backup em JSON, busca global e correção de 10 problemas (navegação, avaliações, tema, streak e outros).' },
      { date: '2026-12-20', title: 'Separação curso e jogo (v52)', text: 'Lição do Dia, XP de aprendizado, avaliação de lições e perguntas passaram a viver aqui, na plataforma de cursos. O jogo ficou só para jogar — e o Curso Snake ensina com o código dele.' },
    ],

    /* Recomendações externas: os mesmos links dos rodapés de cada curso,
       com uma frase dizendo o que fazer com cada um. Abrem em nova aba. */
    recommendations: [
      { course: 'python', url: 'https://docs.python.org/pt-br/3/tutorial/', title: 'Documentação oficial do Python (pt-BR)', desc: 'O tutorial oficial, em português. Continue por aqui depois do capítulo 17.' },
      { course: 'python', url: 'https://www.python.org/', title: 'python.org', desc: 'Site oficial do Python: downloads, novidades e a documentação completa.' },
      { course: 'html', url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTML', title: 'Documentação MDN de HTML (pt-BR)', desc: 'A referência de cada tag, com exemplos e compatibilidade entre navegadores.' },
      { course: 'html', url: 'https://validator.w3.org/', title: 'Validador oficial do W3C', desc: 'Cole o seu HTML e descubra erros de estrutura antes de publicar a página.' },
      { course: 'css', url: 'https://developer.mozilla.org/pt-BR/docs/Web/CSS', title: 'Documentação MDN de CSS (pt-BR)', desc: 'A referência de cada propriedade, com exemplos que dá para testar na hora.' },
      { course: 'css', url: 'https://caniuse.com/', title: 'Can I Use', desc: 'Veja se um recurso de CSS funciona em cada navegador antes de usá-lo.' },
      { course: 'js', url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript', title: 'Documentação MDN de JavaScript (pt-BR)', desc: 'A referência da linguagem, do básico ao avançado, com exemplos.' },
      { course: 'js', url: 'https://javascript.info/', title: 'javascript.info', desc: 'Tutorial aprofundado de JavaScript (em inglês), do básico ao avançado.' },
      { course: 'java', url: 'https://docs.oracle.com/javase/tutorial/', title: 'Tutorial oficial da Oracle', desc: 'O tutorial oficial de Java, mantido pela Oracle. Em inglês.' },
      { course: 'java', url: 'https://replit.com/', title: 'Replit — compilador Java online', desc: 'Escreva e execute Java no navegador, sem instalar nada. Use para testar os exemplos do curso.' },
      { course: 'snake', url: 'https://pesquisasreais08.github.io/cobra-att/', title: 'Jogo Python Snake — jogue', desc: 'O jogo cujo código você estuda no Curso Snake. Jogue, depois volte às lições para entender cada parte.' },
    ],

    /* "Como funciona?" — os 12 itens pedidos. `where` diz onde a
       funcionalidade vive; `courses` restringe quando não vale para todos. */
    howItWorks: [
      { n: 1, title: 'Escolher um curso', text: 'Na barra superior ou na área de cursos, escolha por onde começar. Não há ordem obrigatória nem matrícula: todos os cursos estão abertos, e você pode trocar de curso a qualquer momento sem perder o progresso.', where: 'Barra superior · página Cursos' },
      { n: 2, title: 'Capítulos e aulas', text: 'Cada curso tem 18 capítulos curtos (o Curso Snake tem 9 lições), organizados em grupos — Fundamentos, Controle de fluxo, Estruturas de dados e assim por diante. Cada capítulo explica um conceito, mostra exemplos e termina com um quiz e um desafio.', where: 'Menu lateral de cada curso' },
      { n: 3, title: 'Exemplos de código', text: 'Todo capítulo traz exemplos de código com o botão "copiar" e o botão de executar. Você pode editar o código antes de executar: mude um valor, quebre de propósito e veja o que acontece — errar faz parte do aprendizado.', where: 'Dentro de cada capítulo' },
      { n: 4, title: 'Botão Executar — o que é real e o que não é', text: 'Python, HTML, CSS e JavaScript executam de verdade no seu navegador: Python roda com Pyodide, HTML/CSS mostram a pré-visualização real e JavaScript roda num quadro isolado. Java, Curso Snake e Lição do Dia NÃO executam: o botão se chama "Ver saída demonstrativa" e mostra uma saída pré-escrita. Nesses casos nenhum XP é dado por revelar a saída — seria trapaça. Sobre o Java: investigamos execução real (o serviço público Piston virou acesso restrito em 2026 e as outras opções pedem chave ou assinatura), então por enquanto o Java continua demonstrativo.', where: 'Botão ▶ executar em cada exemplo' },
      { n: 5, title: 'Quizzes', text: 'Cada capítulo termina com um quiz de múltipla escolha (2 perguntas nos cursos, 3 no Curso Snake), com dica e explicação da resposta certa. Cada acerto vale +10 XP — e só vale uma vez: responder de novo depois de recarregar não dá XP de novo.', where: 'Fim de cada capítulo' },
      { n: 6, title: 'Desafios', text: 'Cada capítulo traz um desafio prático para você resolver sozinho, com a opção de "ver uma solução possível" quando travar. A Lição do Dia também sorteia desafios de código. Desafio não tem resposta única: o objetivo é tentar, não acertar de primeira.', where: 'Fim de cada capítulo · Lição do Dia' },
      { n: 7, title: 'Progresso', text: 'Marque cada capítulo como concluído no fim da página. O anel no menu mostra a porcentagem do curso, a página inicial soma o progresso de todos os cursos e a página "Meu progresso" mostra o detalhe por curso: XP, sequência, conquistas, certificados e histórico. Tudo fica salvo neste navegador — e dá para exportar um backup em JSON no rodapé do menu.', where: 'Checkbox no fim do capítulo · página inicial · página Meu progresso' },
      { n: 8, title: 'Conquistas', text: 'Cada curso tem 12 conquistas: primeiro capítulo, metade do curso, curso completo, 10 acertos, sequência de 3 e 7 dias, executar código 5 e 20 vezes, nível 5, usar a busca e favoritar um capítulo. Desbloquear mostra um aviso na tela.', where: 'Botão "conquistas" no menu · por curso' },
      { n: 9, title: 'Certificados', text: 'Ao concluir todos os capítulos de um curso, seu certificado fica pronto: edite o nome (clique sobre ele), veja a data de conclusão e imprima ou salve em PDF. O certificado é por curso — são 6 no total, um por curso (a Lição do Dia não tem certificado).', where: 'Botão "estatísticas" no menu · por curso' },
      { n: 10, title: 'Minigames', text: 'São 15 minigames no total: 3 no Curso Snake (Direção, lição 02; Código, lição 04; Ordem, lição 08) e 12 nos cursos de linguagem — Python (completar código, encontrar o erro, organizar instruções), HTML (montar a estrutura da página, escolher a tag), CSS (desafios de estilização), JavaScript (completar código, encontrar o erro, escolher a função) e Java (identificar estruturas, organizar o código). Cada um resolvido vale +10 XP, uma única vez, e dá para jogar de novo para praticar (sem XP extra). As opções são embaralhadas a cada vez, e errar no jogo de ordem não apaga o que você já acertou.', where: 'Python, HTML, CSS, JavaScript, Java e Curso Snake' },
      { n: 11, title: 'Lição do Dia', text: 'Todo dia aparece um desafio novo, sorteado pela data — o mesmo desafio para todo mundo, no mesmo dia. Concluir vale +20 XP de aprendizado e mantém sua sequência (streak). A data é conferida com um servidor de horário; sem internet, vale a data do seu aparelho (e a página avisa).', where: 'Curso "Lição do Dia" na barra superior' },
      { n: 12, title: 'Continuar de onde parou', text: 'A plataforma lembra o último capítulo que você abriu em cada curso e mostra o botão "Continuar de onde parou" no menu. Também dá para pular direto para qualquer capítulo com a busca global: pressione Ctrl+K (ou ⌘K no Mac) e digite o nome do capítulo — a busca enxerga todos os cursos.', where: 'Botão no menu · atalho Ctrl+K' },
    ],

    /* Matriz de funcionalidades por curso (o que existe em cada curso).
       Valores: 'sim' | 'nao' | 'parcial'. `note` explica o 'parcial'. */
    matrix: {
      courses: ['python', 'html', 'css', 'js', 'java', 'snake', 'licao-dia'],
      labels: { python: 'Python', html: 'HTML', css: 'CSS', js: 'JavaScript', java: 'Java', snake: 'Curso Snake', 'licao-dia': 'Lição do Dia' },
      rows: [
        { feature: 'Capítulos', values: { python: '18', html: '18', css: '18', js: '18', java: '18', snake: '9 lições', 'licao-dia': '3 seções' } },
        { feature: 'Exemplos de código com botão Executar', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'sim' } },
        { feature: 'Execução real do código', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'nao', snake: 'nao', 'licao-dia': 'nao' }, note: 'Java, Curso Snake e Lição do Dia mostram a saída pré-escrita (demonstrativa).' },
        { feature: 'Quizzes', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'parcial' }, note: 'Na Lição do Dia o quiz aparece como um dos tipos de desafio do dia.' },
        { feature: 'Desafio prático', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'parcial' }, note: 'Na Lição do Dia o desafio aparece como um dos tipos de desafio do dia.' },
        { feature: 'Progresso e XP', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'sim' }, note: 'A Lição do Dia tem XP de aprendizado próprio, separado dos cursos.' },
        { feature: 'Conquistas (12 por curso)', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'nao' } },
        { feature: 'Certificado ao concluir', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'nao' } },
        { feature: 'Minigames', values: { python: 'sim', html: 'sim', css: 'sim', js: 'sim', java: 'sim', snake: 'sim', 'licao-dia': 'nao' }, note: '15 minigames: 3 no Snake e 12 nos cursos de linguagem (2–3 por curso).' },
        { feature: 'Lição do Dia (desafio diário)', values: { python: 'nao', html: 'nao', css: 'nao', js: 'nao', java: 'nao', snake: 'nao', 'licao-dia': 'sim' } },
        { feature: 'Avaliação de lição', values: { python: 'nao', html: 'nao', css: 'nao', js: 'nao', java: 'nao', snake: 'nao', 'licao-dia': 'sim' }, note: 'Avalie qualquer capítulo (Fácil, Médio ou Difícil) na seção de avaliação da Lição do Dia.' },
        { feature: 'Perguntas e respostas', values: { python: 'nao', html: 'nao', css: 'nao', js: 'nao', java: 'nao', snake: 'nao', 'licao-dia': 'sim' } },
      ],
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
