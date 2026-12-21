/* js/storage.js — Etapa 2: dados versionados (v2), migração das ~60 chaves
   antigas e backup export/import. Só localStorage, sem Supabase/conta.
   REGRA DE OURO: a migração LÊ as chaves antigas e GRAVA nas novas sem
   apagar o original. As chaves antigas só podem ser removidas depois de
   validação explícita (ver migrate() -> report.validated) — nunca aqui.

   Novo formato (prefixo cursos_v2_):
   - cursos_v2_meta        {version:2, migratedAt, legacyKeysFound, counts, legacyKept:true}
   - cursos_v2_tema        "dark" | "light"            (1 chave global — bug §2.2.3)
   - cursos_v2_fonte_idx   0..6 (14..20px, padrão 2=16px) (1 chave global)
   - cursos_v2_xp          {total, perCourse:{curso:{xp,correctAnswers,wrongAnswers,
                               codeRuns,streak,lastVisitDate,unlocked[],usedSearch,
                               usedFavorite}}, awardedChapters:{curso:[capId]}}
   - cursos_v2_progresso_<curso>   {capIdPrefixado: true}
   - cursos_v2_favoritos_<curso>   {capIdPrefixado: true}
   - cursos_v2_grupos_<curso>      {grupoSlug: true(colapsado)}
   - cursos_v2_ultimo_<curso>      {id, title}
   - cursos_v2_cert_nome_<curso>   string
   - cursos_v2_quiz        {"curso:cap:qidx": {correct, at}}   (anti-farm)
   - cursos_v2_minigame    {"curso:mgId": true}                (anti-farm)
   - cursos_v2_avaliacoes  {"curso:capLegacy": {curso,titulo,dificuldade,comentario,data}}
   - cursos_v2_licao_dia   {concluidas:{data:{...}}, xp:{xp,streak,lastDate,totalDias},
                            duvidas:[]} (progresso/favoritos/grupos/último da LD
                            ficam nas chaves por curso, como os demais cursos)
   Compatibilidade: o motor SEMPRE lê v2; migrate() é a única ponte do legado.
   Em Node (testes), passe um objeto storage fake {getItem,setItem,removeItem,keys}. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CursosStorage = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const COURSES = ['python', 'html', 'css', 'js', 'java', 'snake', 'licao-dia'];
  const GAME_COURSES = ['python', 'html', 'css', 'js', 'java', 'snake'];
  const VERSION = 2;
  const PREFIX = 'cursos_v2_';

  const K = {
    meta: PREFIX + 'meta',
    tema: PREFIX + 'tema',
    fonte: PREFIX + 'fonte_idx',
    xp: PREFIX + 'xp',
    quiz: PREFIX + 'quiz',
    minigame: PREFIX + 'minigame',
    avaliacoes: PREFIX + 'avaliacoes',
    licaoDia: PREFIX + 'licao_dia',
    progresso: (c) => PREFIX + 'progresso_' + c,
    favoritos: (c) => PREFIX + 'favoritos_' + c,
    grupos: (c) => PREFIX + 'grupos_' + c,
    ultimo: (c) => PREFIX + 'ultimo_' + c,
    certNome: (c) => PREFIX + 'cert_nome_' + c,
  };

  // Chaves legadas (v52) — lista completa da auditoria Etapa 1 §3.
  function legacyKeys() {
    const out = [];
    GAME_COURSES.forEach((c) => {
      out.push('curso_' + c + '_progresso', 'curso_' + c + '_progresso_xp',
        'curso_' + c + '_favoritos', 'curso_' + c + '_grupos_colapsados',
        'curso_' + c + '_ultimo_capitulo', 'curso_' + c + '_tema',
        'curso_' + c + '_fonte', 'curso_' + c + '_cert_nome');
    });
    out.push('curso_licao_dia_concluidas', 'curso_licao_dia_progresso',
      'curso_licao_dia_favoritos', 'curso_licao_dia_grupos_colapsados',
      'curso_licao_dia_ultima_secao', 'curso_licao_dia_tema',
      'curso_licao_dia_fonte', 'curso_licao_dia_duvidas',
      'curso_xp_aprendizado', 'curso_avaliacoes');
    return out;
  }

  function readJSON(store, key, fallback) {
    try {
      const raw = store.getItem(key);
      if (raw == null) return fallback;
      const v = JSON.parse(raw);
      return (v == null ? fallback : v);
    } catch (e) { return fallback; }
  }
  function readStr(store, key, fallback) {
    const v = store.getItem(key);
    return (v == null ? fallback : v);
  }
  function writeJSON(store, key, value) {
    try { store.setItem(key, JSON.stringify(value)); } catch (e) { /* quota cheia: ignora, não quebra o app */ }
  }
  function writeStr(store, key, value) {
    try { store.setItem(key, String(value)); } catch (e) { /* idem */ }
  }

  function defaultPerCourse() {
    return { xp: 0, correctAnswers: 0, wrongAnswers: 0, codeRuns: 0,
      streak: 0, lastVisitDate: null, unlocked: [], usedSearch: false, usedFavorite: false };
  }
  function defaultXp() {
    const perCourse = {};
    GAME_COURSES.forEach((c) => { perCourse[c] = defaultPerCourse(); });
    return { total: 0, perCourse, awardedChapters: {} };
  }

  /* Prefixo de id de capítulo: igual ao extrator (tools/extract.py). */
  function prefixedId(course, legacyId) {
    if (!legacyId) return legacyId;
    return legacyId.indexOf(course + '-') === 0 ? legacyId : course + '-' + legacyId;
  }
  function quizKey(course, chapterId, qIndex) { return course + ':' + chapterId + ':' + qIndex; }
  function avaliacaoKey(course, legacyChapterId) { return course + ':' + legacyChapterId; }

  /** Migração v1 -> v2. Recebe store (localStorage ou fake) e um mapa
      opcional legacyId->prefixedId por curso (para reescrever o progresso).
      NÃO apaga nenhuma chave antiga. Retorna relatório com contagens para
      validação; se algo divergir, o chamador deve PARAR e informar. */
  function migrate(store, idMap) {
    const report = { version: VERSION, migratedAt: new Date().toISOString(),
      legacyKeysFound: [], counts: {}, warnings: [], legacyKept: true, validated: false };
    const found = legacyKeys().filter((k) => store.getItem(k) != null);
    report.legacyKeysFound = found;
    if (found.length === 0) {
      report.counts = { nothingToMigrate: true };
      writeJSON(store, K.meta, report);
      return report;
    }
    const mapId = (course, legacyId) => {
      if (idMap && idMap[course] && idMap[course][legacyId]) return idMap[course][legacyId];
      return prefixedId(course, legacyId);
    };

    // --- tema/fonte globais: o valor do Python vence (curso inicial);
    //     se ausente, o primeiro valor encontrado entre os cursos.
    let tema = null, temaFonte = null, fonteIdx = null, fonteFonte = null;
    const ordered = ['python', 'html', 'css', 'js', 'java', 'snake', 'licao-dia'];
    ordered.forEach((c) => {
      const t = readStr(store, 'curso_' + c + '_tema', null);
      if (t && (t === 'dark' || t === 'light') && tema === null) { tema = t; temaFonte = c; }
      const f = readStr(store, 'curso_' + c + '_fonte', null);
      if (f !== null && fonteIdx === null) {
        const n = parseInt(f, 10);
        if (!isNaN(n) && n >= 0 && n <= 6) { fonteIdx = n; fonteFonte = c; }
      }
    });
    writeStr(store, K.tema, tema || 'light');
    writeStr(store, K.fonte, fonteIdx == null ? 2 : fonteIdx);
    report.counts.tema = { valor: tema || 'light', origem: temaFonte || 'padrao' };
    report.counts.fonte = { valor: fonteIdx == null ? 2 : fonteIdx, origem: fonteFonte || 'padrao' };

    // --- XP global + detalhe por curso. chaptersDone NÃO é migrado como
    //     número: é recalculado a partir do progresso (corrige o farm do
    //     §2.2.7, em que desmarcar/remarcar inflava o contador).
    const xp = defaultXp();
    let totalXp = 0;
    GAME_COURSES.forEach((c) => {
      const g = readJSON(store, 'curso_' + c + '_progresso_xp', {});
      const pc = xp.perCourse[c];
      pc.xp = Number(g.xp) || 0;
      pc.correctAnswers = Number(g.correctAnswers) || 0;
      pc.wrongAnswers = Number(g.wrongAnswers) || 0;
      pc.codeRuns = Number(g.codeRuns) || 0;
      pc.streak = Number(g.streak) || 0;
      pc.lastVisitDate = g.lastVisitDate || null;
      pc.unlocked = Array.isArray(g.unlocked) ? g.unlocked.slice() : [];
      pc.usedSearch = !!g.usedSearch;
      pc.usedFavorite = !!g.usedFavorite;
      totalXp += pc.xp;
      if (g.chaptersDone != null) {
        report.warnings.push('chaptersDone legado de ' + c + ' (' + g.chaptersDone +
          ') descartado — recalculado a partir do progresso (anti-farm).');
      }
    });
    xp.total = totalXp;
    writeJSON(store, K.xp, xp);
    report.counts.xpTotal = totalXp;
    // Decisão 1 (Diego, 20/12/2026): a partir da v2 o streak só cresce por
    // conclusão de atividade válida. O número migrado (que no v52 contava
    // visita) é PRESERVADO como está — não é zerado — mas só volta a
    // crescer quando o aluno concluir algo; visitar não aumenta mais.
    if (GAME_COURSES.some((c) => (xp.perCourse[c].streak || 0) > 0)) {
      report.warnings.push('Streak migrado era por visita (v52); a partir da v2 só cresce por conclusão de atividade válida. O número atual foi preservado, não zerado.');
    }

    // --- progresso / favoritos / grupos / último / nome do certificado ---
    GAME_COURSES.concat(['licao-dia']).forEach((c) => {
      const progKey = c === 'licao-dia' ? 'curso_licao_dia_progresso' : 'curso_' + c + '_progresso';
      const favKey = c === 'licao-dia' ? 'curso_licao_dia_favoritos' : 'curso_' + c + '_favoritos';
      const grpKey = c === 'licao-dia' ? 'curso_licao_dia_grupos_colapsados' : 'curso_' + c + '_grupos_colapsados';
      const lastKey = c === 'licao-dia' ? 'curso_licao_dia_ultima_secao' : 'curso_' + c + '_ultimo_capitulo';
      const oldProg = readJSON(store, progKey, {});
      const newProg = {};
      Object.keys(oldProg).forEach((legacyId) => {
        if (oldProg[legacyId]) newProg[mapId(c, legacyId)] = true;
      });
      const oldFav = readJSON(store, favKey, {});
      const newFav = {};
      Object.keys(oldFav).forEach((legacyId) => {
        if (oldFav[legacyId]) newFav[mapId(c, legacyId)] = true;
      });
      if (c === 'licao-dia') {
        // Lição do Dia: progresso/favoritos/grupos/último ficam nas chaves
        // por curso (como os demais), para o motor ler de um só lugar.
        // O bloco cursos_v2_licao_dia guarda só concluidas/xp/duvidas.
        writeJSON(store, K.progresso(c), newProg);
        writeJSON(store, K.favoritos(c), newFav);
        writeJSON(store, K.grupos(c), readJSON(store, grpKey, {}));
        const lastLD = readJSON(store, lastKey, {});
        if (lastLD && lastLD.id) writeJSON(store, K.ultimo(c), { id: mapId(c, lastLD.id), title: lastLD.title || lastLD.id });
        report.counts['licao-dia'] = { progresso: Object.keys(newProg).length, favoritos: Object.keys(newFav).length };
      } else {
        writeJSON(store, K.progresso(c), newProg);
        writeJSON(store, K.favoritos(c), newFav);
        writeJSON(store, K.grupos(c), readJSON(store, grpKey, {}));
        const last = readJSON(store, lastKey, {});
        if (last && last.id) writeJSON(store, K.ultimo(c), { id: mapId(c, last.id), title: last.title || last.id });
        const cert = readStr(store, 'curso_' + c + '_cert_nome', null);
        if (cert) writeStr(store, K.certNome(c), cert);
        report.counts[c] = { progresso: Object.keys(newProg).length, favoritos: Object.keys(newFav).length,
          xp: xp.perCourse[c].xp };
      }
    });

    // --- Lição do Dia (bloco único) ---
    const ld = {
      concluidas: readJSON(store, 'curso_licao_dia_concluidas', {}),
      xp: Object.assign({ xp: 0, streak: 0, lastDate: null, totalDias: 0 },
        readJSON(store, 'curso_xp_aprendizado', {})),
      duvidas: (function () { try { const v = JSON.parse(store.getItem('curso_licao_dia_duvidas')); return Array.isArray(v) ? v : []; } catch (e) { return []; } })(),
      // progresso/favoritos/grupos/ultima da LD vivem nas chaves por curso
      // (ver laço acima); aqui ficam só como espelho vazio p/ compat.
      progresso: {}, favoritos: {}, grupos: {}, ultima: {},
    };
    writeJSON(store, K.licaoDia, ld);
    report.counts.licaoDia = { concluidas: Object.keys(ld.concluidas).length, duvidas: ld.duvidas.length, xp: ld.xp.xp };

    // --- Avaliações: chave passa a ser curso:capítulo (bug §2.2.2).
    //     O valor legado já guarda o curso; sem ele, assume Python.
    const oldAv = readJSON(store, 'curso_avaliacoes', {});
    const newAv = {};
    let avSemCurso = 0;
    Object.keys(oldAv).forEach((legacyId) => {
      const av = oldAv[legacyId] || {};
      const curso = av.curso && GAME_COURSES.concat(['snake']).indexOf(av.curso) >= 0 ? av.curso : 'python';
      if (!av.curso) avSemCurso += 1;
      newAv[avaliacaoKey(curso, legacyId)] = Object.assign({}, av, { curso });
    });
    writeJSON(store, K.avaliacoes, newAv);
    report.counts.avaliacoes = Object.keys(newAv).length;
    if (avSemCurso) report.warnings.push(avSemCurso + ' avaliação(ões) sem curso no legado — atribuída(s) a Python.');

    // --- quiz/minigame começam vazios (não existiam no legado) ---
    writeJSON(store, K.quiz, readJSON(store, K.quiz, {}));
    writeJSON(store, K.minigame, readJSON(store, K.minigame, {}));

    // --- validação: reler o que foi gravado e comparar contagens ---
    const check = readJSON(store, K.xp, null);
    report.validated = !!check && check.total === totalXp &&
      GAME_COURSES.every((c) => {
        const p = readJSON(store, K.progresso(c), null);
        return p && Object.keys(p).length === (report.counts[c] ? report.counts[c].progresso : 0);
      });
    if (!report.validated) report.warnings.push('VALIDAÇÃO FALHOU — não apague as chaves antigas; ver relatório.');
    writeJSON(store, K.meta, report);
    return report;
  }

  /** Backup: exporta TODAS as chaves v2 (+ meta) num JSON versionado.
      Import valida app/versão antes de gravar qualquer coisa e nunca
      toca nas chaves legadas. */
  function exportBackup(store) {
    const data = {};
    const keys = [K.meta, K.tema, K.fonte, K.xp, K.quiz, K.minigame, K.avaliacoes, K.licaoDia];
    COURSES.forEach((c) => {
      keys.push(K.progresso(c), K.favoritos(c), K.grupos(c), K.ultimo(c), K.certNome(c));
    });
    keys.forEach((k) => { const v = store.getItem(k); if (v != null) data[k] = v; });
    return { app: 'cursos', format: 'cursos-backup', version: VERSION,
      exportedAt: new Date().toISOString(), data };
  }
  function importBackup(store, parsed) {
    if (!parsed || parsed.app !== 'cursos' || parsed.format !== 'cursos-backup') {
      return { ok: false, error: 'Arquivo inválido: não é um backup da plataforma de cursos.' };
    }
    if (parsed.version !== VERSION) {
      return { ok: false, error: 'Versão do backup (' + parsed.version + ') diferente da atual (' + VERSION + ').' };
    }
    if (!parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, error: 'Backup sem dados.' };
    }
    let written = 0;
    Object.keys(parsed.data).forEach((k) => {
      if (k.indexOf(PREFIX) === 0) { try { store.setItem(k, parsed.data[k]); written += 1; } catch (e) {} }
    });
    return { ok: true, written };
  }

  // --- Anti-farm (decisão aprovada): respostas e recompensas persistidas ---
  function quizAlreadyAnswered(store, course, chapterId, qIndex) {
    const q = readJSON(store, K.quiz, {});
    return !!q[quizKey(course, chapterId, qIndex)];
  }
  function recordQuizAnswer(store, course, chapterId, qIndex, correct) {
    const q = readJSON(store, K.quiz, {});
    const key = quizKey(course, chapterId, qIndex);
    if (q[key]) return false; // já respondida: sem XP, sem contador
    q[key] = { correct: !!correct, at: new Date().toISOString() };
    writeJSON(store, K.quiz, q);
    return true;
  }
  function chapterXpAwarded(store, course, chapterId) {
    const xp = readJSON(store, K.xp, defaultXp());
    return (xp.awardedChapters[course] || []).indexOf(chapterId) >= 0;
  }
  function markChapterXpAwarded(store, course, chapterId) {
    const xp = readJSON(store, K.xp, defaultXp());
    xp.awardedChapters[course] = xp.awardedChapters[course] || [];
    if (xp.awardedChapters[course].indexOf(chapterId) < 0) xp.awardedChapters[course].push(chapterId);
    writeJSON(store, K.xp, xp);
  }

  return {
    VERSION, PREFIX, COURSES, GAME_COURSES, K, legacyKeys, prefixedId,
    readJSON, readStr, writeJSON, writeStr, defaultXp, defaultPerCourse,
    quizKey, avaliacaoKey, migrate, exportBackup, importBackup,
    quizAlreadyAnswered, recordQuizAnswer, chapterXpAwarded, markChapterXpAwarded,
  };
});
