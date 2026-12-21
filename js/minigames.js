/* js/minigames.js — Etapa 5: motor genérico de minigames.
   - Os 3 minigames do Curso Snake (L2 direção, L4 linha certa, L8 monte o
     jogo) continuam embutidos no HTML de data/snake.js e são ligados por
     initMinigames(), com as regras idênticas ao v52.
   - Os minigames dos 5 cursos de linguagem vivem em data/minigames.js
     (orientados a dados) e são injetados no capítulo certo por
     initDataMinigames(), antes do quiz.
   Anti-farm (decisão aprovada): a recompensa (+10 XP) é concedida no máximo
   1 vez por minigame e fica persistida em cursos_v2_minigame — no original,
   bastava recarregar a página.
   Melhorias da Etapa 5:
   - As opções dos minigames de escolha são EMBARALHADAS a cada carregamento
     (antes, a certa estava sempre no mesmo lugar); no de ordem, os passos
     também aparecem fora de ordem.
   - O minigame de ordem NÃO apaga mais tudo ao errar (Etapa 1, decisão 8):
     o passo errado só é marcado e desabilitado; o progresso fica.
   - Botão "jogar de novo" após concluir: dá para refazer o minigame
     (praticar), mas o XP só é concedido na primeira vez. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CursosMinigames = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const MG_FEEDBACKS = {
    'mg-direcao': {
      cima: 'Isso! A cobra subiu, comeu a maçã e cresceu — é exatamente o que o "if" decide no jogo.',
      baixo: 'Ops! Abaixo está o próprio corpo da cobra — ela bateria nele. Tente outra direção.',
      esquerda: 'A cobra foi para a esquerda e passou longe da maçã. A maçã está acima — tente de novo.',
      direita: 'A cobra foi para a direita e passou longe da maçã. A maçã está acima — tente de novo.',
    },
    'mg-linha': [
      'pop() tira o ÚLTIMO pedaço — isso faria a cobra encolher, não crescer.',
      'shift() tira o PRIMEIRO pedaço, ou seja, a cabeça — a cobra perderia a cabeça!',
      'Exato! Entrar a nova cabeça na frente SEM tirar o rabo é o truque que faz a cobra crescer.',
      'Isso apagaria a cobra inteira! A lista ficaria vazia e o jogo acabaria.',
    ],
  };
  const MG_CORRECT = { 'mg-direcao': 'cima', 'mg-linha': 2 };
  const MG_ORDER_DONE = 'Perfeito! O jogo está montado na ordem certa: criar, mover, comer e verificar. Agora é só jogar. 🐍';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  /* Fisher-Yates. `rand` injetável para testes (padrão: Math.random). */
  function shuffleArray(arr, rand) {
    const r = rand || Math.random;
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function shuffleDomOptions(container, opts) {
    const shuffled = shuffleArray(opts);
    shuffled.forEach((o) => container.appendChild(o));
    return shuffled;
  }

  /* --- Validação pura das definições (data/minigames.js) --- */
  function validateMinigames(defs, chapterIdsByCourse) {
    const errors = [];
    const seen = {};
    (defs || []).forEach((d, i) => {
      const where = 'minigame[' + i + '] (' + (d.id || '?') + ')';
      if (!d.id) { errors.push(where + ': sem id'); return; }
      if (seen[d.id]) errors.push(where + ': id duplicado');
      seen[d.id] = true;
      if (['fill', 'error', 'order', 'choice'].indexOf(d.type) < 0) errors.push(where + ': tipo inválido: ' + d.type);
      if (!d.course || !d.chapter) errors.push(where + ': sem course/chapter');
      if (chapterIdsByCourse && d.course && chapterIdsByCourse[d.course] &&
          chapterIdsByCourse[d.course].indexOf(d.chapter) < 0) {
        errors.push(where + ': capítulo inexistente: ' + d.course + '/' + d.chapter);
      }
      if (!Array.isArray(d.options) || d.options.length !== 4) errors.push(where + ': precisa de exatamente 4 opções');
      if (!Array.isArray(d.feedbacks) || d.feedbacks.length === 0) errors.push(where + ': sem feedbacks');
      if (d.type === 'order') {
        if (d.feedbacks.length !== 1) errors.push(where + ': ordem precisa de exatamente 1 feedback (o de conclusão)');
      } else {
        if (d.feedbacks.length !== 4) errors.push(where + ': precisa de 1 feedback por opção (4)');
        if (typeof d.correct !== 'number' || d.correct < 0 || d.correct > 3) errors.push(where + ': correct fora de 0..3');
      }
      if (!d.title || !d.text) errors.push(where + ': sem título ou texto');
      if ((d.type === 'fill' || d.type === 'error') && !d.code) errors.push(where + ': tipo ' + d.type + ' precisa de code');
      if (d.type === 'fill' && d.code && d.code.indexOf('___') < 0) errors.push(where + ': fill precisa de ___ no code');
    });
    return errors;
  }

  /* --- HTML de um minigame orientado a dados (string pura, testável) --- */
  function buildMinigameHTML(def) {
    const typeAttr = def.type === 'fill' || def.type === 'error' || def.type === 'choice' ? 'codigo' : 'ordem';
    const opts = def.options.map((label, i) => {
      const ordem = def.type === 'order' ? ' data-mg-ordem="' + (i + 1) + '"' : '';
      return '<button class="mg-opt" data-mg-idx="' + i + '"' + ordem + ' type="button"><code>' + esc(label) + '</code></button>';
    }).join('\n');
    return '<div class="minigame" data-mg="' + esc(def.id) + '" data-mg-type="' + typeAttr + '">' +
      '<div class="mg-title">🎮 MINIGAME · ' + esc(def.title.toUpperCase()) + '</div>' +
      '<p class="mg-text">' + esc(def.text) + '</p>' +
      (def.code ? '<pre class="mg-code">' + esc(def.code) + '</pre>' : '') +
      '<div class="mg-opts">\n' + opts + '\n</div>' +
      '<p class="mg-feedback"></p>' +
      '</div>';
  }

  /* Normaliza um minigame (embutido ou orientado a dados) para a mesma
     descrição: { id, kind: 'choice'|'order', keyAttr, correct, feedback(key),
     doneText }. `keyAttr` diz de onde sai a chave da opção clicada. */
  function describeEmbedded(mg) {
    const id = mg.dataset.mg;
    const type = mg.dataset.mgType;
    if (type === 'ordem') {
      return { id, kind: 'order', keyAttr: 'ordem',
        feedback: () => MG_ORDER_DONE };
    }
    const keyAttr = type === 'direcao' ? 'dir' : 'idx';
    return { id, kind: 'choice', keyAttr,
      correct: MG_CORRECT[id],
      feedback: (key) => MG_FEEDBACKS[id][key] };
  }
  function describeData(def) {
    if (def.type === 'order') {
      return { id: def.id, kind: 'order', keyAttr: 'ordem',
        feedback: () => def.feedbacks[0] };
    }
    return { id: def.id, kind: 'choice', keyAttr: 'idx',
      correct: def.correct,
      feedback: (key) => def.feedbacks[key] };
  }
  function optionKey(opt, keyAttr) {
    if (keyAttr === 'dir') return opt.dataset.mgDir;
    if (keyAttr === 'ordem') return Number(opt.dataset.mgOrdem);
    return Number(opt.dataset.mgIdx);
  }

  /* Liga UM minigame já presente no DOM (embutido ou injetado). `engine` =
     { minigameDone(course, id), onMinigameSolved(course, id) } do motor. */
  function wireMinigame(mg, desc, course, engine) {
    const feedback = mg.querySelector('.mg-feedback');
    const optsBox = mg.querySelector('.mg-opts');
    const opts = Array.from(mg.querySelectorAll('.mg-opt'));
    let rewarded = !!(engine && engine.minigameDone && engine.minigameDone(course, desc.id));
    let done = rewarded;
    function showFeedback(text) {
      if (!feedback) return;
      feedback.textContent = text;
      feedback.classList.add('show');
    }
    function reward() {
      if (rewarded) return;
      rewarded = true;
      done = true;
      if (engine && engine.onMinigameSolved) engine.onMinigameSolved(course, desc.id);
    }
    // Botão "jogar de novo": refazer sem XP extra.
    let retryBtn = null;
    if (typeof document !== 'undefined' && document.createElement) {
      retryBtn = document.createElement('button');
      retryBtn.className = 'mg-retry';
      retryBtn.type = 'button';
      retryBtn.textContent = '↻ jogar de novo (sem XP extra)';
      retryBtn.hidden = true;
      retryBtn.addEventListener('click', () => {
        done = false;
        opts.forEach((o) => { o.disabled = false; o.classList.remove('correct', 'wrong', 'picked'); delete o.dataset.picked; });
        if (feedback) { feedback.textContent = ''; feedback.classList.remove('show'); }
        if (desc.kind === 'choice' || desc.kind === 'order') shuffleDomOptions(optsBox, opts);
        retryBtn.hidden = true;
      });
      mg.appendChild(retryBtn);
    }
    function finish() {
      done = true;
      if (retryBtn) retryBtn.hidden = false;
    }
    if (rewarded) {
      // Estado persistido: mostra como concluído sem dar XP de novo.
      opts.forEach((o) => { o.disabled = true; });
      const correctOpt = desc.kind === 'order'
        ? opts[0]
        : opts.find((o) => String(optionKey(o, desc.keyAttr)) === String(desc.correct));
      if (correctOpt && desc.kind === 'choice') correctOpt.classList.add('correct');
      if (desc.kind === 'order') opts.forEach((o) => o.classList.add('picked'));
      showFeedback('Minigame já concluído — XP concedido anteriormente.');
      if (retryBtn) retryBtn.hidden = false;
      return;
    }
    // Embaralha as opções a cada carregamento (a certa não fica sempre no
    // mesmo lugar; no de ordem, os passos aparecem fora de ordem).
    if (optsBox && opts.length > 1) shuffleDomOptions(optsBox, opts);
    if (desc.kind === 'choice') {
      opts.forEach((opt) => {
        opt.addEventListener('click', () => {
          if (done) return;
          const key = optionKey(opt, desc.keyAttr);
          const isCorrect = String(key) === String(desc.correct);
          if (isCorrect) {
            opt.classList.add('correct');
            showFeedback(desc.feedback(key));
            reward();
            opts.forEach((o) => { if (o !== opt) o.disabled = true; });
            finish();
          } else {
            opt.classList.add('wrong');
            opt.disabled = true;
            showFeedback(desc.feedback(key));
          }
        });
      });
    }
    if (desc.kind === 'order') {
      const state = { next: 1 };
      const resetOrder = () => { state.next = 1; };
      // o botão "jogar de novo" precisa zerar a sequência (o `next` vive
      // num closure; sem isso, o segundo jogo começaria já terminado)
      if (retryBtn) {
        retryBtn.addEventListener('click', resetOrder);
      }
      opts.forEach((opt) => {
        opt.addEventListener('click', () => {
          if (done) return;
          if (opt.classList.contains('picked')) return;
          const ordem = Number(opt.dataset.mgOrdem);
          if (ordem === state.next) {
            opt.classList.add('picked');
            opt.classList.remove('wrong');
            opt.dataset.picked = String(state.next);
            state.next += 1;
            if (state.next > opts.length) {
              showFeedback(desc.feedback());
              reward();
              finish();
            } else {
              showFeedback('Passo ' + (state.next - 1) + ' de ' + opts.length + ' certo — continue na ordem!');
            }
          } else {
            // Etapa 5: errar NÃO apaga mais o progresso e NÃO desabilita a
            // opção — ela pode ser o próximo passo certo depois. Só avisa e
            // deixa o aluno tentar outra (antes, a sequência recomeçava).
            opt.classList.add('wrong');
            showFeedback('Essa não é a próxima — os passos que você já acertou continuam marcados. Tente outra opção.');
          }
        });
      });
    }
  }

  // initMinigames(root, course, engine): liga os minigames EMBUTIDOS no
  // conteúdo renderizado (só o Curso Snake tem, no HTML de data/snake.js).
  function initMinigames(root, course, engine) {
    root.querySelectorAll('.minigame').forEach((mg) => {
      wireMinigame(mg, describeEmbedded(mg), course, engine);
    });
  }

  /* Constrói o elemento DOM de um minigame orientado a dados (via
     createElement, sem parse de HTML — funciona com o DOM real e é
     testável). Espelha buildMinigameHTML. */
  function buildMinigameElement(def, doc) {
    const mg = doc.createElement('div');
    mg.className = 'minigame';
    mg.dataset.mg = def.id;
    mg.dataset.mgType = def.type === 'order' ? 'ordem' : 'codigo';
    const title = doc.createElement('div');
    title.className = 'mg-title';
    title.textContent = '🎮 MINIGAME · ' + def.title.toUpperCase();
    mg.appendChild(title);
    const text = doc.createElement('p');
    text.className = 'mg-text';
    text.textContent = def.text;
    mg.appendChild(text);
    if (def.code) {
      const pre = doc.createElement('pre');
      pre.className = 'mg-code';
      pre.textContent = def.code;
      mg.appendChild(pre);
    }
    const box = doc.createElement('div');
    box.className = 'mg-opts';
    def.options.forEach((label, i) => {
      const b = doc.createElement('button');
      b.className = 'mg-opt';
      b.type = 'button';
      b.dataset.mgIdx = String(i);
      if (def.type === 'order') b.dataset.mgOrdem = String(i + 1);
      const code = doc.createElement('code');
      code.textContent = label;
      b.appendChild(code);
      box.appendChild(b);
    });
    mg.appendChild(box);
    const fb = doc.createElement('p');
    fb.className = 'mg-feedback';
    mg.appendChild(fb);
    return mg;
  }

  /* initDataMinigames(root, course, defs, engine): injeta os minigames
     orientados a dados (data/minigames.js) no capítulo certo, antes do quiz,
     e os liga. Sem defs para o curso, não faz nada. */
  function initDataMinigames(root, course, defs, engine) {
    (defs || []).filter((d) => d.course === course).forEach((def) => {
      const section = root.querySelector('#' + def.chapter) ||
        root.querySelector('section[id="' + def.chapter + '"]');
      if (!section) return;
      if (section.querySelector('[data-mg="' + def.id + '"]')) return; // já injetado
      const mg = buildMinigameElement(def, document);
      const quiz = section.querySelector('.quiz');
      if (quiz) section.insertBefore(mg, quiz);
      else section.appendChild(mg);
      wireMinigame(mg, describeData(def), course, engine);
    });
  }

  return { initMinigames, initDataMinigames, buildMinigameHTML, buildMinigameElement, validateMinigames,
    shuffleArray, MG_CORRECT, MG_FEEDBACKS };
});
