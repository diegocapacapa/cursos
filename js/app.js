/* js/app.js — Etapa 2: O MOTOR ÚNICO.
   Substitui os 6 blocos JS quase idênticos do v52 (similaridade 0,92–0,94)
   e o bloco da Lição do Dia por UM motor parametrizado por curso, com UM
   shell HTML e os dados em data/*.js. Particularidades por curso ficam em
   data/manifest.js (runner, conquistas) e js/runners.js / js/minigames.js /
   js/licao-dia.js — nada é duplicado por curso.

   Correções aplicadas aqui (Etapa 1 §2.2):
   1. Navegação por hash #/curso/capitulo + hashchange; ids prefixados por
      curso — o menu não cai mais sempre no Python.
   2. Avaliações com chave curso:capítulo (em js/licao-dia.js).
   3. Tema e fonte GLOBAIS (1 chave cada) — recarregar não volta ao tema da LD.
   4. Streak com data LOCAL America/Sao_Paulo (utils.todayLocalKey), nunca UTC,
      e SÓ por conclusão de atividade válida (decisão Diego 20/12/2026):
      visitar/abrir uma lição não aumenta a sequência.
   5. Sidebar do Snake em ordem sequencial (dados reordenados no extrator).
   6. Banner do certificado atualizado em updateProgress(), não só ao abrir
      Estatísticas.
   7. Anti-farm: quiz persistido (1 XP por pergunta), +25 XP de capítulo só
      na 1ª conclusão, chaptersDone recalculado do progresso, minigame 1 vez.
   8. Dupla conclusão da LD (em js/licao-dia.js).
   9. "Reiniciar progresso" com escopo explícito (só capítulos OU tudo, com
      aviso para exportar backup antes).
   10. Arquivo único dividido: index.html + css/ + js/ + data/ (este motor
      é um arquivo só; um erro de sintaxe nele não mata os dados).
   Nada do NEXUS é tocado; sem Supabase/conta; só localStorage + backup. */
