/* js/licao-dia.js — Etapa 2: Lição do Dia, avaliações e Q&A.
   Portado do bloco da Lição do Dia do v52, com as correções da Etapa 2:
   - Data LOCAL padronizada America/Sao_Paulo (utils.todayLocalKey), nunca UTC.
   - Avaliações com chave curso:capítulo (bug §2.2.2 — avaliar "Variáveis"
     em Python e em JS não se sobrescreve mais).
   - Dupla conclusão (§2.2.8): se a data do dispositivo difere da do servidor
     e o sorteio é refeito, concluir na 2ª data não dá XP de novo no mesmo
     dia — a conclusão é verificada nas duas chaves (dispositivo e servidor).
   - Tudo salvo nas chaves v2 (cursos_v2_licao_dia / cursos_v2_avaliacoes),
     via migração; nada de Supabase, nada do jogo.
   O motor (app.js) chama CursosLicaoDia.init() sempre que renderiza o
   curso licao-dia, passando o root renderizado e as dependências. */
(function () {
  'use strict';

  const COURSE_LABELS = { python: 'Python', html: 'HTML', css: 'CSS', js: 'JavaScript', java: 'Java', snake: 'Curso Snake' };
  const XP_POR_LICAO = 20;
  const XP_POR_NIVEL = 100;
  // Cursos cujos exemplos executam de verdade (e contam codeRuns): Python,
  // HTML, CSS e JS. Java e Snake só mostram saída pré-escrita.
  const CURSOS_COM_EXECUCAO_REAL = { python: true, html: true, css: true, js: true };

  /* ---- Correção 1 (21/12/2026): conclusão válida da Lição do Dia ----
     O botão "Concluir" NÃO pode conceder XP só pelo clique. A conclusão
     exige uma atividade real feita HOJE, medida só com sinais que já
     existem (nada de sistema paralelo, nenhuma chave nova de armazenamento):
       - capítulo marcado como concluído (cursos_v2_progresso_<curso>)
       - resposta de quiz registrada hoje (cursos_v2_quiz, com `at`)
       - exemplo executado hoje (contador codeRuns do XP dos cursos — só
         leitura; a LD nunca escreve no XP dos cursos)
       - desafio de código executado aqui, com a saída conferida
         (iframe isolado, ver executarDesafioCodigo)
     Como o capítulo pode já estar concluído há dias, guardamos uma BASE no
     primeiro acesso do dia, dentro do próprio objeto da LD
     (ld.verificacao[dateKey]); a conclusão exige MUDANÇA em relação à
     base — ou, no caso limite em que nada mais pode mudar (capítulo já
     concluído e quiz já todo respondido antes de hoje, num curso sem
     execução real), aceitamos a revisão já feita, dizendo isso ao aluno. */
  function quizTotalDoAlvo(alvo) {
    if (alvo && typeof alvo.quiz === 'number') return alvo.quiz;
    return alvo && alvo.curso === 'snake' ? 3 : 2;
  }
  function sinaisAtuaisLD(store, S, alvo) {
    const prog = S.readJSON(store, S.K.progresso(alvo.curso), {});
    const quiz = S.readJSON(store, S.K.quiz, {});
    const xpGeral = S.readJSON(store, S.K.xp, { perCourse: {} });
    const prefix = alvo.curso + ':' + alvo.id + ':';
    let quizRespondidas = 0;
    Object.keys(quiz).forEach((k) => { if (k.indexOf(prefix) === 0) quizRespondidas++; });
    return {
      capituloConcluido: !!prog[alvo.id],
      quizRespondidas,
      codeRuns: (xpGeral.perCourse && xpGeral.perCourse[alvo.curso] && xpGeral.perCourse[alvo.curso].codeRuns) || 0,
    };
  }
  function quizRespondidoHoje(store, S, U, dateKey, alvo) {
    // Usa o `at` do registro: vale mesmo que a resposta tenha sido dada
    // antes de abrir a Lição do Dia hoje.
    const quiz = S.readJSON(store, S.K.quiz, {});
    const prefix = alvo.curso + ':' + alvo.id + ':';
    return Object.keys(quiz).some((k) => {
      if (k.indexOf(prefix) !== 0) return false;
      const rec = quiz[k];
      if (!rec || !rec.at) return false;
      const d = new Date(rec.at);
      // Pendência I: a data do quiz tem que ser a data em America/Sao_Paulo
      // (o padrão da plataforma), não a do fuso do dispositivo — um quiz
      // respondido às 22h30 em SP é 01h30 UTC do dia seguinte, e keyFromDate
      // (fuso local) o marcaria no dia errado para quem está noutro fuso.
      return !isNaN(d.getTime()) && U.todayLocalKey(d) === dateKey;
    });
  }
  function verificarAtividadeLD(store, S, U, dateKey, licao, ld) {
    // Só lê (não escreve): a base é criada por garantirBaselineLD.
    // Devolve {ok, motivo} ou {ok:false, falta:<tipo>}.
    if (!licao) return { ok: false, falta: 'geral' };
    const ver = (ld && ld.verificacao && ld.verificacao[dateKey]) || null;
    if (licao.tipo === 'codigo') {
      if (ver && ver.codigoOk) return { ok: true, motivo: 'codigo' };
      return { ok: false, falta: 'codigo' };
    }
    const alvo = licao.alvo;
    if (!alvo) return { ok: false, falta: 'geral' };
    if (quizRespondidoHoje(store, S, U, dateKey, alvo)) return { ok: true, motivo: 'quiz-hoje' };
    const cur = sinaisAtuaisLD(store, S, alvo);
    if (ver) {
      if (cur.capituloConcluido && !ver.capituloConcluido) return { ok: true, motivo: 'capitulo-hoje' };
      if (cur.codeRuns > (ver.codeRuns || 0)) return { ok: true, motivo: 'codigo-executado' };
      const total = (typeof ver.quizTotal === 'number') ? ver.quizTotal : quizTotalDoAlvo(alvo);
      if (ver.capituloConcluido && ver.quizRespondidas >= total && !CURSOS_COM_EXECUCAO_REAL[alvo.curso]) return { ok: true, motivo: 'revisao' };
    }
    return { ok: false, falta: licao.tipo };
  }
  function garantirBaselineLD(store, S, dateKey, licao, ld) {
    // Cria a base de hoje (só se ainda não existir) e a devolve; quem chama
    // grava com saveLD. Sem base não dá para detectar "mudou hoje".
    ld.verificacao = ld.verificacao || {};
    if (ld.verificacao[dateKey]) return ld.verificacao[dateKey];
    if (licao.tipo === 'codigo') ld.verificacao[dateKey] = { tipo: 'codigo', codigoOk: false };
    else if (licao.alvo) {
      const s = sinaisAtuaisLD(store, S, licao.alvo);
      ld.verificacao[dateKey] = { tipo: licao.tipo, curso: licao.alvo.curso, alvoId: licao.alvo.id,
        capituloConcluido: s.capituloConcluido, quizRespondidas: s.quizRespondidas,
        codeRuns: s.codeRuns, quizTotal: quizTotalDoAlvo(licao.alvo) };
    } else return null;
    return ld.verificacao[dateKey];
  }
  function compararSaidaLD(obtida, esperada) {
    return String(obtida == null ? '' : obtida).trim() === String(esperada == null ? '' : esperada).trim();
  }
  // Pendência I: extrai AAAA-MM-DD do início de um datetime ISO. Não usa
  // utc_datetime como reserva: ele é a data em UTC, e em America/Sao_Paulo
  // das 21h às 23h59 a data UTC já é a do dia seguinte — usar UTC aqui
  // sortearia/validaria a lição do dia errado. Se o `datetime` (fuso
  // America/Sao_Paulo) vier ausente, devolve null e quem chama cai para o
  // próximo serviço, em vez de usar uma data de outro fuso.
  function dateKeyFromISO(dt) {
    const m = dt && String(dt).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? (m[1] + '-' + m[2] + '-' + m[3]) : null;
  }

  // ---- execução isolada do desafio de código (tipo 'codigo') ----
  // O código roda num iframe sandbox="allow-scripts" (sem allow-same-origin:
  // não toca no DOM nem no storage da página) e devolve a saída por
  // postMessage, conferida com um token por execução.
  let ldExecToken = null;
  let ldExecOnResult = null;
  let ldExecTimer = null;
  let ldExecFrame = null;
  function ldExecLimpar() {
    if (ldExecTimer) { clearTimeout(ldExecTimer); ldExecTimer = null; }
    if (ldExecFrame && ldExecFrame.parentNode) ldExecFrame.parentNode.removeChild(ldExecFrame);
    ldExecFrame = null; ldExecToken = null; ldExecOnResult = null;
  }
  if (typeof window !== 'undefined' && window.addEventListener && !window.__ldCodigoListener) {
    window.__ldCodigoListener = true;
    window.addEventListener('message', (e) => {
      const m = e && e.data;
      if (!m || m.type !== 'ld-codigo-resultado' || m.token !== ldExecToken) return;
      const cb = ldExecOnResult;
      ldExecLimpar();
      if (cb) cb(m);
    });
  }

  const DESAFIOS_CODIGO = [
    { titulo: 'Contar maçãs', desc: 'A cobra comeu 3 maçãs, uma de cada vez. Quantas maçãs ela comeu no total? Some 1 ao contador 3 vezes e mostre o resultado.',
      codigo: 'let macas = 0;\nmacas = macas + 1;\nmacas = macas + 1;\nmacas = macas + 1;\nconsole.log(macas);',
      saida: '3',
      solucao: 'let macas = 0;\nmacas = macas + 1;\nmacas = macas + 1;\nmacas = macas + 1;\nconsole.log(macas); // 3' },
    { titulo: 'Dobrar os pontos', desc: 'Cada maçã vale 10 pontos, e você pegou um bônus que dobra o placar. Quanto vale o placar depois do bônus?',
      codigo: 'let pontos = 10;\npontos = pontos * 2;\nconsole.log(pontos);',
      saida: '20',
      solucao: 'let pontos = 10;\npontos = pontos * 2;\nconsole.log(pontos); // 20' },
    { titulo: 'Mover para a direita', desc: 'A cobra está na posição x = 5 e anda 2 passos para a direita. Em qual posição x ela termina?',
      codigo: 'let x = 5;\nx = x + 1;\nx = x + 1;\nconsole.log("x = " + x);',
      saida: 'x = 7',
      solucao: 'let x = 5;\nx = x + 1;\nx = x + 1;\nconsole.log("x = " + x); // x = 7' },
    { titulo: 'Vidas restantes', desc: 'Você começou com 3 vidas e perdeu 1 ao bater na parede. Quantas vidas restam?',
      codigo: 'let vidas = 3;\nvidas = vidas - 1;\nconsole.log(vidas);',
      saida: '2',
      solucao: 'let vidas = 3;\nvidas = vidas - 1;\nconsole.log(vidas); // 2' },
    { titulo: 'Tamanho da cobra', desc: 'O corpo da cobra é uma lista. Quantos pedaços ela tem agora?',
      codigo: 'let corpo = ["cabeca", "corpo", "corpo"];\nconsole.log(corpo.length);',
      saida: '3',
      solucao: 'let corpo = ["cabeca", "corpo", "corpo"];\nconsole.log(corpo.length); // 3' },
    { titulo: 'Subir de nível', desc: 'A cada 100 pontos você sobe 1 nível, começando no nível 1. Com 100 pontos, em qual nível você está?',
      codigo: 'let pontos = 100;\nlet nivel = pontos / 100 + 1;\nconsole.log("Nivel " + nivel);',
      saida: 'Nivel 2',
      solucao: 'let pontos = 100;\nlet nivel = pontos / 100 + 1;\nconsole.log("Nivel " + nivel); // Nivel 2' },
    { titulo: 'Mudar de direção', desc: 'A cobra ia para a direita e você apertou para cima. Qual é a direção dela agora?',
      codigo: 'let direcao = "direita";\ndirecao = "cima";\nconsole.log(direcao);',
      saida: 'cima',
      solucao: 'let direcao = "direita";\ndirecao = "cima";\nconsole.log(direcao); // cima' },
  ];
  const TIPOS = [
    { id: 'revisar', rotulo: '📖 REVISAR CAPÍTULO', verbo: 'Revisar' },
    { id: 'quiz', rotulo: '❓ RESPONDER QUIZ', verbo: 'Quiz' },
    { id: 'codigo', rotulo: '💻 DESAFIO DE CÓDIGO', verbo: 'Código' },
    { id: 'ler-snake', rotulo: '🐍 LER LIÇÃO SNAKE', verbo: 'Ler' },
    { id: 'pratica', rotulo: '🧩 DESAFIO PRÁTICO', verbo: 'Prática' },
  ];

  function sortearLicao(dateKey, langChapters, snakeLessons, U) {
    const rng = U.mulberry32(U.hashStr('licao-dia:' + dateKey));
    const tipo = TIPOS[Math.floor(rng() * TIPOS.length)];
    if (tipo.id === 'codigo') {
      const d = DESAFIOS_CODIGO[Math.floor(rng() * DESAFIOS_CODIGO.length)];
      return { tipo: tipo.id, rotulo: tipo.rotulo, titulo: 'Desafio de código: ' + d.titulo, desc: d.desc, alvo: null, desafio: d };
    }
    if (tipo.id === 'ler-snake') {
      const alvo = snakeLessons[Math.floor(rng() * snakeLessons.length)];
      return { tipo: tipo.id, rotulo: tipo.rotulo, titulo: 'Ler: ' + alvo.titulo, desc: 'Leia a lição do Curso Snake e faça o teste rápido de 2 perguntas no final dela. Depois volte aqui e conclua a lição do dia.', alvo, desafio: null };
    }
    const alvo = langChapters[Math.floor(rng() * langChapters.length)];
    if (tipo.id === 'quiz') {
      return { tipo: tipo.id, rotulo: tipo.rotulo, titulo: 'Quiz: ' + alvo.titulo, desc: 'Abra o capítulo e responda o teste rápido no final dele. Depois volte aqui e conclua a lição do dia.', alvo, desafio: null };
    }
    if (tipo.id === 'pratica') {
      return { tipo: tipo.id, rotulo: tipo.rotulo, titulo: 'Desafio prático: ' + alvo.titulo, desc: 'Abra o capítulo e faça o desafio prático dele. Depois volte aqui e conclua a lição do dia.', alvo, desafio: null };
    }
    return { tipo: tipo.id, rotulo: tipo.rotulo, titulo: 'Revisar: ' + alvo.titulo, desc: 'Releia o capítulo com calma, rode o exemplo com o botão Executar e refaça o quiz. Depois volte aqui e conclua a lição do dia.', alvo, desafio: null };
  }

  function init(opts) {
    const root = opts.root;
    const store = opts.store || window.localStorage;
    const S = opts.storage; // CursosStorage
    const U = opts.utils;   // CursosUtils
    const allChapters = opts.allChapters; // [{curso, id(prefixed), legacyId, titulo}]
    const langChapters = allChapters.filter((c) => c.curso !== 'snake' && c.curso !== 'licao-dia');
    // Etapa 6: a Lição do Dia NÃO pode sortear as próprias seções (a LD
    // mandava "revisar a Lição do dia" — autorreferência sem sentido).
    // O pool é só os 90 capítulos de linguagem; o Snake fica separado.
    const snakeLessons = allChapters.filter((c) => c.curso === 'snake');
    const navigate = opts.navigate; // fn(course, chapterPrefixedId)
    const toast = opts.toast || function () {};
    const onLdChange = opts.onLdChange || function () {}; // atualiza HUD do motor

    const esc = U.esc;
    function loadLD() { return S.readJSON(store, S.K.licaoDia, { concluidas: {}, xp: { xp: 0, streak: 0, lastDate: null, totalDias: 0 }, duvidas: [], progresso: {}, favoritos: {}, grupos: {}, ultima: {} }); }
    function saveLD(ld) { S.writeJSON(store, S.K.licaoDia, ld); }
    // Correção 1: garante a base de hoje e verifica a atividade com os
    // mesmos helpers puros (testados em Node) usados fora daqui.
    function verificarHoje() {
      ld = loadLD();
      if (licaoHoje) {
        const jaTemBase = !!(ld.verificacao && ld.verificacao[resolvedKey]);
        garantirBaselineLD(store, S, resolvedKey, licaoHoje, ld);
        if (!jaTemBase) saveLD(ld);
        ld = loadLD();
      }
      return verificarAtividadeLD(store, S, U, resolvedKey, licaoHoje, ld);
    }
    function textoFalta(licao) {
      if (!licao) return 'abra a lição de hoje e faça a atividade.';
      if (licao.tipo === 'codigo') return 'execute o desafio de código aqui embaixo e obtenha a saída esperada.';
      const alvo = licao.alvo ? licao.alvo.titulo : 'o capítulo sorteado';
      if (licao.tipo === 'quiz') return 'responda o quiz do capítulo "' + alvo + '" hoje.';
      if (licao.tipo === 'pratica') return 'faça a prática/desafio do capítulo "' + alvo + '" hoje (ou responda o quiz dele).';
      if (licao.tipo === 'ler-snake') return 'leia a lição "' + alvo + '" e responda o teste rápido dela hoje.';
      return 'releia o capítulo "' + alvo + '", rode o exemplo ou responda o quiz dele hoje.';
    }
    function textoMotivo(motivo) {
      return motivo === 'codigo' ? 'desafio de código executado com a saída correta'
        : motivo === 'quiz-hoje' ? 'quiz respondido hoje'
        : motivo === 'capitulo-hoje' ? 'capítulo concluído hoje'
        : motivo === 'codigo-executado' ? 'exemplo executado hoje'
        : motivo === 'revisao' ? 'capítulo e quiz já concluídos antes (revisão)'
        : 'atividade verificada';
    }
    // Correção 1: executa o desafio de código de verdade, num iframe
    // isolado, e só registra a atividade se a saída for a esperada.
    function executarDesafioCodigo(codigo, desafio) {
      const outEl = ldBody.querySelector('.codeblock + .out');
      const token = 'ld-' + resolvedKey + '-' + Math.random().toString(36).slice(2, 10);
      ldExecLimpar();
      ldExecToken = token;
      if (outEl) {
        outEl.innerHTML = '<span class="lbl">RESULTADO</span><span class="out-placeholder">executando…</span>';
        outEl.classList.add('shown', 'placeholder');
      }
      ldExecOnResult = (m) => {
        if (!outEl) return;
        if (m.erro) {
          outEl.innerHTML = '<span class="lbl">RESULTADO</span>Erro: ' + esc(m.erro);
          outEl.classList.remove('placeholder'); outEl.classList.add('shown');
          setStatus('O código deu erro: ' + m.erro + ' Corrija e execute de novo.', 'warn');
          return;
        }
        const obtida = String(m.saida == null ? '' : m.saida).trim();
        if (compararSaidaLD(obtida, desafio.saida)) {
          outEl.innerHTML = '<span class="lbl">RESULTADO (executado de verdade)</span>' + esc(obtida);
          outEl.classList.remove('placeholder'); outEl.classList.add('shown');
          ld = loadLD();
          ld.verificacao = ld.verificacao || {};
          const v = ld.verificacao[resolvedKey] || { tipo: 'codigo', codigoOk: false };
          v.codigoOk = true; v.tipo = 'codigo';
          ld.verificacao[resolvedKey] = v;
          saveLD(ld);
          setStatus('Código executado e saída correta ✓ — agora você pode concluir a lição do dia e ganhar +20 XP.', 'ok');
          toast('Saída correta!');
          refreshDoneState();
        } else {
          outEl.innerHTML = '<span class="lbl">RESULTADO (executado de verdade)</span>' + esc(obtida || '(sem saída)') +
            '<br><span class="out-placeholder">esperado: ' + esc(String(desafio.saida).trim()) + '</span>';
          outEl.classList.remove('placeholder'); outEl.classList.add('shown');
          setStatus('A saída foi "' + obtida + '", mas o esperado é "' + desafio.saida + '". Revise o código e execute de novo.', 'warn');
        }
      };
      ldExecTimer = setTimeout(() => {
        ldExecLimpar();
        if (outEl) outEl.innerHTML = '<span class="lbl">RESULTADO</span><span class="out-placeholder">o código não respondeu — tente executar de novo</span>';
        setStatus('O código não respondeu a tempo. Tente executar de novo.', 'warn');
      }, 5000);
      const iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;';
      // JSON.stringify com < escapado: o código do aluno não pode fechar
      // a tag <script> do documento do iframe.
      const codigoJson = JSON.stringify(codigo).replace(/</g, '\\u003c');
      iframe.srcdoc = '<!DOCTYPE html><html><body><script>' +
        'var __linhas=[];var __erro=null;' +
        'console.log=function(){__linhas.push(Array.prototype.slice.call(arguments).map(function(a){return (typeof a==="object"&&a!==null)?JSON.stringify(a):String(a);}).join(" "));};' +
        'console.error=function(){__linhas.push("Erro: "+Array.prototype.slice.call(arguments).join(" "));};' +
        'window.addEventListener("error",function(e){__erro=e.message;});' +
        'try{(new Function(' + codigoJson + '))();}catch(err){__erro=err.message;}' +
        'setTimeout(function(){parent.postMessage({type:"ld-codigo-resultado",token:' + JSON.stringify(token) + ',saida:__linhas.join("\\n"),erro:__erro},"*");},200);' +
        '<\/script></body></html>';
      ldExecFrame = iframe;
      ldBody.appendChild(iframe);
    }
    function loadAv() { return S.readJSON(store, S.K.avaliacoes, {}); }
    function saveAv(av) { S.writeJSON(store, S.K.avaliacoes, av); }

    let ld = loadLD();
    let resolvedKey = U.todayLocalKey();
    let deviceKey = resolvedKey;
    let dateSource = 'dispositivo';
    let serverDateTried = false;
    let serverDateKey = null;
    let licaoHoje = null;

    // ---- data com servidor (worldtimeapi -> timeapi, America/Sao_Paulo) ----
    function fetchWithTimeout(url, ms) {
      let timer = null, ctrl = null;
      try {
        if (typeof AbortController !== 'undefined') { ctrl = new AbortController(); timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, ms); }
      } catch (e) {}
      const o = ctrl ? { signal: ctrl.signal } : {};
      return fetch(url, o).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(() => null).then((j) => { if (timer) clearTimeout(timer); return j; });
    }
    // dateKeyFromISO vive no nível do módulo (exportada para os testes);
    // aqui dentro ela é usada direto, sem redefinição.
    function fetchServerDate() {
      if (serverDateTried) return Promise.resolve(serverDateKey);
      serverDateTried = true;
      if (typeof fetch !== 'function') return Promise.resolve(null);
      // Pendência I: 6s por serviço (antes 4s). A única resposta válida do
      // timeapi.io observada neste ambiente levou 4,9s — com 4s ela seria
      // descartada pelo timeout e cairia para a data do dispositivo. A
      // página nunca trava esperando: ela já renderiza com a data do
      // dispositivo e só corrige depois, se o servidor responder.
      return fetchWithTimeout('https://worldtimeapi.org/api/timezone/America/Sao_Paulo', 6000)
        .then((j) => {
          const k = j ? dateKeyFromISO(j.datetime) : null;
          if (k) return k;
          return fetchWithTimeout('https://timeapi.io/api/time/current/zone?timeZone=America/Sao_Paulo', 6000)
            .then((j2) => {
              if (!j2) return null;
              if (j2.dateTime) return dateKeyFromISO(j2.dateTime);
              if (j2.year && j2.month && j2.day) return j2.year + '-' + U.pad(j2.month) + '-' + U.pad(j2.day);
              return null;
            });
        })
        .then((k) => { serverDateKey = k; return k; })
        .catch(() => null);
    }

    // ---- elementos ----
    const $ = (s) => root.querySelector(s);
    const ldDate = $('#ldDate'), ldType = $('#ldType'), ldTitle = $('#ldTitle'),
      ldDesc = $('#ldDesc'), ldBody = $('#ldBody'), ldDoneBtn = $('#ldDoneBtn'),
      ldDoneTag = $('#ldDoneTag'), ldStatus = $('#ldStatus'), ldDek = $('#ldDek'),
      continueChap = document.querySelector('#continueChap');
    function setStatus(msg, kind) {
      if (!ldStatus) return;
      ldStatus.textContent = msg || '';
      ldStatus.className = 'ld-status' + (kind ? ' ' + kind : '');
    }
    // Concluída hoje? Verifica a chave resolvida E qualquer registro cuja
    // data de dispositivo ou de servidor seja a data resolvida (anti-duplo).
    function jaConcluida(key) {
      if (ld.concluidas[key]) return true;
      return Object.values(ld.concluidas).some((e) => e && (e.deviceKey === key || e.serverKey === key));
    }
    function refreshDoneState() {
      if (!ldDoneBtn) return;
      const jaFeita = jaConcluida(resolvedKey);
      ldDoneTag.classList.toggle('show', jaFeita);
      if (jaFeita) {
        ldDoneBtn.disabled = true;
        ldDoneBtn.textContent = '✓ Lição de hoje concluída';
        setStatus('Você já concluiu a lição de hoje. Volte amanhã para a próxima! Streak atual: ' + ld.xp.streak + ' dia(s).', 'ok');
        return;
      }
      if (ld.xp.lastDate && resolvedKey < ld.xp.lastDate) {
        setStatus('Atenção: a data atual (' + resolvedKey + ') é anterior à última lição registrada (' + ld.xp.lastDate + '). Confira o relógio do dispositivo — a conclusão fica bloqueada até a data voltar ao normal.', 'warn');
        ldDoneBtn.disabled = true;
        return;
      }
      // Correção 1: o botão só fica ativo depois de uma atividade válida
      // hoje — o clique sozinho não concede XP nem avança o streak.
      const ver = verificarHoje();
      ldDoneBtn.disabled = !ver.ok;
      ldDoneBtn.textContent = '✅ Concluir lição do dia (+20 XP)';
      if (ver.ok) setStatus('Atividade de hoje verificada (' + textoMotivo(ver.motivo) + ') — pode concluir e ganhar +20 XP.', 'ok');
      else setStatus('Para concluir hoje, primeiro: ' + textoFalta(licaoHoje), '');
    }
    function renderDaily() {
      licaoHoje = sortearLicao(resolvedKey, langChapters, snakeLessons, U);
      const fonteTxt = dateSource === 'servidor' ? 'data conferida com o servidor' : 'data do dispositivo (sem conferência com servidor)';
      ldDate.textContent = U.formatKeyBR(resolvedKey) + ' · ' + fonteTxt;
      ldType.textContent = licaoHoje.rotulo;
      ldTitle.textContent = licaoHoje.titulo;
      ldDesc.textContent = licaoHoje.desc;
      ldDek.textContent = 'Seu desafio de ' + U.formatKeyBR(resolvedKey) + '.';
      if (continueChap) continueChap.textContent = licaoHoje.titulo;
      if (licaoHoje.alvo) {
        const a = licaoHoje.alvo;
        ldBody.innerHTML =
          '<div class="callout"><b>Capítulo:</b> ' + esc(COURSE_LABELS[a.curso] || a.curso) + ' · ' + esc(a.titulo) +
          ' — <a href="#/' + esc(a.curso) + '/' + esc(a.id) + '" data-curso-link="' + esc(a.curso) + '" data-capitulo="' + esc(a.legacyId) + '">abrir o capítulo →</a></div>';
      } else if (licaoHoje.desafio) {
        const d = licaoHoje.desafio;
        ldBody.innerHTML =
          '<div class="codeblock" data-cbid="ld-codigo">' +
          '<div class="cb-top"><span class="cb-title">desafio-do-dia.js</span>' +
          '<div class="cb-actions"><button class="cb-btn ld-exec" type="button">▶ executar</button><button class="cb-btn" onclick="copyCode(this)">copiar</button></div>' +
          '</div>' +
          '<pre class="code-editor" contenteditable="true" spellcheck="false">' + esc(d.codigo) + '</pre>' +
          '</div>' +
          '<div class="out"><span class="lbl">SAÍDA ESPERADA</span>' + esc(d.saida) + '</div>' +
          '<button class="solution-toggle" type="button">Ver uma solução possível</button>' +
          '<div class="solution-box" hidden><pre>' + esc(d.solucao) + '</pre></div>';
        const solBtn = ldBody.querySelector('.solution-toggle');
        if (solBtn) solBtn.addEventListener('click', () => {
          const box = solBtn.nextElementSibling;
          const hidden = box.hidden;
          box.hidden = !hidden;
          solBtn.textContent = hidden ? 'Ocultar solução' : 'Ver uma solução possível';
        });
        if (window.CursosRunners) window.CursosRunners.placeholderOuts(ldBody, 'licao-dia');
        // Correção 1: aqui o botão executa de verdade (não revela a saída
        // pré-escrita), então a caixa de saída mostra o resultado real.
        const ldOut = ldBody.querySelector('.codeblock + .out');
        if (ldOut) {
          ldOut.innerHTML = '<span class="lbl">RESULTADO</span><span class="out-placeholder">clique em ▶ executar para rodar o seu código de verdade e ver o resultado aqui</span>';
          ldOut.classList.add('placeholder');
          ldOut.classList.remove('shown');
        }
      } else ldBody.innerHTML = '';
      refreshDoneState();
    }

    if (ldDoneBtn) ldDoneBtn.addEventListener('click', () => {
      if (ldDoneBtn.disabled) return;
      ld = loadLD();
      if (jaConcluida(resolvedKey)) { setStatus('Você já concluiu a lição de hoje.', 'ok'); refreshDoneState(); return; }
      if (ld.xp.lastDate && resolvedKey < ld.xp.lastDate) {
        setStatus('A data atual é anterior à última lição registrada. Confira o relógio do dispositivo.', 'warn');
        return;
      }
      // Correção 1: re-verifica na hora do clique — o clique sozinho não
      // concede XP nem avança o streak. A concessão abaixo é idêntica à
      // anterior (exatamente +20 XP, 1 dia, sem duplicar).
      const ver = verificarHoje();
      if (!ver.ok) {
        setStatus('Ainda falta a atividade de hoje: ' + textoFalta(licaoHoje) + ' Depois volte aqui para concluir.', 'warn');
        refreshDoneState();
        return;
      }
      const yesterday = U.addDays(resolvedKey, -1);
      ld.xp.streak = (ld.xp.lastDate === yesterday) ? ld.xp.streak + 1 : 1;
      ld.xp.lastDate = resolvedKey;
      ld.xp.xp += XP_POR_LICAO;
      ld.xp.totalDias += 1;
      ld.concluidas[resolvedKey] = { tipo: licaoHoje ? licaoHoje.tipo : null,
        alvo: licaoHoje && licaoHoje.alvo ? licaoHoje.alvo.legacyId : null,
        titulo: licaoHoje ? licaoHoje.titulo : '', xp: XP_POR_LICAO,
        verificado: ver.motivo,
        deviceKey, serverKey: dateSource === 'servidor' ? resolvedKey : (serverDateKey || null) };
      saveLD(ld);
      onLdChange();
      refreshDoneState();
      toast('Lição do dia concluída! +' + XP_POR_LICAO + ' XP');
      setStatus('Parabéns! Lição de hoje concluída: +' + XP_POR_LICAO + ' XP. Streak: ' + ld.xp.streak + ' dia(s) — volte amanhã para manter a sequência.', 'ok');
    });

    if (ldBody) ldBody.addEventListener('click', (e) => {
      const link = e.target.closest ? e.target.closest('a[data-curso-link]') : null;
      if (link) {
        e.preventDefault();
        navigate(link.dataset.cursoLink, link.dataset.capitulo, true);
      }
    });
    // Correção 1: o botão "executar" do desafio de código roda o código de
    // verdade (iframe isolado) — não revela a saída pré-escrita.
    if (ldBody) ldBody.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('.ld-exec') : null;
      if (!btn || !licaoHoje || !licaoHoje.desafio) return;
      const pre = ldBody.querySelector('.codeblock pre.code-editor');
      executarDesafioCodigo(pre ? pre.innerText : '', licaoHoje.desafio);
    });
    const rateBtn = $('#ldRateBtn');
    if (rateBtn) rateBtn.addEventListener('click', () => {
      const sec = root.querySelector('#licao-dia-avaliacoes');
      if (sec) sec.scrollIntoView();
      if (licaoHoje && licaoHoje.alvo) {
        evalCourse.value = licaoHoje.alvo.curso;
        popularCapitulos(licaoHoje.alvo.legacyId);
        setEvalStatus('Avaliando: ' + licaoHoje.alvo.titulo);
      } else setEvalStatus('Escolha o curso e o capítulo que você quer avaliar.');
    });

    renderDaily();
    fetchServerDate().then((k) => {
      if (k && k !== resolvedKey) {
        resolvedKey = k;
        dateSource = 'servidor';
        renderDaily();
        onLdChange();
        setStatus('A data do dispositivo estava diferente da do servidor — a lição foi ajustada para a data do servidor (' + k + ').', 'warn');
      } else if (k) {
        dateSource = 'servidor';
        renderDaily();
        onLdChange();
      }
    });

    // ---- avaliações (chave curso:capítulo) ----
    const evalCourse = $('#evalCourse'), evalChapter = $('#evalChapter'),
      evalDiffBox = $('#evalDiff'), evalComment = $('#evalComment'),
      evalStatus = $('#evalStatus'), evalSummary = $('#evalSummary'), evalList = $('#evalList');
    let avaliacoes = loadAv();
    let diffSel = null;
    function rotuloDiff(d) { return d === 'facil' ? 'Fácil' : d === 'medio' ? 'Médio' : 'Difícil'; }
    function setEvalStatus(msg, kind) {
      if (!evalStatus) return;
      evalStatus.textContent = msg || '';
      evalStatus.className = 'ld-status' + (kind ? ' ' + kind : '');
    }
    function aplicarDiffSel() {
      evalDiffBox.querySelectorAll('.diff-btn').forEach((b) => {
        b.classList.toggle('sel-' + b.dataset.diff, diffSel === b.dataset.diff);
      });
    }
    function carregarAvaliacaoSelecionada() {
      const key = S.avaliacaoKey(evalCourse.value, evalChapter.value);
      const av = avaliacoes[key];
      if (av) {
        diffSel = av.dificuldade;
        evalComment.value = av.comentario || '';
        setEvalStatus('Você já avaliou este capítulo como "' + rotuloDiff(av.dificuldade) + '" em ' + av.data + '. Salvar de novo substitui a avaliação.');
      } else {
        diffSel = null; evalComment.value = ''; setEvalStatus('');
      }
      aplicarDiffSel();
    }
    function popularCapitulos(selectedLegacyId) {
      const curso = evalCourse.value;
      const caps = allChapters.filter((c) => c.curso === curso);
      evalChapter.innerHTML = caps.map((c, i) => {
        const num = String(i).padStart(2, '0');
        return '<option value="' + esc(c.legacyId) + '">' + num + ' · ' + esc(c.titulo) + '</option>';
      }).join('');
      if (selectedLegacyId && caps.some((c) => c.legacyId === selectedLegacyId)) evalChapter.value = selectedLegacyId;
      carregarAvaliacaoSelecionada();
    }
    evalDiffBox.querySelectorAll('.diff-btn').forEach((b) => {
      b.addEventListener('click', () => { diffSel = b.dataset.diff; aplicarDiffSel(); setEvalStatus(''); });
    });
    evalCourse.addEventListener('change', () => popularCapitulos(null));
    evalChapter.addEventListener('change', carregarAvaliacaoSelecionada);
    const evalSaveBtn = $('#evalSaveBtn');
    if (evalSaveBtn) evalSaveBtn.addEventListener('click', () => {
      const legacyId = evalChapter.value;
      if (!legacyId) { setEvalStatus('Escolha um capítulo primeiro.', 'warn'); return; }
      if (!diffSel) { setEvalStatus('Escolha a dificuldade: Fácil, Médio ou Difícil.', 'warn'); return; }
      const cap = allChapters.find((c) => c.curso === evalCourse.value && c.legacyId === legacyId);
      avaliacoes[S.avaliacaoKey(evalCourse.value, legacyId)] = {
        curso: evalCourse.value, titulo: cap ? cap.titulo : legacyId,
        dificuldade: diffSel, comentario: evalComment.value.trim().slice(0, 280), data: resolvedKey,
      };
      saveAv(avaliacoes);
      renderAvaliacoes();
      toast('Avaliação salva');
      setEvalStatus('Avaliação salva: ' + (cap ? cap.titulo : legacyId) + ' — ' + rotuloDiff(diffSel) + '.', 'ok');
    });
    function renderAvaliacoes() {
      const items = Object.keys(avaliacoes).map((k) => {
        const parts = k.split(':');
        return Object.assign({ key: k, curso: parts[0], legacyId: parts.slice(1).join(':') }, avaliacoes[k]);
      }).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
      const cont = { facil: 0, medio: 0, dificil: 0 };
      items.forEach((it) => { if (cont[it.dificuldade] !== undefined) cont[it.dificuldade]++; });
      evalSummary.textContent = items.length === 0
        ? 'Você ainda não avaliou nenhum capítulo. Avalie o primeiro acima.'
        : 'Você avaliou ' + items.length + ' capítulo(s): ' + cont.facil + ' fácil(eis) · ' + cont.medio + ' médio(s) · ' + cont.dificil + ' difícil(eis).';
      if (items.length === 0) { evalList.innerHTML = ''; return; }
      evalList.innerHTML = items.map((it) =>
        '<div class="eval-item" data-eval="' + esc(it.key) + '">' +
        '<div class="ei-head"><b>' + esc(it.titulo) + '</b>' +
        '<span class="eval-badge ' + esc(it.dificuldade) + '">' + rotuloDiff(it.dificuldade) + '</span>' +
        '<span class="ei-meta">' + esc(COURSE_LABELS[it.curso] || it.curso) + ' · ' + esc(it.data) + '</span></div>' +
        (it.comentario ? '<p class="ei-comment">' + esc(it.comentario) + '</p>' : '') +
        '<div class="ei-actions"><button type="button" class="mini-link" data-open-chapter="' + esc(it.legacyId) + '" data-open-course="' + esc(it.curso) + '">abrir capítulo →</button>' +
        '<button type="button" class="mini-link danger" data-del-eval="' + esc(it.key) + '">excluir</button></div>' +
        '</div>').join('');
    }
    evalList.addEventListener('click', (e) => {
      const del = e.target.closest ? e.target.closest('[data-del-eval]') : null;
      if (del) {
        delete avaliacoes[del.dataset.delEval];
        saveAv(avaliacoes);
        renderAvaliacoes();
        toast('Avaliação excluída');
        return;
      }
      const open = e.target.closest ? e.target.closest('[data-open-chapter]') : null;
      if (open) navigate(open.dataset.openCourse, open.dataset.openChapter, true);
    });
    popularCapitulos(null);
    renderAvaliacoes();

    // ---- dúvidas (Q&A pessoal, só local) ----
    const qaInput = $('#qaInput'), qaStatus = $('#qaStatus'), qaList = $('#qaList');
    let duvidas = Array.isArray(ld.duvidas) ? ld.duvidas : [];
    function renderDuvidas() {
      if (!duvidas.length) { qaList.innerHTML = ''; return; }
      qaList.innerHTML = duvidas.map((d, i) =>
        '<div class="qa-item"><p>' + esc(d.texto) + '</p>' +
        '<span class="ei-meta">' + esc(d.data) + '</span> ' +
        '<button type="button" class="mini-link danger" data-del-duvida="' + i + '">excluir</button></div>').join('');
    }
    const qaSaveBtn = $('#qaSaveBtn');
    if (qaSaveBtn) qaSaveBtn.addEventListener('click', () => {
      const txt = qaInput.value.trim().slice(0, 280);
      if (!txt) { qaStatus.textContent = 'Escreva sua dúvida primeiro.'; qaStatus.className = 'ld-status warn'; return; }
      ld = loadLD();
      ld.duvidas = ld.duvidas || [];
      ld.duvidas.unshift({ texto: txt, data: resolvedKey });
      duvidas = ld.duvidas;
      saveLD(ld);
      qaInput.value = '';
      qaStatus.textContent = 'Dúvida salva neste navegador.';
      qaStatus.className = 'ld-status ok';
      renderDuvidas();
      toast('Dúvida salva');
    });
    qaList.addEventListener('click', (e) => {
      const del = e.target.closest ? e.target.closest('[data-del-duvida]') : null;
      if (del) {
        ld = loadLD();
        ld.duvidas.splice(Number(del.dataset.delDuvida), 1);
        duvidas = ld.duvidas;
        saveLD(ld);
        renderDuvidas();
        toast('Dúvida excluída');
      }
    });
    renderDuvidas();

    return {
      getLd: () => loadLD(),
      getResolvedKey: () => resolvedKey,
      renderDaily,
    };
  }

  // Helpers exportados para os testes automatizados (Correção 1): a mesma
  // verificação usada pelo botão "Concluir", sem precisar de DOM.
  window.CursosLicaoDia = { init, sortearLicao, DESAFIOS_CODIGO, TIPOS, XP_POR_LICAO,
    verificarAtividadeLD, garantirBaselineLD, sinaisAtuaisLD, quizRespondidoHoje, compararSaidaLD, quizTotalDoAlvo, dateKeyFromISO };
})();
