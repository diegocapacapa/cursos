/* js/home.js — Etapa 3: páginas Início, Cursos e "Como funciona?".
   Renderiza as 3 novas visões dentro do shell único (js/app.js) e reescreve
   a sidebar no "modo home" (navegação da plataforma + progresso por curso).
   NÃO toca em storage: lê as chaves cursos_v2_* via js/storage.js e nunca
   escreve nelas — progresso, favoritos, certificados, busca e Lição do Dia
   continuam sendo do motor (app.js). Nenhum botão decorativo: tudo aqui é
   link real (hash) ou chama uma ação existente (backup, paleta, tema).
   Testável em Node: as funções puras (buildCtx, homeHTML, cursosHTML,
   comoFuncionaHTML, sidebarHTML) recebem as dependências como argumento. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CursosHome = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const G = typeof window !== 'undefined' ? window : globalThis;
  const VIEW_ORDER = ['inicio', 'cursos', 'progresso', 'como-funciona'];
  const COURSE_ORDER = ['python', 'html', 'css', 'js', 'java', 'snake', 'licao-dia'];

  function deps() {
    return {
      S: G.CursosStorage, U: G.CursosUtils, DATA: G.CURSOS_DATA,
      MANIFEST: G.CURSOS_MANIFEST, HOME: G.CURSOS_HOME_DATA,
      store: (typeof window !== 'undefined' ? window.localStorage : null),
    };
  }

  /* ---------- contexto (puro: progresso real, lido do storage) ---------- */
  function courseProgress(store, S, DATA, course) {
    const d = DATA[course];
    const total = d ? d.chapters.length : 0;
    const prog = S.readJSON(store, S.K.progresso(course), {});
    const done = Object.keys(prog).filter((k) => prog[k]).length;
    const last = S.readJSON(store, S.K.ultimo(course), null);
    const completed = (d ? d.chapters : []).filter((c) => prog[c.id])
      .map((c) => ({ id: c.id, title: c.title || c.id }));
    return { key: course, total, done, pct: total ? Math.round(done / total * 100) : 0,
      last: (last && last.id) ? { id: last.id, title: last.title || last.id } : null,
      completed };
  }
  function recentAchievements(ctx, HOME) {
    const out = [];
    ctx.courses.forEach((c) => {
      if (c.key === 'licao-dia') return;
      (c.unlockedIds || []).slice(-2).reverse().forEach((id) => {
        const a = HOME.achievements && HOME.achievements[id];
        if (a) out.push({ course: c.label, icon: a.icon, name: a.name });
      });
    });
    return out.slice(0, 6);
  }
  function ldToday(store, S, U) {
    const ld = S.readJSON(store, S.K.licaoDia, { concluidas: {}, xp: { xp: 0, streak: 0, totalDias: 0 } });
    const today = U.todayLocalKey();
    return {
      todayKey: today,
      done: !!(ld.concluidas && ld.concluidas[today]),
      streak: (ld.xp && ld.xp.streak) || 0,
      xp: (ld.xp && ld.xp.xp) || 0,
      totalDias: (ld.xp && ld.xp.totalDias) || 0,
    };
  }
  function buildCtx(store, S, U, DATA, MANIFEST, HOME) {
    const xp = S.readJSON(store, S.K.xp, S.defaultXp());
    const quizAll = S.readJSON(store, S.K.quiz, {});
    const mgAll = S.readJSON(store, S.K.minigame, {});
    const avAll = S.readJSON(store, S.K.avaliacoes, {});
    const courses = COURSE_ORDER.map((key) => {
      const d = DATA[key] || {};
      const meta = HOME.courses[key] || {};
      const p = courseProgress(store, S, DATA, key);
      const pc = (xp.perCourse && xp.perCourse[key]) ? xp.perCourse[key] : {};
      const favs = S.readJSON(store, S.K.favoritos(key), {});
      const quizMine = Object.keys(quizAll).filter((k) => k.indexOf(key + ':') === 0);
      const quizCorrect = quizMine.filter((k) => quizAll[k] && quizAll[k].correct).length;
      const mgMine = Object.keys(mgAll).filter((k) => k.indexOf(key + ':') === 0 && mgAll[k]).length;
      return {
        key, label: d.title || meta.label || key, subtitle: d.subtitle || '',
        icon: meta.icon || '📘', level: meta.level || '', levelNote: meta.levelNote || '',
        desc: meta.desc || '', highlight: meta.highlight || '', execution: meta.execution || '',
        groups: (d.groups || []).map((g) => g.label),
        total: p.total, done: p.done, pct: p.pct, last: p.last, completed: p.completed,
        xp: pc.xp || 0,
        streak: pc.streak || 0,
        unlocked: (pc.unlocked || []).length,
        unlockedIds: (pc.unlocked || []).slice(),
        correctAnswers: pc.correctAnswers || 0,
        wrongAnswers: pc.wrongAnswers || 0,
        codeRuns: pc.codeRuns || 0,
        favCount: Object.keys(favs).filter((k) => favs[k]).length,
        quizAnswered: quizMine.length,
        quizCorrect,
        minigamesDone: mgMine,
        certReady: p.total > 0 && p.done >= p.total,
        started: p.done > 0 || (pc.xp || 0) > 0,
        xpLevel: U.levelFor(pc.xp || 0, 100),
      };
    });
    const totalDone = courses.reduce((n, c) => n + c.done, 0);
    const totalChapters = courses.reduce((n, c) => n + c.total, 0);
    const ld = ldToday(store, S, U);
    const ldFull = S.readJSON(store, S.K.licaoDia, { duvidas: [] });
    const bestStreak = Math.max.apply(null, courses.map((c) => c.streak).concat([ld.streak, 0]));
    const finishedCourses = courses.filter((c) => c.key !== 'licao-dia' && c.total > 0 && c.done >= c.total).length;
    return {
      courses, ld,
      activity: {
        startedCourses: courses.filter((c) => c.key !== 'licao-dia' && c.started).length,
        totalUnlocked: courses.reduce((n, c) => n + c.unlocked, 0),
        quizAnswered: courses.reduce((n, c) => n + c.quizAnswered, 0),
        quizCorrect: courses.reduce((n, c) => n + c.quizCorrect, 0),
        codeRuns: courses.reduce((n, c) => n + c.codeRuns, 0),
        minigamesDone: courses.reduce((n, c) => n + c.minigamesDone, 0),
        favs: courses.reduce((n, c) => n + c.favCount, 0),
        avaliacoes: Object.keys(avAll).length,
        duvidas: (ldFull.duvidas || []).length,
      },
      global: {
        done: totalDone, total: totalChapters,
        pct: totalChapters ? Math.round(totalDone / totalChapters * 100) : 0,
        xpTotal: xp.total || 0, level: U.levelFor(xp.total || 0, 100),
        bestStreak, finishedCourses,
      },
      online: (typeof navigator !== 'undefined') ? navigator.onLine !== false : true,
    };
  }

  /* ---------- HTML (puro: recebe ctx, devolve string) ---------- */
  function esc(s) {
    const U = (G.CursosUtils || { esc: (x) => String(x == null ? '' : x) });
    return U.esc(s);
  }
  function progressBar(pct, label) {
    return '<div class="hp-bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="' + esc(label || ('Progresso: ' + pct + '%')) + '">' +
      '<div class="hp-fill" style="width:' + pct + '%"></div></div>';
  }
  function courseCard(c, detailed) {
    const href = '#/' + c.key;
    const cont = c.last
      ? '<a class="card-link" href="#/' + c.key + '/' + esc(c.last.id) + '">Continuar: ' + esc(c.last.title) + ' →</a>'
      : '<a class="card-link" href="' + href + '/' + (c.key === 'snake' ? 'snake-licao-0' : c.key === 'licao-dia' ? 'licao-dia-hoje' : c.key + '-intro') + '">Começar do início →</a>';
    const groups = (c.groups || []).join(' · ');
    return '<article class="course-card" aria-label="' + esc(c.label) + '">' +
      '<div class="cc-head"><span class="cc-icon" aria-hidden="true">' + esc(c.icon) + '</span>' +
      '<div><h3>' + esc(c.label) + '</h3><span class="cc-level">' + esc(c.level) + '</span>' +
      (c.levelNote ? ' <span class="cc-level-note">' + esc(c.levelNote) + '</span>' : '') + '</div></div>' +
      '<p class="cc-desc">' + esc(c.desc) + '</p>' +
      '<p class="cc-meta">' + c.total + (c.key === 'snake' ? ' lições' : c.key === 'licao-dia' ? ' seções' : ' capítulos') +
      (groups ? ' · ' + esc(groups) : '') + '</p>' +
      (detailed ? '<p class="cc-exec">' + esc(c.execution) + '</p>' : '') +
      '<div class="cc-progress"><span>' + c.done + ' de ' + c.total + ' concluído(s) · ' + c.pct + '%</span>' + progressBar(c.pct, c.label) + '</div>' +
      '<div class="cc-actions"><a class="btn-primary" href="' + href + '">Abrir curso</a>' + cont + '</div>' +
      '</article>';
  }
  function trackCard(t, ctx) {
    const steps = t.steps.map((s, i) => {
      const c = ctx.courses.find((x) => x.key === s.course);
      const href = '#/' + s.course + (s.chapter ? '/' + s.chapter : '');
      return '<li><a href="' + href + '"><span class="tr-num">' + (i + 1) + '</span>' +
        '<span><b>' + esc(s.label) + '</b><span class="tr-note">' + esc(s.note) + '</span></span></a></li>';
    }).join('');
    return '<article class="track-card"><h3><span aria-hidden="true">' + esc(t.icon) + '</span> ' + esc(t.title) + '</h3>' +
      '<p>' + esc(t.desc) + '</p><ol class="track-steps">' + steps + '</ol></article>';
  }
  function crumb(label) {
    return '<div class="crumbbar"><span class="cg">Meus Cursos</span><span class="sep">/</span><span class="cc">' + esc(label) + '</span></div>';
  }

  function homeHTML(ctx, HOME) {
    const p = HOME.platform;
    const started = ctx.global.done > 0 || ctx.global.xpTotal > 0;
    const courseRows = ctx.courses.map((c) =>
      '<li class="hp-row"><a href="#/' + c.key + '"><span class="hp-ico" aria-hidden="true">' + esc(c.icon) + '</span>' +
      '<span class="hp-lbl">' + esc(c.label) + '</span>' +
      '<span class="hp-count">' + c.done + '/' + c.total + '</span></a>' + progressBar(c.pct, c.label) +
      '<span class="hp-next">' + (c.last
        ? 'Continuar: <a href="#/' + c.key + '/' + esc(c.last.id) + '">' + esc(c.last.title) + '</a>'
        : '<a href="#/' + c.key + '">Começar →</a>') + '</span></li>').join('');
    const cards = ctx.courses.map((c) => courseCard(c, false)).join('');
    const tracks = HOME.tracks.map((t) => trackCard(t, ctx)).join('');
    const news = HOME.news.map((n) =>
      '<li class="news-item"><time datetime="' + esc(n.date) + '">' + esc(n.date.split('-').reverse().join('/')) + '</time>' +
      '<div><b>' + esc(n.title) + '</b><p>' + esc(n.text) + '</p></div></li>').join('');
    const recs = HOME.recommendations.map((r) => {
      const c = ctx.courses.find((x) => x.key === r.course);
      return '<li class="rec-item"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.title) + ' <span aria-hidden="true">↗</span></a>' +
        '<p>' + esc(r.desc) + '</p><span class="rec-course">' + esc(c ? c.label : r.course) + '</span></li>';
    }).join('');
    return crumb('Início') +
    '<div class="home-wrap">' +
      '<section class="home-hero" aria-labelledby="homeTitle">' +
        '<div class="home-hero-inner"><span class="kicker">' + esc(p.tagline) + '</span>' +
        '<h1 id="homeTitle">Aprenda programação do zero, no seu ritmo.</h1>' +
        '<p class="lead">' + esc(p.intro) + '</p>' +
        '<div class="home-cta">' +
          '<a class="startbtn" href="' + esc(p.ctaBeginnerHref) + '">' + esc(p.ctaBeginner) + ' →</a>' +
          '<a class="paletteopen" href="#/cursos">Ver todos os cursos</a>' +
          '<a class="paletteopen" href="#/como-funciona">Como funciona?</a>' +
        '</div>' +
        '<p class="home-beginner-note">' + esc(p.ctaBeginnerNote) + '</p>' +
        '<div class="net-status" id="netStatus" role="status" hidden></div>' +
        '</div>' +
        '<div class="home-term" aria-hidden="true"><div class="modal-termbar"><span class="modal-dots"><span></span><span></span><span></span></span><span class="modal-path">boas_vindas.py</span></div>' +
        '<pre>&gt;&gt;&gt; import aprendizado\n&gt;&gt;&gt; curso = aprendizado.Curso("Python")\n&gt;&gt;&gt; curso.capitulos\n18\n&gt;&gt;&gt; curso.iniciar()</pre></div>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="progTitle">' +
        '<h2 id="progTitle">Seu progresso</h2>' +
        (started ? '<p class="sec-lead">Tudo o que você já fez, somado em todos os cursos. O progresso fica salvo neste navegador.</p>'
          : '<p class="sec-lead">Você ainda não começou nenhum curso — escolha um abaixo e marque o primeiro capítulo como concluído.</p>') +
        '<div class="stat-grid">' +
          '<div class="stat-card"><span class="stat-num">' + ctx.global.xpTotal + '</span><span class="stat-lbl">XP total · nível ' + ctx.global.level + '</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + ctx.global.done + '/' + ctx.global.total + '</span><span class="stat-lbl">capítulos e lições concluídos (' + ctx.global.pct + '%)</span></div>' +
          '<div class="stat-card"><span class="stat-num">🔥 ' + ctx.global.bestStreak + 'd</span><span class="stat-lbl">melhor sequência de dias</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + ctx.global.finishedCourses + ' / 6</span><span class="stat-lbl">cursos concluídos (com certificado)</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + (ctx.ld.done ? '✓ feita' : 'falta fazer') + '</span><span class="stat-lbl">Lição do Dia de hoje · sequência de ' + ctx.ld.streak + 'd</span><a class="stat-link" href="#/licao-dia">Abrir a Lição do Dia →</a></div>' +
        '</div>' +
        '<ul class="hp-list">' + courseRows + '</ul>' +
        (function () {
          const recent = recentAchievements(ctx, HOME);
          if (!recent.length) return '<p class="sec-lead">Nenhuma conquista desbloqueada ainda — conclua o primeiro capítulo para ganhar a primeira.</p>';
          return '<h3 class="prog-sub">Conquistas recentes</h3><ul class="rec-list">' + recent.map((r) =>
            '<li class="rec-item"><span aria-hidden="true">' + esc(r.icon) + '</span> <b>' + esc(r.name) + '</b> <span class="rec-course">' + esc(r.course) + '</span></li>').join('') + '</ul>';
        })() +
        '<p class="sec-more"><a href="#/progresso">Ver minha página de progresso completa →</a></p>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="startTitle">' +
        '<h2 id="startTitle">Como começar</h2>' +
        '<ol class="start-steps">' +
          '<li><b>1. Escolha um curso ou uma trilha.</b> Nunca programou? Comece pela Lição 00 do <a href="#/snake/snake-licao-0">Curso Snake</a>. Já sabe o que quer? Vá direto ao curso na <a href="#/cursos">área de cursos</a>.</li>' +
          '<li><b>2. Leia, execute e responda.</b> Cada capítulo é curto: leia a explicação, execute o exemplo (ou veja a saída demonstrativa) e responda o quiz no fim.</li>' +
          '<li><b>3. Marque como concluído.</b> O checkbox no fim do capítulo soma XP, alimenta suas conquistas e mantém sua sequência. Sem pressa: dá para parar e continuar de onde parou.</li>' +
        '</ol>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="coursesTitle">' +
        '<h2 id="coursesTitle">Cursos</h2>' +
        '<p class="sec-lead">Seis cursos e um desafio diário. Todos abertos, sem ordem obrigatória.</p>' +
        '<div class="course-grid">' + cards + '</div>' +
        '<p class="sec-more"><a href="#/cursos">Ver todos os cursos, detalhes e trilhas de aprendizado →</a></p>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="tracksTitle">' +
        '<h2 id="tracksTitle">Trilhas de aprendizado</h2>' +
        '<p class="sec-lead">Sugestões de caminho — não são pré-requisitos: você pode explorar livremente, na ordem que quiser.</p>' +
        '<div class="track-grid">' + tracks + '</div>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="newsTitle">' +
        '<h2 id="newsTitle">Novidades</h2>' +
        '<p class="sec-lead">O que mudou na plataforma, em ordem (mais recente primeiro).</p>' +
        '<ul class="news-list">' + news + '</ul>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="recTitle">' +
        '<h2 id="recTitle">Recomendações</h2>' +
        '<p class="sec-lead">Para continuar depois dos capítulos: documentação oficial, referências e ferramentas. Os links abrem em nova aba.</p>' +
        '<ul class="rec-list">' + recs + '</ul>' +
        '<p class="sec-more"><a href="#/como-funciona">Como funciona cada recurso da plataforma →</a></p>' +
      '</section>' +

      '<footer class="home-foot">' +
        '<p>Seu progresso fica salvo neste navegador (localStorage). Faça backup de vez em quando: ' +
        '<button type="button" class="mini-link" data-action="export-backup">⬇ exportar backup</button> · ' +
        '<button type="button" class="mini-link" data-action="import-backup">⬆ importar backup</button>. ' +
        'Dúvidas sobre como tudo funciona? Leia <a href="#/como-funciona">Como funciona?</a></p>' +
      '</footer>' +
    '</div>';
  }

  function cursosHTML(ctx, HOME) {
    const cards = ctx.courses.map((c) => courseCard(c, true)).join('');
    const tracks = HOME.tracks.map((t) => trackCard(t, ctx)).join('');
    return crumb('Cursos') +
    '<div class="home-wrap">' +
      '<section class="home-hero slim" aria-labelledby="cursosTitle">' +
        '<div class="home-hero-inner"><span class="kicker">' + esc(HOME.platform.tagline) + '</span>' +
        '<h1 id="cursosTitle">Cursos</h1>' +
        '<p class="lead">Seis cursos e um desafio diário — todos gratuitos, em português, sem conta e sem ordem obrigatória. Escolha um cartão e comece; o progresso de cada curso aparece no cartão.</p>' +
        '<p class="home-beginner-note">Nunca programou? O <a href="#/snake/snake-licao-0">Curso Snake, Lição 00 — "O que é programar?"</a> foi feito para você.</p></div>' +
      '</section>' +
      '<section class="home-section" aria-labelledby="allCoursesTitle"><h2 id="allCoursesTitle">Todos os cursos</h2>' +
        '<div class="course-grid">' + cards + '</div></section>' +
      '<section class="home-section" aria-labelledby="tracksTitle2"><h2 id="tracksTitle2">Trilhas de aprendizado</h2>' +
        '<p class="sec-lead">Sugestões de caminho, não pré-requisitos obrigatórios: explore livremente, na ordem que quiser. Cada passo é um link direto para o curso ou capítulo.</p>' +
        '<div class="track-grid">' + tracks + '</div></section>' +
      '<section class="home-section" aria-labelledby="execTitle"><h2 id="execTitle">Sobre o botão Executar</h2>' +
        '<p class="sec-lead">Python, HTML, CSS e JavaScript executam de verdade no navegador. Java, Curso Snake e Lição do Dia mostram a saída pré-escrita — o botão se chama "Ver saída demonstrativa" e não dá XP. Os detalhes estão em <a href="#/como-funciona">Como funciona?</a></p></section>' +
    '</div>';
  }

  /* ---------- página de Progresso (#/progresso) ----------
     Tudo lido do storage v2; nada é escrito aqui. Desafios de capítulo
     NÃO têm marcação própria de conclusão no v2 (só o checkbox do
     capítulo), por isso a página não inventa um contador de "desafios
     realizados": mostra quizzes respondidos, execuções, minigames e
     capítulos concluídos — e diz isso claramente. Histórico = capítulos
     concluídos por curso (o v2 não guarda a data de conclusão de cada
     capítulo, então não há linha do tempo com datas). A Lição do Dia
     aparece numa seção própria, com XP e streak independentes. */
  function progressoHTML(ctx, HOME) {
    const act = ctx.activity;
    const recent = recentAchievements(ctx, HOME);
    const perCourse = ctx.courses.filter((c) => c.key !== 'licao-dia').map((c) =>
      '<li class="hp-row"><a href="#/' + c.key + '"><span class="hp-ico" aria-hidden="true">' + esc(c.icon) + '</span>' +
      '<span class="hp-lbl">' + esc(c.label) + '</span>' +
      '<span class="hp-count">' + c.xp + ' XP · nível ' + c.xpLevel + ' · 🔥 ' + c.streak + 'd</span></a>' + progressBar(c.pct, c.label) +
      '<span class="hp-next">' + c.done + '/' + c.total + ' capítulos · ' + c.unlocked + '/12 conquistas' +
      (c.certReady ? ' · 🎓 certificado pronto' : '') +
      (c.last ? ' · Continuar: <a href="#/' + c.key + '/' + esc(c.last.id) + '">' + esc(c.last.title) + '</a>' : '') + '</span></li>').join('');
    const achRows = ctx.courses.filter((c) => c.key !== 'licao-dia').map((c) =>
      '<li class="hp-row"><a href="#/' + c.key + '"><span class="hp-ico" aria-hidden="true">' + esc(c.icon) + '</span>' +
      '<span class="hp-lbl">' + esc(c.label) + '</span>' +
      '<span class="hp-count">' + c.unlocked + '/12</span></a>' + progressBar(Math.round(c.unlocked / 12 * 100), 'Conquistas de ' + c.label) +
      '<span class="hp-next"><a href="#/' + c.key + '">Ver conquistas no curso →</a></span></li>').join('');
    const history = ctx.courses.filter((c) => c.completed.length > 0).map((c) =>
      '<div class="hist-course"><h3><span aria-hidden="true">' + esc(c.icon) + '</span> ' + esc(c.label) + ' (' + c.done + '/' + c.total + ')</h3>' +
      '<ul class="hist-list">' + c.completed.map((ch) =>
        '<li><a href="#/' + c.key + '/' + esc(ch.id) + '">' + esc(ch.title) + '</a></li>').join('') + '</ul></div>').join('');
    return crumb('Meu progresso') +
    '<div class="home-wrap">' +
      '<section class="home-hero slim" aria-labelledby="progPageTitle">' +
        '<div class="home-hero-inner"><span class="kicker">' + esc(HOME.platform.tagline) + '</span>' +
        '<h1 id="progPageTitle">Meu progresso</h1>' +
        '<p class="lead">Tudo o que você já fez na plataforma, somado e separado por curso. A Lição do Dia tem progresso próprio, separado dos cursos — e nada aqui mistura XP educacional com o jogo.</p></div>' +
      '</section>' +

      '<section class="home-section" aria-labelledby="progSumTitle">' +
        '<h2 id="progSumTitle">Resumo geral</h2>' +
        '<div class="stat-grid">' +
          '<div class="stat-card"><span class="stat-num">' + ctx.global.xpTotal + '</span><span class="stat-lbl">XP total · nível ' + ctx.global.level + '</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + ctx.global.done + '/' + ctx.global.total + '</span><span class="stat-lbl">capítulos e lições concluídos (' + ctx.global.pct + '%)</span></div>' +
          '<div class="stat-card"><span class="stat-num">🔥 ' + ctx.global.bestStreak + 'd</span><span class="stat-lbl">melhor sequência (só conta conclusão de atividade)</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.startedCourses + ' / 6</span><span class="stat-lbl">cursos iniciados</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + ctx.global.finishedCourses + ' / 6</span><span class="stat-lbl">cursos concluídos (com certificado)</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.totalUnlocked + ' / 72</span><span class="stat-lbl">conquistas desbloqueadas (12 por curso)</span></div>' +
        '</div></section>' +

      '<section class="home-section" aria-labelledby="progXpTitle">' +
        '<h2 id="progXpTitle">XP por curso</h2>' +
        '<p class="sec-lead">Cada curso tem seu XP próprio. O total da página inicial é a soma destes.</p>' +
        '<ul class="hp-list">' + perCourse + '</ul></section>' +

      '<section class="home-section" aria-labelledby="progActTitle">' +
        '<h2 id="progActTitle">Atividade</h2>' +
        '<div class="stat-grid">' +
          '<div class="stat-card"><span class="stat-num">' + act.quizAnswered + '</span><span class="stat-lbl">perguntas de quiz respondidas (' + act.quizCorrect + ' acertos)</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.codeRuns + '</span><span class="stat-lbl">execuções reais de código (só contam as de verdade)</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.minigamesDone + ' / 3</span><span class="stat-lbl">minigames do Curso Snake resolvidos</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.favs + '</span><span class="stat-lbl">capítulos favoritos</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.avaliacoes + '</span><span class="stat-lbl">avaliações de lições enviadas</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + act.duvidas + '</span><span class="stat-lbl">dúvidas registradas</span></div>' +
        '</div>' +
        '<p class="sec-lead">Os desafios de cada capítulo não têm contador próprio: concluir o capítulo é o registro de que você passou por ele, quiz e desafio incluídos.</p></section>' +

      '<section class="home-section" aria-labelledby="progAchTitle">' +
        '<h2 id="progAchTitle">Conquistas</h2>' +
        (recent.length
          ? '<p class="sec-lead">Últimas desbloqueadas:</p><ul class="rec-list">' + recent.map((r) =>
            '<li class="rec-item"><span aria-hidden="true">' + esc(r.icon) + '</span> <b>' + esc(r.name) + '</b> <span class="rec-course">' + esc(r.course) + '</span></li>').join('') + '</ul>'
          : '<p class="sec-lead">Nenhuma conquista desbloqueada ainda — conclua o primeiro capítulo para ganhar a primeira.</p>') +
        '<ul class="hp-list">' + achRows + '</ul></section>' +

      '<section class="home-section" aria-labelledby="progLdTitle">' +
        '<h2 id="progLdTitle">Lição do Dia — progresso independente</h2>' +
        '<div class="stat-grid">' +
          '<div class="stat-card"><span class="stat-num">' + (ctx.ld.done ? '✓ feita' : 'falta fazer') + '</span><span class="stat-lbl">Lição do Dia de hoje</span><a class="stat-link" href="#/licao-dia">Abrir a Lição do Dia →</a></div>' +
          '<div class="stat-card"><span class="stat-num">' + ctx.ld.xp + ' XP</span><span class="stat-lbl">XP de aprendizado (separado dos cursos)</span></div>' +
          '<div class="stat-card"><span class="stat-num">🔥 ' + ctx.ld.streak + 'd</span><span class="stat-lbl">sequência da Lição do Dia</span></div>' +
          '<div class="stat-card"><span class="stat-num">' + ctx.ld.totalDias + '</span><span class="stat-lbl">dias de Lição do Dia concluídos</span></div>' +
        '</div></section>' +

      '<section class="home-section" aria-labelledby="progHistTitle">' +
        '<h2 id="progHistTitle">Histórico de aprendizado</h2>' +
        '<p class="sec-lead">Capítulos concluídos, por curso. A plataforma não guarda a data de conclusão de cada capítulo, então este histórico é por curso — não uma linha do tempo com datas.</p>' +
        (history || '<p class="sec-lead">Nenhum capítulo concluído ainda.</p>') +
      '</section>' +
    '</div>';
  }

  function comoFuncionaHTML(HOME) {
    const steps = HOME.howItWorks.map((s) =>
      '<li class="how-step"><span class="how-num" aria-hidden="true">' + s.n + '</span>' +
      '<div><h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p>' +
      '<p class="how-where">Onde: ' + esc(s.where) + '</p></div></li>').join('');
    const m = HOME.matrix;
    const head = '<tr><th scope="col">Funcionalidade</th>' + m.courses.map((c) => '<th scope="col">' + esc(m.labels[c]) + '</th>').join('') + '</tr>';
    const rows = m.rows.map((r) =>
      '<tr><th scope="row">' + esc(r.feature) + '</th>' + m.courses.map((c) => {
        const v = r.values[c];
        if (v === 'sim') return '<td><span class="mx-yes" title="Sim">✓</span></td>';
        if (v === 'nao') return '<td><span class="mx-no" title="Não">—</span></td>';
        if (v === 'parcial') return '<td><span class="mx-part" title="Em parte — ver nota abaixo">~</span></td>';
        return '<td>' + esc(v) + '</td>';
      }).join('') + '</tr>').join('');
    const notes = m.rows.filter((r) => r.note).map((r) => '<li><b>' + esc(r.feature) + ':</b> ' + esc(r.note) + '</li>').join('');
    const execList = ['python', 'html', 'css', 'js', 'java', 'snake', 'licao-dia'].map((k) => {
      const c = HOME.courses[k];
      return '<li><b>' + esc(m.labels[k]) + ':</b> ' + esc(c.execution) + '</li>';
    }).join('');
    return crumb('Como funciona?') +
    '<div class="home-wrap">' +
      '<section class="home-hero slim" aria-labelledby="howTitle">' +
        '<div class="home-hero-inner"><span class="kicker">' + esc(HOME.platform.tagline) + '</span>' +
        '<h1 id="howTitle">Como funciona?</h1>' +
        '<p class="lead">Doze coisas que a plataforma faz — e onde cada uma vive. Sem promessas vazias: o que executa de verdade está marcado, e o que é saída demonstrativa também.</p></div>' +
      '</section>' +
      '<section class="home-section" aria-labelledby="stepsTitle"><h2 id="stepsTitle">Os 12 recursos</h2>' +
        '<ol class="how-steps">' + steps + '</ol></section>' +
      '<section class="home-section" aria-labelledby="execTitle2"><h2 id="execTitle2">Execução real × saída demonstrativa</h2>' +
        '<div class="callout"><b>Honestidade primeiro:</b> nem todo botão "Executar" executa código de verdade. Quando a saída é pré-escrita, o botão diz "Ver saída demonstrativa" — e nenhum XP é dado por revelar a saída.</div>' +
        '<ul class="exec-list">' + execList + '</ul></section>' +
      '<section class="home-section" aria-labelledby="matrixTitle"><h2 id="matrixTitle">O que existe em cada curso</h2>' +
        '<div class="mx-scroll"><table class="mx-table"><caption>Funcionalidades por curso. ✓ = tem · — = não tem · ~ = em parte (ver notas).</caption>' +
        '<thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>' +
        '<ul class="mx-notes">' + notes + '</ul></section>' +
      '<section class="home-section"><p class="sec-lead">Pronto para começar? <a href="#/cursos">Escolha um curso</a> ou faça a <a href="#/licao-dia">Lição do Dia de hoje</a>.</p></section>' +
    '</div>';
  }

  /* ---------- sidebar no modo home (puro) ---------- */
  function sidebarHTML(ctx, view) {
    const nav = [
      { href: '#/inicio', label: 'Início', icon: '🏠', key: 'inicio' },
      { href: '#/cursos', label: 'Cursos e trilhas', icon: '📚', key: 'cursos' },
      { href: '#/progresso', label: 'Meu progresso', icon: '📊', key: 'progresso' },
      { href: '#/como-funciona', label: 'Como funciona?', icon: '❓', key: 'como-funciona' },
      { href: '#/licao-dia', label: 'Lição do Dia', icon: '📅', key: 'licao-dia' },
    ];
    const navLinks = nav.map((n) =>
      '<a class="navlink" href="' + n.href + '"' + (view === n.key ? ' aria-current="page"' : '') + '>' +
      '<span class="idx">' + esc(n.icon) + '</span><span class="lbl">' + esc(n.label) + '</span></a>').join('');
    const courseLinks = ctx.courses.map((c) =>
      '<a class="navlink" href="#/' + c.key + '">' +
      '<span class="idx">' + esc(c.icon) + '</span><span class="lbl">' + esc(c.label) + '</span>' +
      '<span class="gcount">' + c.done + '/' + c.total + '</span></a>').join('');
    return '<div class="navgroup" data-group="navegacao">' +
      '<div class="navgroup-head"><span class="glabel">NAVEGAÇÃO</span></div>' +
      '<div class="navgroup-body">' + navLinks + '</div></div>' +
      '<div class="navgroup" data-group="seus-cursos">' +
      '<div class="navgroup-head"><span class="glabel">SEUS CURSOS</span><span class="gcount">' + ctx.global.done + '/' + ctx.global.total + '</span></div>' +
      '<div class="gprogress"><div class="gprogress-fill" style="width:' + ctx.global.pct + '%"></div></div>' +
      '<div class="navgroup-body">' + courseLinks + '</div></div>';
  }

  /* ---------- DOM (só no navegador) ---------- */
  function isBrowser() { return typeof document !== 'undefined'; }
  function buildCtxNow() {
    const d = deps();
    return buildCtx(d.store, d.S, d.U, d.DATA, d.MANIFEST, d.HOME);
  }
  function updateNetStatus() {
    if (!isBrowser()) return;
    const el = document.getElementById('netStatus');
    if (!el) return;
    const online = navigator.onLine !== false;
    if (online) { el.hidden = true; el.textContent = ''; }
    else {
      el.hidden = false;
      el.textContent = 'Você está offline: os cursos abrem normalmente, mas a execução de Python (Pyodide) e a conferência de data da Lição do Dia precisam de internet.';
    }
  }
  function bindViewActions(main) {
    main.querySelectorAll('[data-action="export-backup"]').forEach((b) => {
      b.addEventListener('click', () => { if (window.Cursos && window.Cursos.exportBackup) window.Cursos.exportBackup(); });
    });
    main.querySelectorAll('[data-action="import-backup"]').forEach((b) => {
      b.addEventListener('click', () => { if (window.Cursos && window.Cursos.openImport) window.Cursos.openImport(); });
    });
  }
  function mount(view) {
    if (!isBrowser()) return false;
    const main = document.getElementById('main');
    if (!main) return false;
    try {
      const d = deps();
      if (!d.DATA || !d.HOME || !d.S || !d.U) throw new Error('dados da plataforma não carregados');
      const ctx = buildCtx(d.store, d.S, d.U, d.DATA, d.MANIFEST, d.HOME);
      let html = '';
      if (view === 'inicio') html = homeHTML(ctx, d.HOME);
      else if (view === 'cursos') html = cursosHTML(ctx, d.HOME);
      else if (view === 'progresso') html = progressoHTML(ctx, d.HOME);
      else if (view === 'como-funciona') html = comoFuncionaHTML(d.HOME);
      else return false;
      main.innerHTML = html;
      bindViewActions(main);
      updateNetStatus();
      const h1 = main.querySelector('h1');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
      return true;
    } catch (e) {
      main.innerHTML = '<div class="home-wrap"><div class="home-error" role="alert">' +
        '<h1>Não foi possível carregar esta página</h1>' +
        '<p>' + esc(e && e.message ? e.message : 'Erro desconhecido') + '</p>' +
        '<p><a class="btn-primary" href="#/inicio">Voltar ao início</a> ' +
        '<button type="button" class="paletteopen" onclick="window.location.reload()">Recarregar a página</button></p>' +
        '</div></div>';
      return false;
    }
  }
  function renderSidebar(view) {
    if (!isBrowser()) return false;
    try {
      const ctx = buildCtxNow();
      const brandMark = document.getElementById('brandMark');
      const brandTitle = document.getElementById('brandTitle');
      const brandSub = document.getElementById('brandSub');
      const tmark = document.getElementById('tmark');
      if (brandMark) brandMark.textContent = '>>> import aprendizado';
      if (brandTitle) brandTitle.textContent = 'Meus Cursos';
      if (brandSub) brandSub.textContent = 'Aprenda programação do zero';
      if (tmark) tmark.textContent = '>>> meus_cursos';
      const sb = document.getElementById('searchbox');
      if (sb) sb.placeholder = 'Filtrar navegação e cursos...';
      const favBtn = document.getElementById('favBtn');
      if (favBtn) favBtn.style.display = 'none';
      const cb = document.getElementById('continueBtn');
      if (cb) cb.classList.remove('show');
      const nav = document.getElementById('navscroll');
      if (nav) nav.innerHTML = sidebarHTML(ctx, view);
      return true;
    } catch (e) { return false; }
  }
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('show');
  }
  /* Estatísticas globais (toda a plataforma) no modal existente. */
  function openGlobalStats() {
    if (!isBrowser()) return false;
    const ctx = buildCtxNow();
    const grid = document.getElementById('statGrid');
    if (!grid) return false;
    const rows = [
      ['xp_total', ctx.global.xpTotal],
      ['nivel_global', ctx.global.level],
      ['capitulos_concluidos', ctx.global.done + ' / ' + ctx.global.total + ' (' + ctx.global.pct + '%)'],
      ['cursos_concluidos', ctx.global.finishedCourses + ' / 6'],
      ['melhor_sequencia_dias', ctx.global.bestStreak],
      ['licao_do_dia_hoje', ctx.ld.done ? 'concluída ✓' : 'ainda não feita'],
      ['sequencia_licao_do_dia', ctx.ld.streak + 'd'],
      ['xp_aprendizado', ctx.ld.xp + ' XP'],
    ];
    grid.innerHTML = '<div class="to-prompt">&gt;&gt;&gt; {</div>' +
      rows.map(([k, v]) => '<div class="to-line">&nbsp;&nbsp;<span class="to-key">"' + k + '":</span> <span class="to-val">' + esc(v) + '</span></div>').join('') +
      '<div class="to-prompt">}</div>' +
      '<p style="margin-top:14px;color:var(--muted);font-size:13px">Estatísticas de toda a plataforma. Para ver as de um curso (e o certificado), abra o curso e use o botão "estatísticas" no menu.</p>';
    const banner = document.getElementById('certBanner');
    if (banner) banner.hidden = true;
    openModal('statsModal');
    return true;
  }
  /* Conquistas globais: resumo por curso (o detalhe vive no modal do curso). */
  function openGlobalAchievements() {
    if (!isBrowser()) return false;
    const ctx = buildCtxNow();
    const list = document.getElementById('achGrid');
    const sub = document.getElementById('achModalSub');
    if (!list) return false;
    const total = ctx.courses.filter((c) => c.key !== 'licao-dia').reduce((n, c) => n + c.unlocked, 0);
    list.innerHTML = ctx.courses.filter((c) => c.key !== 'licao-dia').map((c) =>
      '<div class="ach-row unlocked"><span class="ach-mark">[ ' + c.unlocked + '/12 ]</span>' +
      '<span class="ach-icon">' + esc(c.icon) + '</span>' +
      '<span class="ach-text"><span class="ach-name">' + esc(c.label) + '</span>' +
      '<span class="ach-desc">' + c.unlocked + ' de 12 conquistas desbloqueadas · ' + c.done + '/' + c.total + ' capítulos</span></span>' +
      '<a class="mini-link" href="#/' + c.key + '" data-close-ach="1">abrir curso →</a></div>').join('');
    if (sub) sub.textContent = '>>> ' + total + ' conquistas desbloqueadas em todos os cursos (de 72 no total)';
    list.querySelectorAll('[data-close-ach]').forEach((a) => {
      a.addEventListener('click', () => { const m = document.getElementById('achModal'); if (m) m.classList.remove('show'); });
    });
    openModal('achModal');
    return true;
  }

  /* Estado de rede: atualiza o aviso offline quando houver #netStatus. */
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', updateNetStatus);
    window.addEventListener('offline', updateNetStatus);
  }

  return {
    VIEW_ORDER, COURSE_ORDER,
    buildCtx, courseProgress, ldToday, recentAchievements,
    homeHTML, cursosHTML, progressoHTML, comoFuncionaHTML, sidebarHTML,
    mount, renderSidebar, openGlobalStats, openGlobalAchievements, updateNetStatus,
  };
});