(function () {
  'use strict';

  const S = window.CursosStorage;
  const U = window.CursosUtils;
  const store = window.localStorage;
  const DATA = window.CURSOS_DATA || {};
  const MANIFEST = window.CURSOS_MANIFEST || { courses: [] };
  const COURSES = S.COURSES;
  const XP_PER_LEVEL = 100;
  const FONT_SIZES = [14, 15, 16, 17, 18, 19, 20];
  /* Etapa 3 — visões da plataforma (não são cursos): Início, Cursos e
     "Como funciona?", renderizadas por js/home.js no mesmo shell. Não têm
     progresso próprio, XP nem conquistas: o HUD mostra os totais globais. */
  const VIEWS = ['inicio', 'cursos', 'progresso', 'como-funciona'];
  const VIEW_TITLES = { inicio: 'Início', cursos: 'Cursos', progresso: 'Meu progresso', 'como-funciona': 'Como funciona?' };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  /* ---------- índices de capítulos (para roteamento e paleta) ---------- */
  const allChapters = [];       // {curso, id, legacyId, titulo, grupo, num}
  const byPrefixed = {};        // id prefixado -> capítulo
  const byLegacy = {};          // legacyId -> primeiro capítulo (compat. hash antigo)
  const idMap = {};             // curso -> {legacyId: prefixedId} (migração)
  COURSES.forEach((course) => {
    const d = DATA[course];
    if (!d) return;
    idMap[course] = {};
    d.chapters.forEach((ch) => {
      // Correção 1 (21/12/2026): nº de perguntas do quiz do capítulo, para a
      // Lição do Dia saber quando o quiz já foi todo respondido (fallback de
      // revisão — ver js/licao-dia.js). Campo aditivo, nada muda no roteamento.
      const entry = { curso: course, id: ch.id, legacyId: ch.legacyId, titulo: ch.title, grupo: ch.group, num: ch.num, quiz: (ch.html.match(/class="qblock"/g) || []).length };
      allChapters.push(entry);
      byPrefixed[ch.id] = entry;
      if (!byLegacy[ch.legacyId]) byLegacy[ch.legacyId] = entry;
      idMap[course][ch.legacyId] = ch.id;
    });
  });
  function resolveChapter(course, ref) {
    // ref pode ser id prefixado ou legacyId
    if (!ref) return null;
    if (byPrefixed[ref] && byPrefixed[ref].curso === course) return byPrefixed[ref];
    const d = DATA[course];
    if (!d) return null;
    const hit = d.chapters.find((c) => c.legacyId === ref || c.id === ref);
    return hit ? { curso: course, id: hit.id, legacyId: hit.legacyId, titulo: hit.title, grupo: hit.group, num: hit.num } : null;
  }

  /* ---------- estado ---------- */
  // Etapa 6: activeCourse começa null (não 'python'): route() só chamava
  // renderCourse() quando o curso MUDAVA, então abrir a página direto em
  // #/python (ou recarregar nela) nunca renderizava o curso — a página
  // ficava só com o shell vazio. Com null, a primeira rota sempre renderiza.
  let activeCourse = null;
  let activeView = 'curso'; // 'curso' | 'inicio' | 'cursos' | 'como-funciona'
  let xp = S.readJSON(store, S.K.xp, S.defaultXp());
  let ldApi = null;
  const certShown = {}; // curso -> já celebrou conclusão nesta sessão

  function saveXp() { S.writeJSON(store, S.K.xp, xp); }
  function perCourse(course) {
    if (!xp.perCourse[course]) xp.perCourse[course] = S.defaultPerCourse();
    return xp.perCourse[course];
  }
  function chaptersDone(course) {
    const prog = S.readJSON(store, S.K.progresso(course), {});
    return Object.values(prog).filter(Boolean).length;
  }
  function totalDone() {
    return COURSES.reduce((n, c) => n + chaptersDone(c), 0);
  }
  function totalChapters() { return allChapters.length; }

  /* ---------- toast ---------- */
  let toastTimer = null;
  function showToast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
  }

  /* ---------- tema / fonte globais ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    S.writeStr(store, S.K.tema, theme);
    const b = $('#themeBtn');
    if (b) b.textContent = theme === 'light' ? '🌙 escuro' : '☀️ claro';
  }
  function applyFont() {
    let idx = parseInt(S.readStr(store, S.K.fonte, '2'), 10);
    if (isNaN(idx) || idx < 0 || idx >= FONT_SIZES.length) idx = 2;
    document.documentElement.style.fontSize = FONT_SIZES[idx] + 'px';
    S.writeStr(store, S.K.fonte, String(idx));
    return idx;
  }

  /* ---------- XP / conquistas ---------- */
  const ACH_DEFS = [
    { id: 'primeiro_capitulo', icon: '🌱', name: 'Primeiro passo', desc: 'Conclua seu primeiro capítulo', check: (g) => g.chaptersDone >= 1 },
    { id: 'meio_caminho', icon: '🏃', name: 'Meio do caminho', desc: 'Conclua a metade do curso', check: (g) => g.chaptersDone >= g.meio },
    { id: 'curso_completo', icon: '🎓', name: 'Curso completo', desc: 'Conclua todos os capítulos', check: (g) => g.chaptersDone >= g.completo },
    { id: 'dez_acertos', icon: '🎯', name: 'Mira certeira', desc: 'Acerte 10 exercícios', check: (g) => g.correctAnswers >= 10 },
    { id: 'todos_acertos', icon: '💯', name: 'Sem erros', desc: 'Acerte muitos exercícios', check: (g) => g.correctAnswers >= g.semErros },
    { id: 'sequencia_3', icon: '🔥', name: 'Constância', desc: 'Estude 3 dias seguidos', check: (g) => g.streak >= 3 },
    { id: 'sequencia_7', icon: '🔥', name: 'Uma semana!', desc: 'Estude 7 dias seguidos', check: (g) => g.streak >= 7 },
    { id: 'code_runner', icon: '⚡', name: 'Mãos na massa', desc: 'Execute código 5 vezes', check: (g) => g.codeRuns >= 5 },
    { id: 'code_runner_20', icon: '🚀', name: 'Programador de verdade', desc: 'Execute código muitas vezes', check: (g) => g.codeRuns >= g.codeRuns20 },
    { id: 'nivel_5', icon: '⭐', name: 'Nível 5', desc: 'Alcance o nível 5', check: (g) => U.levelFor(g.xp, XP_PER_LEVEL) >= 5 },
    { id: 'curioso', icon: '🔍', name: 'Curioso', desc: 'Use a busca de capítulos', check: (g) => g.usedSearch },
    { id: 'favoritou', icon: '★', name: 'Organizado', desc: 'Marque um capítulo como favorito', check: (g) => g.usedFavorite },
  ];
  function achConfig(course) {
    const m = MANIFEST.courses.find((c) => c.key === course);
    return m ? m.achievements : null;
  }
  function statsFor(course) {
    const g = perCourse(course);
    const cfg = achConfig(course) || {};
    return Object.assign({}, g, {
      chaptersDone: chaptersDone(course),
      meio: cfg.meio || 9, completo: cfg.completo || 18,
      semErros: cfg.sem_erros || cfg.semErros || 30, codeRuns20: cfg.code_runs_20 || cfg.codeRuns20 || 20,
    });
  }
  function checkAchievements(course) {
    const cfg = achConfig(course);
    if (!cfg) return; // Lição do Dia não tem conquistas
    const g = perCourse(course);
    const st = statsFor(course);
    let newly = null;
    ACH_DEFS.forEach((a) => {
      if (!g.unlocked.includes(a.id) && a.check(st)) { g.unlocked.push(a.id); newly = a; }
    });
    if (newly) { saveXp(); showToast('🏆 Conquista desbloqueada: ' + newly.name); }
  }
  function addXP(course, amount, reason) {
    const g = perCourse(course);
    const before = U.levelFor(g.xp, XP_PER_LEVEL);
    g.xp += amount;
    xp.total = COURSES.filter((c) => c !== 'licao-dia').reduce((n, c) => n + perCourse(c).xp, 0);
    saveXp();
    refreshHUD();
    const after = U.levelFor(g.xp, XP_PER_LEVEL);
    if (after > before) showToast('🎉 Nível ' + after + ' alcançado!');
    checkAchievements(course);
  }
  /* Decisão 1 (Diego, 20/12/2026) — streak SÓ por conclusão de atividade
     válida (concluir capítulo, acertar quiz, resolver minigame, concluir a
     Lição do Dia — esta última tem seu próprio streak, em licao-dia.js).
     Visitar o site ou abrir uma lição NÃO aumenta a sequência: por isso
     esta função só é chamada a partir de eventos de conclusão, nunca na
     renderização/troca de curso. O campo lastVisitDate legado é mantido
     (migração), mas não alimenta mais o streak. */
  function recordActivityDay(course) {
    const g = perCourse(course);
    const today = U.todayLocalKey();
    if (g.lastActivityDate === today) return;
    if (g.lastActivityDate) {
      const last = new Date(g.lastActivityDate + 'T00:00:00');
      const now = new Date(today + 'T00:00:00');
      const diff = Math.round((now - last) / 86400000);
      g.streak = diff === 1 ? g.streak + 1 : 1;
    } else g.streak = 1;
    g.lastActivityDate = today;
    saveXp();
  }

  /* ---------- HUD (sidebar + dashboard global) ---------- */
  function refreshHUD() {
    const isLD = activeCourse === 'licao-dia';
    let level, xpText, streak;
    if (activeView !== 'curso') {
      // Etapa 3 — numa visão da plataforma o HUD mostra os TOTAIS globais
      // (não há XP "do Início"): nível global, XP total e melhor sequência.
      level = U.levelFor(xp.total, XP_PER_LEVEL);
      xpText = xp.total + ' XP';
      const ld = S.readJSON(store, S.K.licaoDia, { xp: { streak: 0 } });
      streak = Math.max.apply(null, COURSES.filter((c) => c !== 'licao-dia')
        .map((c) => perCourse(c).streak).concat([(ld.xp && ld.xp.streak) || 0, 0]));
    } else if (isLD) {
      const ld = S.readJSON(store, S.K.licaoDia, { xp: { xp: 0, streak: 0 } });
      level = U.levelFor(ld.xp.xp, XP_PER_LEVEL);
      xpText = ld.xp.xp + ' XP';
      streak = ld.xp.streak;
    } else {
      const g = perCourse(activeCourse);
      level = U.levelFor(g.xp, XP_PER_LEVEL);
      xpText = g.xp + ' XP';
      streak = g.streak;
    }
    const lv = $('#levelVal'), xv = $('#xpVal'), sv = $('#streakVal'), bf = $('#xpBarFill');
    if (lv) lv.textContent = 'nível ' + level;
    if (xv) xv.textContent = xpText;
    if (sv) { sv.textContent = '🔥 ' + streak + 'd'; sv.classList.toggle('sl-zero', streak === 0); }
    if (bf) {
      // Etapa 3 — numa visão, a barra mostra o progresso do nível global.
      const cur = activeView !== 'curso' ? xp.total
        : isLD ? S.readJSON(store, S.K.licaoDia, { xp: { xp: 0 } }).xp.xp : perCourse(activeCourse).xp;
      bf.style.width = (cur % XP_PER_LEVEL) + '%';
    }
    const dash = $('#dashGlobal');
    if (dash) {
      dash.innerHTML = 'XP total: <b>' + xp.total + '</b> · nível <b>' + U.levelFor(xp.total, XP_PER_LEVEL) +
        '</b> · <b>' + totalDone() + '/' + totalChapters() + '</b> capítulos concluídos em todos os cursos';
    }
    updateProgress(false);
    if (activeView !== 'curso') {
      // Etapa 3 — o anel da sidebar mostra o progresso GLOBAL (todos os
      // cursos somados); updateProgress() não roda nas visões (não há
      // capítulos na página), então o anel é ajustado aqui.
      const pct = totalChapters() ? Math.round(totalDone() / totalChapters() * 100) : 0;
      const ringFg = $('#ringFg'), ringPct = $('#ringPct');
      if (ringFg) ringFg.style.strokeDashoffset = 113 - (113 * pct / 100);
      if (ringPct) ringPct.textContent = pct + '%';
    }
  }

  /* ---------- progresso ---------- */
  function progressOf(course) { return S.readJSON(store, S.K.progresso(course), {}); }
  function updateProgress(save) {
    // Etapa 3 — nas visões da plataforma não há capítulos na página:
    // o progresso global é mostrado pelo anel no fim de refreshHUD().
    if (activeView !== 'curso') return;
    const course = activeCourse;
    const main = $('#main');
    if (!main) return;
    const boxes = Array.from(main.querySelectorAll('.marker-done input'));
    const prog = progressOf(course);
    const total = boxes.length;
    let done = 0;
    boxes.forEach((b) => {
      const key = b.dataset.mark;
      if (prog[key]) { b.checked = true; done++; }
      const nav = document.querySelector('.navlink[data-target="' + key + '"]');
      if (nav) nav.classList.toggle('done', !!prog[key]);
    });
    const pct = total ? Math.round(done / total * 100) : 0;
    const fill = $('#progressFill'), label = $('#progressLabel'),
      ringFg = $('#ringFg'), ringPct = $('#ringPct');
    if (fill) fill.style.width = pct + '%';
    if (label) label.textContent = done + ' de ' + total + (course === 'licao-dia' ? ' seções concluídas' : ' capítulos concluídos');
    if (ringFg) ringFg.style.strokeDashoffset = 113 - (113 * pct / 100);
    if (ringPct) ringPct.textContent = pct + '%';
    $$('.navgroup').forEach((g) => {
      const links = g.querySelectorAll('.navlink');
      const doneCount = Array.from(links).filter((l) => progressOf(course)[l.dataset.target]).length;
      const gc = g.querySelector('.gcount');
      const gf = g.querySelector('.gprogress-fill');
      if (gc) gc.textContent = doneCount + '/' + links.length;
      if (gf) gf.style.width = (doneCount / links.length * 100) + '%';
    });
    // Bug §2.2.6: o banner do certificado é atualizado AQUI (a cada mudança
    // de progresso), não só ao abrir Estatísticas.
    const banner = $('#certBanner');
    if (banner) {
      const cfg = achConfig(course);
      banner.hidden = !(cfg && done === total && total > 0);
    }
    if (cfgDone(course) && !certShown[course]) {
      certShown[course] = true;
      showToast('🎓 Você concluiu todos os capítulos! Seu certificado está pronto.');
    }
  }
  function cfgDone(course) {
    const cfg = achConfig(course);
    if (!cfg) return false;
    return chaptersDone(course) >= (cfg.completo || cfg.total_capitulos || 0) && chaptersDone(course) > 0;
  }
  function onChapterToggle(course, chapterId, checked) {
    const prog = progressOf(course);
    const was = !!prog[chapterId];
    prog[chapterId] = checked;
    if (!checked) delete prog[chapterId];
    S.writeJSON(store, S.K.progresso(course), prog);
    if (checked && !was && !S.chapterXpAwarded(store, course, chapterId)) {
      // Etapa 6 (bug: farm de +25 ao desmarcar/remarcar): markChapterXpAwarded
      // grava no localStorage, mas addXP/saveXp reescreve cursos_v2_xp a
      // partir do objeto `xp` em memória — que não tinha o award e o apagava.
      // Sincroniza a memória ANTES de addXP, senão o 2º check premiava de novo.
      S.markChapterXpAwarded(store, course, chapterId);
      xp.awardedChapters = xp.awardedChapters || {};
      xp.awardedChapters[course] = xp.awardedChapters[course] || [];
      if (xp.awardedChapters[course].indexOf(chapterId) < 0) xp.awardedChapters[course].push(chapterId);
      addXP(course, 25, 'chapter');
    }
    if (checked && !was) recordActivityDay(course); // streak só por conclusão
    refreshHUD();
    showToast('Progresso salvo');
  }

  /* ---------- renderização do curso ativo ---------- */
  function renderSidebar(course) {
    const d = DATA[course];
    $('#brandMark').textContent = d.mark;
    $('#brandTitle').textContent = d.title;
    $('#brandSub').textContent = d.subtitle;
    $('#tmark').textContent = d.tmark;
    $('#searchbox').placeholder = course === 'snake' ? 'Filtrar lições...' : course === 'licao-dia' ? 'Filtrar seções...' : 'Filtrar capítulos...';
    const collapsed = S.readJSON(store, S.K.grupos(course), {});
    const favs = S.readJSON(store, S.K.favoritos(course), {});
    const nav = $('#navscroll');
    nav.innerHTML = d.groups.map((g) => {
      const links = g.chapters.map((id) => {
        const ch = byPrefixed[id];
        return '<a class="navlink" data-target="' + id + '" href="#/' + course + '/' + id + '">' +
          '<span class="idx">' + (ch.num || '') + '</span><span class="lbl">' + U.esc(ch.titulo) + '</span>' +
          '<span class="check">✓</span><span class="star" data-star="' + id + '">★</span></a>';
      }).join('');
      return '<div class="navgroup' + (collapsed[g.slug] ? ' collapsed' : '') + '" data-group="' + U.esc(g.slug) + '">' +
        '<button class="navgroup-head"><span class="chev">▾</span><span class="glabel">' + U.esc(g.label) + '</span><span class="gcount">0/0</span></button>' +
        '<div class="gprogress"><div class="gprogress-fill"></div></div>' +
        '<div class="navgroup-body">' + links + '</div></div>';
    }).join('');
    // favoritos / grupos / filtro
    applyFavorites(course);
    // Etapa 3 — o modo home esconde o filtro de favoritos; ao voltar para
    // um curso ele volta a aparecer.
    const favBtnEl = $('#favBtn');
    if (favBtnEl) favBtnEl.style.display = '';
    nav.querySelectorAll('.navgroup').forEach((g) => {
      g.querySelector('.navgroup-head').addEventListener('click', () => {
        g.classList.toggle('collapsed');
        const c = S.readJSON(store, S.K.grupos(course), {});
        c[g.dataset.group] = g.classList.contains('collapsed');
        S.writeJSON(store, S.K.grupos(course), c);
      });
    });
    nav.querySelectorAll('.star[data-star]').forEach((s) => {
      s.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(course, s.dataset.star); });
    });
    // botões de conquistas/estatísticas só existem nos 6 cursos (LD não tem)
    const hasAch = !!achConfig(course);
    $('#achBtn').style.display = hasAch ? '' : 'none';
    $('#statsBtn').style.display = hasAch ? '' : 'none';
    // continuar de onde parou
    const last = S.readJSON(store, S.K.ultimo(course), {});
    const cb = $('#continueBtn'), cc = $('#continueChap');
    if (last && last.id) {
      cc.textContent = last.title || last.id;
      cb.classList.add('show');
      cb.onclick = () => navigate(course, last.id, true);
    } else {
      cc.textContent = course === 'licao-dia' ? 'Lição de hoje' : 'Começar do início';
      cb.classList.add('show');
      cb.onclick = () => { const first = DATA[course].chapters[0]; if (first) navigate(course, first.id, true); };
    }
    updateProgress(false);
  }
  function applyFavorites(course) {
    const favs = S.readJSON(store, S.K.favoritos(course), {});
    $$('.star[data-star]').forEach((s) => s.classList.toggle('on', !!favs[s.dataset.star]));
    $$('.topic-star[data-star-target]').forEach((s) => s.classList.toggle('on', !!favs[s.dataset.starTarget]));
  }
  function toggleFavorite(course, key) {
    const favs = S.readJSON(store, S.K.favoritos(course), {});
    favs[key] = !favs[key];
    if (!favs[key]) delete favs[key];
    S.writeJSON(store, S.K.favoritos(course), favs);
    applyFavorites(course);
    if (favs[key]) {
      const g = perCourse(course);
      if (!g.usedFavorite) { g.usedFavorite = true; saveXp(); checkAchievements(course); }
    }
  }

  function renderMain(course) {
    const d = DATA[course];
    const main = $('#main');
    const sections = d.chapters.map((ch) =>
      '<section class="topic" data-group="' + U.esc(ch.group) + '" data-title="' + U.esc(ch.title) +
      '" id="' + ch.id + '">' + ch.html + '</section>').join('\n');
    main.innerHTML =
      '<div class="crumbbar" id="crumbbar"><span class="cg" id="crumbGroup">Início</span><span class="sep">/</span><span class="cc" id="crumbChap">visão geral</span></div>' +
      d.heroHtml + '\n' + sections + '\n' + (d.footerHtml || '');
    bindMain(course);
  }

  function bindMain(course) {
    const main = $('#main');
    // placeholders de saída + status dos codeblocks (com o curso, para o
    // rótulo honesto "Ver saída demonstrativa" em Java/Snake/LD)
    if (window.CursosRunners) window.CursosRunners.placeholderOuts(main, course);
    // solução dos desafios
    main.querySelectorAll('.solution-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const box = btn.nextElementSibling;
        const hidden = box.hidden;
        box.hidden = !hidden;
        btn.textContent = hidden ? 'Ocultar solução' : 'Ver uma solução possível';
      });
    });
    // progresso (checkbox)
    main.querySelectorAll('.marker-done input').forEach((b) => {
      b.addEventListener('change', () => onChapterToggle(course, b.dataset.mark, b.checked));
    });
    // favoritos no capítulo
    main.querySelectorAll('.topic-star[data-star-target]').forEach((s) => {
      s.addEventListener('click', () => toggleFavorite(course, s.dataset.starTarget));
    });
    applyFavorites(course);
    // quiz (anti-farm: resposta persistida)
    bindQuizzes(course, main);
    // minigames: embutidos no HTML (só o Snake tem) + orientados a dados
    // (data/minigames.js, os 5 cursos — Etapa 5). Mesmo motor, mesma
    // recompensa (+10 XP, 1 vez, na chave cursos_v2_minigame).
    if (window.CursosMinigames) {
      const mgEngine = {
        minigameDone: (c, id) => !!S.readJSON(store, S.K.minigame, {})[c + ':' + id],
        onMinigameSolved: (c, id) => {
          const mg = S.readJSON(store, S.K.minigame, {});
          mg[c + ':' + id] = true;
          S.writeJSON(store, S.K.minigame, mg);
          const g = perCourse(c);
          g.correctAnswers += 1;
          recordActivityDay(c); // streak só por conclusão
          addXP(c, 10, 'minigame');
        },
      };
      window.CursosMinigames.initMinigames(main, course, mgEngine);
      if (window.CURSOS_MINIGAMES) window.CursosMinigames.initDataMinigames(main, course, window.CURSOS_MINIGAMES, mgEngine);
    }
    // botões do hero
    const resetBtn = main.querySelector('#resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', () => resetProgress(course));
    const heroPalette = main.querySelector('#paletteBtnHero');
    if (heroPalette) heroPalette.addEventListener('click', openPalette);
    // links internos curso->capítulo (Aprofunde-se, LD, avaliações)
    main.querySelectorAll('a[data-curso-link]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(a.dataset.cursoLink, a.dataset.capitulo, true);
      });
    });
    // observador: link ativo / breadcrumb / último visitado
    setupObserver(course, main);
    updateProgress(false);
    if (course === 'licao-dia' && window.CursosLicaoDia) {
      ldApi = window.CursosLicaoDia.init({
        root: main, store, storage: S, utils: U, allChapters,
        navigate: (c, ref, scroll) => navigate(c, ref, scroll),
        toast: showToast, onLdChange: () => refreshHUD(),
      });
    } else ldApi = null;
  }

  function bindQuizzes(course, main) {
    main.querySelectorAll('.quiz').forEach((quiz) => {
      const section = quiz.closest('section.topic');
      const chapterId = section ? section.id : '';
      const qblocks = Array.from(quiz.querySelectorAll('.qblock'));
      const nextBtn = quiz.querySelector('.next-q-btn');
      const counterNow = quiz.querySelector('.qc-now');
      let current = 0;
      // restaura respostas já dadas (persistidas) — sem XP de novo
      qblocks.forEach((block, qi) => {
        const answered = S.quizAlreadyAnswered(store, course, chapterId, qi);
        if (!answered) return;
        const rec = S.readJSON(store, S.K.quiz, {})[S.quizKey(course, chapterId, qi)];
        const opts = block.querySelectorAll('.opt');
        const fb = block.querySelector('.feedback');
        opts.forEach((o) => {
          o.disabled = true;
          if (o.dataset.correct === 'true') o.classList.add('correct');
          else if (rec && !rec.correct && o.dataset.correct !== 'true') o.classList.add('wrong');
        });
        if (fb) {
          fb.style.display = 'block';
          // Parte E: mostra a explicação (data-explain) também ao restaurar
          // uma resposta já dada — era assim no original v52 e se perdeu na
          // extração da Etapa 2. O estilo .q-explain já existia no CSS.
          const explain = block.dataset.explain || '';
          const exHtml = explain ? '<span class="q-explain">' + U.esc(explain) + '</span>' : '';
          fb.innerHTML = (rec && rec.correct ? 'Você já respondeu certo (+10 XP na época).' : 'Você já respondeu — a certa está em verde.') + exHtml;
        }
        const hb = block.querySelector('.hint-btn');
        if (hb) hb.disabled = true;
      });
      current = qblocks.findIndex((b, qi) => !S.quizAlreadyAnswered(store, course, chapterId, qi));
      if (current < 0) current = 0;
      qblocks.forEach((b, i) => { b.hidden = i !== current; });
      if (counterNow) counterNow.textContent = String(current + 1);

      qblocks.forEach((block, qi) => {
        const opts = block.querySelectorAll('.opt');
        const feedback = block.querySelector('.feedback');
        const hintBtn = block.querySelector('.hint-btn');
        const hintText = block.querySelector('.hint-text');
        if (hintBtn) hintBtn.addEventListener('click', () => {
          hintText.textContent = '💡 ' + hintBtn.dataset.hint;
          hintText.classList.add('shown');
          hintBtn.disabled = true;
        });
        opts.forEach((opt) => {
          opt.addEventListener('click', () => {
            if (S.quizAlreadyAnswered(store, course, chapterId, qi)) return;
            const isCorrect = opt.dataset.correct === 'true';
            if (!S.recordQuizAnswer(store, course, chapterId, qi, isCorrect)) return;
            opts.forEach((o) => {
              o.disabled = true;
              if (o.dataset.correct === 'true') o.classList.add('correct');
              else if (o === opt) o.classList.add('wrong');
            });
            feedback.style.display = 'block';
            const g = perCourse(course);
            // Parte E: explicação da resposta (data-explain, já presente no
            // Snake e agora em todos os cursos) — certa ou errada, o aluno
            // lê o porquê. Restaurado do original v52 (perdido na Etapa 2).
            const explain = block.dataset.explain || '';
            const exHtml = explain ? '<span class="q-explain">' + U.esc(explain) + '</span>' : '';
            if (isCorrect) {
              g.correctAnswers += 1;
              feedback.innerHTML = 'Isso mesmo! <span class="xp-pop">+10 XP</span>' + exHtml;
              recordActivityDay(course); // streak só por conclusão
              addXP(course, 10, 'correct');
            } else {
              g.wrongAnswers += 1;
              saveXp();
              feedback.innerHTML = 'Não foi essa — a resposta certa está marcada em verde.' + exHtml;
            }
            const isLast = (qi === qblocks.length - 1);
            if (!isLast) {
              if (nextBtn) nextBtn.hidden = false;
            } else if (section) {
              const box = section.querySelector('.marker-done input');
              if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event('change')); }
            }
          });
        });
      });
      if (nextBtn) nextBtn.addEventListener('click', () => {
        qblocks[current].hidden = true;
        current += 1;
        qblocks[current].hidden = false;
        if (counterNow) counterNow.textContent = String(current + 1);
        nextBtn.hidden = true;
      });
    });
  }

  let observer = null;
  function setupObserver(course, main) {
    if (observer) observer.disconnect();
    const sections = main.querySelectorAll('section.topic');
    if (typeof IntersectionObserver === 'undefined') return;
    observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        $$('.navlink').forEach((l) => l.classList.toggle('active', l.dataset.target === id));
        const cg = $('#crumbGroup'), cc = $('#crumbChap');
        if (cg) cg.textContent = entry.target.dataset.group;
        if (cc) cc.textContent = entry.target.dataset.title;
        S.writeJSON(store, S.K.ultimo(course), { id, title: entry.target.dataset.title });
      });
    }, { rootMargin: '-15% 0px -70% 0px' });
    sections.forEach((s) => observer.observe(s));
  }

  /* ---------- reset com escopo explícito (bug §2.2.9) ---------- */
  function resetProgress(course) {
    const d = DATA[course];
    const done = chaptersDone(course);
    if (!window.confirm('Reiniciar o progresso de "' + d.title + '"?\n\nOK = apagar SÓ os ' + done + ' capítulo(s) concluído(s).\nXP, conquistas, favoritos e nome do certificado FICAM.\n\nPara apagar TUDO (incluindo XP), use o botão "Zerar tudo" dentro de Estatísticas — e exporte um backup antes, no rodapé do menu.')) return;
    S.writeJSON(store, S.K.progresso(course), {});
    xp.awardedChapters[course] = [];
    saveXp();
    renderCourse(course, false);
    showToast('Progresso de capítulos reiniciado (XP mantido)');
  }
  function resetAll(course) {
    const d = DATA[course];
    if (!window.confirm('ZERAR TUDO de "' + d.title + '"?\n\nIsso apaga capítulos, XP, conquistas, favoritos e nome do certificado deste curso.\n\nRecomendado: exporte um backup antes (rodapé do menu > Exportar backup).\n\nContinuar?')) return;
    [S.K.progresso(course), S.K.favoritos(course), S.K.grupos(course), S.K.ultimo(course), S.K.certNome(course)].forEach((k) => { try { store.removeItem(k); } catch (e) {} });
    xp.perCourse[course] = S.defaultPerCourse();
    xp.awardedChapters[course] = [];
    xp.total = COURSES.filter((c) => c !== 'licao-dia').reduce((n, c) => n + perCourse(c).xp, 0);
    saveXp();
    renderCourse(course, false);
    showToast('Tudo zerado neste curso');
  }

  /* ---------- modais: conquistas / estatísticas / certificado ---------- */
  function openModal(id) { const el = document.getElementById(id); if (el) el.classList.add('show'); }
  function closeModal(id) { const el = document.getElementById(id); if (el) el.classList.remove('show'); }
  function renderAchievements(course) {
    const cfg = achConfig(course);
    if (!cfg) return;
    const g = perCourse(course);
    const list = $('#achGrid');
    list.innerHTML = ACH_DEFS.map((a) => {
      const unlocked = g.unlocked.includes(a.id);
      return '<div class="ach-row' + (unlocked ? ' unlocked' : '') + '">' +
        '<span class="ach-mark">[' + (unlocked ? '✓' : ' ') + ']</span>' +
        '<span class="ach-icon">' + a.icon + '</span>' +
        '<span class="ach-text"><span class="ach-name">' + a.name + '</span>' +
        '<span class="ach-desc">' + a.desc + '</span></span></div>';
    }).join('');
    $('#achModalSub').textContent = g.unlocked.length + ' de ' + ACH_DEFS.length + ' desbloqueadas';
  }
  function renderStats(course) {
    const st = statsFor(course);
    const totalAnswers = st.correctAnswers + st.wrongAnswers;
    const accuracy = totalAnswers > 0 ? Math.round(st.correctAnswers / totalAnswers * 100) : 0;
    const rows = [
      ['xp_total_global', xp.total],
      ['xp_curso', st.xp],
      ['nivel_global', U.levelFor(xp.total, XP_PER_LEVEL)],
      ['nivel_curso', U.levelFor(st.xp, XP_PER_LEVEL)],
      ['sequencia_dias', st.streak],
      ['capitulos_concluidos', st.chaptersDone + ' / ' + (achConfig(course).total_capitulos || achConfig(course).completo || 0)],
      ['acerto_exercicios', accuracy + '%'],
      ['codigos_executados', st.codeRuns],
    ];
    $('#statGrid').innerHTML = '<div class="to-prompt">&gt;&gt;&gt; {</div>' +
      rows.map(([k, v]) => '<div class="to-line">&nbsp;&nbsp;<span class="to-key">"' + k + '":</span> <span class="to-val">' + v + '</span></div>').join('') +
      '<div class="to-prompt">}</div>' +
      '<div style="margin-top:14px"><button class="reset" id="resetAllBtn" style="background:none;border:1px solid var(--line);color:var(--muted);border-radius:3px;padding:6px 12px;cursor:pointer;">zerar tudo deste curso</button></div>';
    const rb = $('#resetAllBtn');
    if (rb) rb.addEventListener('click', () => { closeModal('statsModal'); resetAll(course); });
    const banner = $('#certBanner');
    if (banner) banner.hidden = !(st.chaptersDone >= (achConfig(course).completo || 0) && st.chaptersDone > 0);
  }
  function openCertificate(course) {
    const d = new Date();
    $('#certDate').textContent = 'concluído em ' + d.toLocaleDateString('pt-BR');
    const nameEl = $('#certName');
    const saved = S.readStr(store, S.K.certNome(course), null);
    nameEl.textContent = saved || 'Seu nome aqui';
    $('#certSub').textContent = DATA[course].title + ' — ' + DATA[course].subtitle;
    closeModal('statsModal');
    openModal('certModal');
  }

  /* ---------- busca / paleta GLOBAL (todos os cursos) ---------- */
  let favOnly = false;
  function applyNavFilter() {
    const q = ($('#searchbox').value || '').trim().toLowerCase();
    const favs = S.readJSON(store, S.K.favoritos(activeCourse), {});
    if (q.length > 0) {
      const g = perCourse(activeCourse);
      if (!g.usedSearch) { g.usedSearch = true; saveXp(); checkAchievements(activeCourse); }
    }
    $$('.navlink').forEach((l) => {
      const passFav = !favOnly || favs[l.dataset.target];
      // Etapa 6: busca casa também com o id do capítulo (ex.: "loops" acha
      // "Laços de repetição", cujo título não contém a palavra em inglês).
      const hay = (l.textContent + ' ' + (l.dataset.target || '')).toLowerCase();
      l.classList.toggle('hidden', (q.length > 0 && hay.indexOf(q) < 0) || !passFav);
    });
    $$('.navgroup').forEach((g) => {
      const visible = g.querySelectorAll('.navlink:not(.hidden)').length;
      g.classList.toggle('hidden', visible === 0);
      if (q.length > 0) g.classList.remove('collapsed');
    });
  }
  let paletteSel = 0, paletteFiltered = allChapters;
  function renderPalette() {
    const q = ($('#paletteInput').value || '').trim().toLowerCase();
    paletteFiltered = allChapters.filter((c) =>
      c.titulo.toLowerCase().includes(q) || c.grupo.toLowerCase().includes(q) ||
      // Etapa 6: a paleta também casa com o id/legacyId (ex.: "loops").
      (c.id && c.id.toLowerCase().includes(q)) || (c.legacyId && c.legacyId.toLowerCase().includes(q)) ||
      (COURSE_LABELS[c.curso] || c.curso).toLowerCase().includes(q));
    const res = $('#paletteResults');
    if (!paletteFiltered.length) {
      res.innerHTML = '<div class="palette-empty">Nenhum capítulo encontrado.</div>';
      return;
    }
    paletteSel = Math.min(paletteSel, paletteFiltered.length - 1);
    res.innerHTML = paletteFiltered.map((c, i) =>
      '<div class="palette-item' + (i === paletteSel ? ' sel' : '') + '" data-course="' + c.curso + '" data-id="' + c.id + '" data-i="' + i + '">' +
      '<span class="pi-idx">' + (c.num || '') + '</span><span>' + U.esc(c.titulo) + '</span>' +
      '<span class="pi-group">' + U.esc(COURSE_LABELS[c.curso] || c.curso) + ' · ' + U.esc(c.grupo) + '</span></div>').join('');
  }
  const COURSE_LABELS = { python: 'Python', html: 'HTML', css: 'CSS', js: 'JavaScript', java: 'Java', snake: 'Curso Snake', 'licao-dia': 'Lição do Dia' };
  function openPalette() {
    $('#paletteOverlay').classList.add('show');
    $('#paletteInput').value = '';
    paletteSel = 0;
    renderPalette();
    setTimeout(() => $('#paletteInput').focus(), 30);
  }
  function closePalette() { $('#paletteOverlay').classList.remove('show'); }
  function goToPaletteItem(item) {
    if (!item) return;
    closePalette();
    navigate(item.dataset.course, item.dataset.id, true);
  }

  /* ---------- roteamento ---------- */
  function navigate(course, ref, scroll) {
    const ch = ref ? resolveChapter(course, ref) : null;
    const targetHash = U.buildHash(course, ch ? ch.id : null);
    if (window.location.hash === targetHash) {
      if (scroll !== false) scrollToChapter(course, ch ? ch.id : null);
      return;
    }
    window.location.hash = targetHash; // dispara hashchange -> route()
    if (scroll !== false && ch) setTimeout(() => scrollToChapter(course, ch.id), 60);
  }
  function scrollToChapter(course, chapterId) {
    if (course !== activeCourse) return;
    if (!chapterId) { window.scrollTo(0, 0); return; }
    const el = document.getElementById(chapterId);
    if (el) el.scrollIntoView();
    else {
      const hero = document.getElementById(course + '-topo');
      if (hero) hero.scrollIntoView();
    }
  }
  function route() {
    const known = {};
    allChapters.forEach((c) => {
      known[c.id] = { course: c.curso, id: c.id };
      // hash antigo "#variaveis": o primeiro curso vence (Python), igual ao
      // comportamento original (primeiro match do DOM). parseHash espera
      // {course, id} — as entradas de allChapters usam `curso`, não `course`
      // (bug da Etapa 6: o mapa era passado com `curso` e parseHash lia
      // hit.course === undefined, caindo na home em vez do capítulo).
      if (!known[c.legacyId]) known[c.legacyId] = { course: c.curso, id: c.id };
    });
    const parsed = U.parseHash(window.location.hash, known);
    // Etapa 3 — hash vazio abre a página inicial; #/inicio, #/cursos e
    // #/como-funciona são visões da plataforma (js/home.js), não cursos.
    if (!parsed.course) { renderView('inicio'); return; }
    if (VIEWS.indexOf(parsed.course) >= 0) { renderView(parsed.course); return; }
    let course = parsed.course && DATA[parsed.course] ? parsed.course : 'python';
    if (parsed.course && !DATA[parsed.course] && parsed.chapter) {
      // hash antigo "#variaveis": parseHash já resolveu curso via known
      course = parsed.course;
    }
    if (course !== activeCourse) renderCourse(course, false);
    if (parsed.chapter) {
      const ch = resolveChapter(course, parsed.chapter) || byPrefixed[parsed.chapter];
      if (ch) {
        // Etapa 6: normaliza o hash para o canônico (#variaveis ou
        // #/js/variaveis viram #/python/python-variaveis). replaceState não
        // dispara hashchange nem cria entrada no histórico.
        const canon = U.buildHash(course, ch.id);
        if (window.location.hash !== canon) { try { history.replaceState(null, '', canon); } catch (e) {} }
        setTimeout(() => scrollToChapter(course, ch.id), 60);
      }
    } else {
      const canon = '#/' + course;
      if (window.location.hash !== canon) { try { history.replaceState(null, '', canon); } catch (e) {} }
      window.scrollTo(0, 0);
    }
  }

  function renderCourse(course, scrollTop) {
    activeCourse = course;
    activeView = 'curso';
    window.__activeCourse = course;
    document.title = (DATA[course] ? DATA[course].title : 'Curso') + ' — Meus Cursos';
    const app = $('#app');
    app.dataset.course = course;
    $$('.cs-item').forEach((b) => {
      const on = b.dataset.courseBtn === course;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    renderSidebar(course);
    renderMain(course);
    refreshHUD();
    if (scrollTop !== false) window.scrollTo(0, 0);
  }

  /* ---------- Etapa 3 — visões da plataforma ---------- */
  function renderView(view) {
    activeView = view;
    activeCourse = view; // sem curso ativo; refreshHUD/updateProgress tratam
    window.__activeCourse = view;
    document.title = VIEW_TITLES[view] + ' — Meus Cursos';
    if (observer) observer.disconnect(); // as seções do curso anterior sumiram
    ldApi = null;
    // limpa filtro de busca/favoritos do modo curso (a sidebar home tem
    // navegação própria; o filtro voltaria a esconder links sem data-target)
    favOnly = false;
    const fb = $('#favBtn');
    if (fb) fb.classList.remove('active');
    const sb = $('#searchbox');
    if (sb) sb.value = '';
    $$('.cs-item').forEach((b) => {
      const on = b.dataset.courseBtn === view;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const app = $('#app');
    app.dataset.course = view;
    if (window.CursosHome) window.CursosHome.renderSidebar(view);
    const ok = window.CursosHome ? window.CursosHome.mount(view) : false;
    if (!ok) {
      // js/home.js indisponível: cai para o curso Python em vez de deixar
      // a página em branco (o erro detalhado aparece no console).
      console.error('CursosHome indisponível; voltando ao Python.');
      renderCourse('python', false);
      return;
    }
    refreshHUD();
  }

  /* ---------- backup export/import ---------- */
  function exportBackup() {
    const data = S.exportBackup(store);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cursos-backup-v2-' + U.todayLocalKey() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('Backup exportado');
  }
  function importBackupFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let parsed = null;
      try { parsed = JSON.parse(reader.result); } catch (e) { parsed = null; }
      const res = S.importBackup(store, parsed);
      if (!res.ok) { window.alert(res.error); return; }
      xp = S.readJSON(store, S.K.xp, S.defaultXp());
      renderCourse(activeCourse, false);
      showToast('Backup importado (' + res.written + ' chaves)');
    };
    reader.readAsText(file);
  }

  /* ---------- boot ---------- */
  function boot() {
    // Migração v1 -> v2 (uma vez; chaves antigas NUNCA apagadas aqui).
    const meta = S.readJSON(store, S.K.meta, null);
    let report = meta;
    let migratedNow = false;
    if (!meta) {
      try { report = S.migrate(store, idMap); migratedNow = true; }
      catch (e) { console.error('Migração falhou:', e); report = { legacyKeysFound: [], warnings: ['Migração falhou: ' + (e.message || e)], validated: false }; }
    }
    // Tema/fonte globais (remodelação 21/12/2026: o tema padrão passou a ser o claro)
    applyTheme(S.readStr(store, S.K.tema, 'light'));
    applyFont();
    xp = S.readJSON(store, S.K.xp, S.defaultXp());

    // Banner de migração (informativo, dispensável). Etapa 6: mostra SÓ
    // quando a migração acabou de acontecer neste carregamento — antes, o
    // banner lia o meta persistido e reaparecia em TODOS os reloads.
    if (migratedNow && report && report.legacyKeysFound && report.legacyKeysFound.length > 0) {
      const b = $('#migBanner');
      if (b) {
        const w = report.warnings && report.warnings.length ? ' Atenção: ' + report.warnings.join(' ') : '';
        b.innerHTML = '<b>Seus dados foram migrados para o novo formato (v2).</b> ' +
          report.legacyKeysFound.length + ' chaves antigas encontradas; XP total: ' + (report.counts.xpTotal || 0) +
          '. As chaves antigas foram mantidas como backup.' + U.esc(w) +
          ' <button id="migDismiss" type="button">entendi</button>';
        b.hidden = false;
        const d = $('#migDismiss');
        if (d) d.addEventListener('click', () => { b.hidden = true; });
      }
    }

    // Switcher
    $$('.cs-item').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.courseBtn, null, true));
    });
    // Tema/fonte
    $('#themeBtn').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
    $('#fontDecBtn').addEventListener('click', () => {
      let idx = applyFont();
      idx = Math.max(0, idx - 1);
      S.writeStr(store, S.K.fonte, String(idx));
      applyFont();
    });
    $('#fontIncBtn').addEventListener('click', () => {
      let idx = applyFont();
      idx = Math.min(FONT_SIZES.length - 1, idx + 1);
      S.writeStr(store, S.K.fonte, String(idx));
      applyFont();
    });
    // Busca / favoritos
    $('#searchbox').addEventListener('input', applyNavFilter);
    $('#favBtn').addEventListener('click', function () {
      favOnly = !favOnly;
      this.classList.toggle('active', favOnly);
      applyNavFilter();
    });
    // Paleta
    $('#paletteBtn').addEventListener('click', openPalette);
    $('#paletteBtnMobile').addEventListener('click', openPalette);
    $('#paletteOverlay').addEventListener('click', (e) => { if (e.target.id === 'paletteOverlay') closePalette(); });
    $('#paletteInput').addEventListener('input', renderPalette);
    $('#paletteResults').addEventListener('click', (e) => {
      const item = e.target.closest('.palette-item');
      if (item) goToPaletteItem(item);
    });
    // Modais
    // Etapa 3 — nas visões da plataforma os botões mostram os resumos
    // GLOBAIS (js/home.js); dentro de um curso, o detalhe daquele curso.
    $('#achBtn').addEventListener('click', () => {
      if (activeView !== 'curso' && window.CursosHome) window.CursosHome.openGlobalAchievements();
      else { renderAchievements(activeCourse); openModal('achModal'); }
    });
    $('#statsBtn').addEventListener('click', () => {
      if (activeView !== 'curso' && window.CursosHome) window.CursosHome.openGlobalStats();
      else { renderStats(activeCourse); openModal('statsModal'); }
    });
    $('#achModalClose').addEventListener('click', () => closeModal('achModal'));
    $('#statsModalClose').addEventListener('click', () => closeModal('statsModal'));
    $('#achModal').addEventListener('click', (e) => { if (e.target.id === 'achModal') closeModal('achModal'); });
    $('#statsModal').addEventListener('click', (e) => { if (e.target.id === 'statsModal') closeModal('statsModal'); });
    $('#certOpenBtn').addEventListener('click', () => openCertificate(activeCourse));
    $('#certModalClose').addEventListener('click', () => closeModal('certModal'));
    $('#certModal').addEventListener('click', (e) => { if (e.target.id === 'certModal') closeModal('certModal'); });
    $('#certPrintBtn').addEventListener('click', () => window.print());
    const certName = $('#certName');
    certName.addEventListener('blur', () => S.writeStr(store, S.K.certNome(activeCourse), certName.textContent.trim() || 'Seu nome aqui'));
    certName.addEventListener('focus', () => { if (certName.textContent === 'Seu nome aqui') certName.textContent = ''; });
    // Menu mobile
    const hamburger = $('#hamburger'), sidenav = $('#sidenav'), overlay = $('#overlay');
    function closeMenu() { sidenav.classList.remove('open'); overlay.classList.remove('show'); }
    hamburger.addEventListener('click', () => { sidenav.classList.toggle('open'); overlay.classList.toggle('show'); });
    overlay.addEventListener('click', closeMenu);
    // Barra de scroll do topo
    window.addEventListener('scroll', () => {
      const h = document.documentElement;
      const scrolled = (h.scrollTop) / (h.scrollHeight - h.clientHeight) * 100;
      const sb = $('#scrollbar');
      if (sb) sb.style.width = (isNaN(scrolled) ? 0 : scrolled) + '%';
    });
    // Backup
    $('#exportBtn').addEventListener('click', exportBackup);
    $('#importBtn').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) importBackupFile(e.target.files[0]);
      e.target.value = '';
    });
    // Teclado global
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        $('#paletteOverlay').classList.contains('show') ? closePalette() : openPalette();
        return;
      }
      if (e.key === 'Escape') { closeModal('achModal'); closeModal('statsModal'); closeModal('certModal'); }
      if ($('#paletteOverlay').classList.contains('show')) {
        if (e.key === 'Escape') closePalette();
        else if (e.key === 'ArrowDown') { e.preventDefault(); paletteSel = Math.min(paletteSel + 1, paletteFiltered.length - 1); renderPalette(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); paletteSel = Math.max(paletteSel - 1, 0); renderPalette(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (paletteFiltered[paletteSel]) goToPaletteItem($('#paletteResults').querySelector('[data-i="' + paletteSel + '"]')); }
        return;
      }
      if (e.key === '/' && document.activeElement && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        e.preventDefault();
        $('#searchbox').focus();
      }
    });
    window.addEventListener('hashchange', route);

    // API usada pelos runners / minigames / Lição do Dia / home (Etapa 3)
    window.Cursos = {
      addXP: (course, amount, reason) => addXP(course, amount, reason),
      onCodeRun: (course) => {
        const g = perCourse(course);
        g.codeRuns += 1;
        addXP(course, 2, 'run');
      },
      onMinigameSolved: (course, id) => { /* tratado no bindMain */ },
      toast: showToast,
      minigameDone: (course, id) => !!S.readJSON(store, S.K.minigame, {})[course + ':' + id],
      navigate: (course, ref, scroll) => navigate(course, ref, scroll),
      refreshHUD,
      // Etapa 3 — backup também a partir da página inicial (sem botões
      // decorativos: o rodapé da home chama as mesmas funções do menu).
      exportBackup: () => exportBackup(),
      openImport: () => { const f = $('#importFile'); if (f) f.click(); },
    };

    route();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
