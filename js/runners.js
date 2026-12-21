/* js/runners.js — Etapa 5: executores por curso, registrados num único
   despachante global (window.runCode / window.copyCode), como no v52.
   O motor (app.js) injeta os callbacks de gamificação via window.Cursos:
   - Cursos.onCodeRun(course): +2 XP e contador (uma vez por execução REAL;
     Java/Snake/LD NÃO contam — revelar saída pré-escrita não dá XP).
   - Cursos.toast(msg): mostra o toast do shell único.
   Particularidades preservadas:
   - python: execução REAL via Pyodide (CDN), stdout/stderr, input() via prompt.
   - html/css: pré-visualização real em iframe srcdoc (sandbox SEM
     allow-same-origin — Etapa 5: a combinação anterior era desaconselhada;
     com allow-popups desde as pendências A/B de 21/12/2026, para que
     target="_blank" abra nova aba — o popup herda o sandbox, sem acesso
     à página do curso).
   - js: execução real em iframe sandbox="allow-scripts allow-popups"
     com console capturado (o allow-popups é só para links/janelas novas;
     a origem continua opaca, sem allow-same-origin).
   - java/snake/licao-dia: NÃO executam — revelam a saída pré-escrita
     (comportamento original, agora avisado com honestidade no toast).
   Novidades da Etapa 5:
   - Mensagens de erro compreensíveis: erros comuns de Python e JS ganham
     uma explicação em português (o erro original continua visível).
   - Python: falha ao carregar o Pyodide (sem internet) tem mensagem própria;
     saída muito longa é cortada (proteção contra laço infinito imprimindo).
   - JS: o código do aluno não pode mais "escapar" do <script> do quadro
     (</script> é neutralizado); console.error/warn também são capturados.
   - CSS: código só-CSS (sem HTML) é envolvido numa página de demonstração,
     para o aluno ver o efeito em vez de uma página em branco.
   Correção 2 (21/12/2026): o executor de JS agora aceita HTML + <script>
   juntos — o código é dividido em segmentos (buildJsFrame) e o quadro é
   montado com cada parte no lugar certo, sem mudar o isolamento.
   - Editor: Tab insere 2 espaços; botão "restaurar" devolve o código
     original do exemplo (guardado em dataset.original).
   - Java: investigação da Etapa 5 (ver ETAPA-5-relatorio.md): execução real
     no navegador ou por serviço externo NÃO é viável sem autorização —
     o Piston público virou whitelist (401 sem chave desde 15/02/2026) e o
     CheerpJ 5 (JDK inteiro no navegador, grátis p/ projeto aberto com
     crédito) é pesado e exige decisão do Diego. Java continua demonstrativo,
     com o aviso honesto mantido. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.CursosRunners = api;
    root.__courseRunners = api.RUNNERS;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var MAX_OUT = 5000; // caracteres de saída exibidos (corta laço infinito)

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* --- Erros compreensíveis (funções puras, testáveis em Node) --- */
  /* Dicas em português para erros comuns. Formato: [regex, texto] — o texto
     pode usar {1}, {2}... para os grupos capturados. São dados (não funções)
     para que a mesma tabela possa ser injetada no quadro do JavaScript. */
  var PY_ERROR_HINTS = [
    [/NameError:\s*name '([^']+)'/, 'O Python não conhece o nome "{1}". Verifique se a variável foi criada antes de usar (letra maiúscula/minúscula conta!) ou se há um erro de digitação.'],
    [/SyntaxError/, 'Erro de sintaxe: o Python não entendeu a frase. Confira parênteses, dois-pontos (:) no fim do if/for/def e aspas abertas sem fechar.'],
    [/IndentationError|expected an indented block/, 'Erro de indentação: depois de if, for, while ou def, as linhas de dentro precisam começar com espaços (geralmente 4).'],
    [/ZeroDivisionError/, 'Divisão por zero: nenhum número pode ser dividido por 0. Verifique o divisor antes de dividir.'],
    [/IndexError: list index out of range/, 'Índice fora da lista: você tentou acessar uma posição que não existe. Lembre-se: a primeira posição é 0 e a última é o tamanho menos 1.'],
    [/KeyError: '([^']+)'/, 'Chave "{1}" não existe neste dicionário. Verifique a ortografia da chave.'],
    [/TypeError: .*unsupported operand/, 'Tipos incompatíveis na conta: não dá para somar, por exemplo, texto com número. Converta com int(), float() ou str() antes.'],
    [/TypeError: .*not callable/, 'Você tentou "chamar" algo que não é uma função — por exemplo, usou parênteses numa variável comum.'],
    [/ValueError: invalid literal for int\(\)/, 'int() recebeu um texto que não é número (ex.: int("dez")). Só dá para converter textos que são dígitos.'],
    [/AttributeError: '([^']+)' object has no attribute '([^']+)'/, 'O objeto do tipo {1} não tem "{2}". Confira o nome do método/atributo.'],
    [/ModuleNotFoundError: No module named '([^']+)'/, 'O módulo "{1}" não está disponível aqui. No navegador só funcionam módulos da biblioteca padrão do Python.'],
  ];
  var JS_ERROR_HINTS = [
    [/([^ ]+) is not defined/, '"{1}" não foi definido. Verifique se a variável foi criada antes de usar (letra maiúscula/minúscula conta!) ou se há um erro de digitação.'],
    [/Unexpected token/, 'Erro de sintaxe: o JavaScript não entendeu algo — confira parênteses, chaves { } e vírgulas/ponto-e-vírgula.'],
    [/Unexpected end of input/, 'O código parece incompleto: falta fechar alguma chave } ou parêntese ).'],
    [/Cannot read properties of (null|undefined)/, 'Você tentou ler algo de um valor vazio (null/undefined). Verifique se a variável recebeu um valor antes.'],
    [/is not a function/, 'Você tentou chamar como função algo que não é função — confira o nome e se a variável guarda mesmo uma função.'],
    [/Cannot set properties of (null|undefined)/, 'Você tentou mudar uma propriedade de algo vazio. O elemento/variável existe mesmo? Confira o nome.'],
    [/Assignment to constant variable/, 'Você tentou mudar uma variável criada com const. Use let se o valor vai mudar.'],
    [/Maximum call stack size exceeded/, 'A função chamou a si mesma sem parar (recursão infinita). Verifique a condição de parada.'],
  ];
  function friendlyHint(hints, msg) {
    for (var i = 0; i < hints.length; i++) {
      var m = String(msg).match(hints[i][0]);
      if (m) {
        return hints[i][1].replace(/\{(\d)\}/g, function (_, n) { return m[Number(n)] || ''; });
      }
    }
    return null;
  }
  function friendlyPythonError(msg) { return friendlyHint(PY_ERROR_HINTS, msg); }
  function friendlyJsError(msg) { return friendlyHint(JS_ERROR_HINTS, msg); }

  /* Formata um erro para exibição: o erro original (sempre) + a dica em
     português, quando houver uma conhecida. */
  function formatError(kind, rawMsg) {
    var hint = kind === 'python' ? friendlyPythonError(rawMsg) : friendlyJsError(rawMsg);
    var html = '<span class="lbl">ERRO</span>' + esc(String(rawMsg));
    if (hint) html += '\n\n💡 ' + esc(hint);
    return html;
  }
  function truncateOutput(text) {
    if (text.length <= MAX_OUT) return text;
    return text.slice(0, MAX_OUT) + '\n… (saída cortada: mais de ' + MAX_OUT + ' caracteres — pode ser um laço imprimindo sem parar)';
  }
  /* Neutraliza </script> dentro do código do aluno, para ele não "escapar"
     do <script> do quadro de execução do JavaScript. */
  function escapeScriptClose(code) {
    return String(code).replace(/<\/script/gi, '<\\/script');
  }
  /* Código só-CSS (sem nenhuma tag HTML) não renderiza nada sozinho: envolve
     numa página de demonstração com elementos comuns, para o aluno ver o
     efeito das regras que escreveu. */
  function isPureCss(code) {
    var t = String(code).trim();
    return t.length > 0 && t.indexOf('<') < 0 && (t.indexOf('{') >= 0 || t.indexOf(':') >= 0);
  }
  function wrapCssDemo(code) {
    if (!isPureCss(code)) return code;
    return '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>\n' + code +
      '\n</style></head><body style="font-family:sans-serif;padding:12px;">' +
      '<h1>Título de demonstração</h1><p>Um parágrafo para testar o seu CSS.</p>' +
      '<div class="caixa">Uma caixa (.caixa)</div>' +
      '<button>Um botão</button>' +
      '<p class="destaque">Texto com a classe .destaque</p>' +
      '</body></html>';
  }

  function copyCode(btn) {
    const pre = btn.closest('.codeblock').querySelector('pre');
    if (!pre) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pre.innerText).then(() => {
        const old = btn.textContent;
        btn.textContent = 'copiado!';
        setTimeout(() => { btn.textContent = old; }, 1400);
      });
    }
  }
  function restoreCode(btn) {
    const block = btn.closest('.codeblock');
    const pre = block.querySelector('pre.code-editor');
    const status = block.querySelector('.cb-status');
    if (!pre || !block.dataset.original) return;
    pre.innerText = block.dataset.original;
    if (status) { status.textContent = 'código original do exemplo restaurado.'; status.classList.add('shown'); }
  }
  function placeholderOuts(root, course) {
    const reveal = course === 'java' || course === 'snake' || course === 'licao-dia';
    root.querySelectorAll('.codeblock').forEach((cb) => {
      const out = cb.nextElementSibling;
      if (out && out.classList.contains('out')) {
        // Etapa 4: nos cursos "reveal", a saída pré-escrita é guardada
        // antes de ser escondida — sem isso, runReveal só mostrava o
        // texto do aviso e o resultado esperado se perdia (o .out era
        // sobrescrito aqui e nunca restaurado).
        if (reveal && !out.dataset.expected) out.dataset.expected = out.innerHTML;
        out.innerHTML = reveal
          ? '<span class="lbl">SAÍDA</span><span class="out-placeholder">clique em “Ver saída demonstrativa” para ver a saída pré-escrita deste exemplo — não é execução real</span>'
          : '<span class="lbl">SAÍDA</span><span class="out-placeholder">clique em ▶ executar para ver o resultado real deste código</span>';
        out.classList.add('shown', 'placeholder');
      }
      // Decisão 3 (Diego, 20/12/2026): em Java/Snake/Lição do Dia o botão
      // NÃO promete execução — é "Ver saída demonstrativa".
      if (reveal) {
        cb.querySelectorAll('.cb-btn.run').forEach((b) => { b.textContent = 'Ver saída demonstrativa'; });
      }
      // Etapa 5: guarda o código original e oferece "restaurar".
      const pre = cb.querySelector('pre.code-editor');
      if (pre && pre.innerText && !cb.dataset.original) cb.dataset.original = pre.innerText;
      if (!cb.querySelector('.cb-status')) {
        const st = document.createElement('div');
        st.className = 'cb-status';
        cb.appendChild(st);
      }
      const actions = cb.querySelector('.cb-actions');
      if (actions && !actions.querySelector('.cb-btn.restore')) {
        const rb = document.createElement('button');
        rb.className = 'cb-btn restore';
        rb.type = 'button';
        rb.textContent = 'restaurar';
        rb.title = 'Voltar ao código original do exemplo';
        rb.addEventListener('click', function () { restoreCode(rb); });
        actions.appendChild(rb);
      }
    });
  }

  /* --- Editor: Tab insere 2 espaços (em vez de pular o foco) --- */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !e.target || !e.target.closest) return;
      const ed = e.target.closest('.code-editor');
      if (!ed) return;
      e.preventDefault();
      if (document.execCommand) {
        try { document.execCommand('insertText', false, '  '); return; } catch (err) { /* cai para o fallback */ }
      }
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0);
        range.deleteFromDocument();
        range.insertNode(document.createTextNode('  '));
        range.collapse(false);
      }
    });
  }

  /* --- Python real (Pyodide) --- */
  let pyodideInstance = null;
  let pyodideLoading = null;
  function getPyodide() {
    if (pyodideInstance) return Promise.resolve(pyodideInstance);
    if (pyodideLoading) return pyodideLoading;
    pyodideLoading = loadPyodide().then((py) => { pyodideInstance = py; return py; });
    return pyodideLoading;
  }
  async function runPython(btn) {
    const block = btn.closest('.codeblock');
    const pre = block.querySelector('pre.code-editor');
    const out = block.nextElementSibling;
    const status = block.querySelector('.cb-status');
    const code = pre.innerText;
    out.classList.remove('shown', 'err', 'placeholder');
    out.innerHTML = '<span class="lbl">SAÍDA</span>';
    if (status) { status.textContent = 'Carregando Python no navegador (só na primeira vez)...'; status.classList.add('shown'); }
    btn.disabled = true;
    const oldLabel = btn.textContent;
    btn.textContent = '...';
    let py;
    try {
      py = await getPyodide();
    } catch (loadErr) {
      // Falha ao BAIXAR o interpretador (quase sempre: sem internet).
      out.classList.add('shown', 'err');
      out.innerHTML = '<span class="lbl">ERRO AO CARREGAR O PYTHON</span>' +
        esc('Não consegui baixar o interpretador Python (Pyodide). Verifique sua conexão com a internet e tente de novo — o resto da página continua funcionando.') +
        '\n\nDetalhe técnico: ' + esc(String(loadErr && loadErr.message || loadErr));
      if (status) status.classList.remove('shown');
      btn.disabled = false;
      btn.textContent = oldLabel;
      return;
    }
    try {
      if (status) status.textContent = 'Executando...';
      let captured = '';
      py.setStdout({ batched: (msg) => { captured += msg + '\n'; } });
      py.setStderr({ batched: (msg) => { captured += msg + '\n'; } });
      py.globals.set('_prompt_fn', (msg) => window.prompt(msg || '') || '');
      await py.runPythonAsync(
        'import builtins\n' +
        'def input(prompt=\'\'):\n' +
        '    return _prompt_fn(prompt)\n' +
        'builtins.input = input\n');
      await py.runPythonAsync(code);
      out.innerHTML = '<span class="lbl">SAÍDA</span>' + esc(truncateOutput(captured.trim()) || '(sem saída)');
      out.classList.add('shown');
      if (window.Cursos) window.Cursos.onCodeRun('python');
      if (status) status.classList.remove('shown');
    } catch (err) {
      out.classList.add('shown', 'err');
      out.innerHTML = formatError('python', String(err.message || err));
      if (status) status.classList.remove('shown');
    } finally {
      btn.disabled = false;
      btn.textContent = oldLabel;
    }
  }

  /* --- HTML / CSS: pré-visualização real --- */
  function runHtmlPreview(btn, course) {
    const block = btn.closest('.codeblock');
    const pre = block.querySelector('pre.code-editor');
    const out = block.nextElementSibling;
    const status = block.querySelector('.cb-status');
    let code = pre.innerText;
    // Etapa 5: CSS puro ganha uma página de demonstração (senão a
    // pré-visualização ficava em branco e parecia que nada aconteceu).
    if (course === 'css') code = wrapCssDemo(code);
    out.classList.remove('placeholder', 'err');
    out.innerHTML = '<span class="lbl">RESULTADO (renderizado pelo navegador)</span>' +
      '<iframe class="html-preview" sandbox="allow-popups" title="Pré-visualização"></iframe>';
    out.querySelector('iframe').srcdoc = code;
    out.classList.add('shown');
    if (status) {
      status.textContent = course === 'css' && isPureCss(pre.innerText)
        ? 'CSS aplicado numa página de demonstração (título, parágrafo, caixa e botão).'
        : 'Pré-visualização real: o navegador renderizou o seu código num quadro isolado (sem acesso à página do curso).';
      status.classList.add('shown');
    }
    if (window.Cursos) window.Cursos.onCodeRun(course);
  }

  /* --- JavaScript: execução real em iframe --- */
  /* Tabela de dicas injetada no quadro do JavaScript: [regex-fonte, dica]. */
  var JS_FRIENDLY_TABLE = JSON.stringify(JS_ERROR_HINTS.map(function (h) { return [h[0].source, h[1]]; }));

  /* --- Correção 2: JavaScript misto (HTML + <script>) ---
     Diagnóstico: o executor antigo tirava só o embrulho <script> externo
     (um <script> no início e um </script> no fim). Qualquer HTML fora dele
     — <h1>, <p>, <button>... — caía dentro do <script> do quadro e virava
     erro de sintaxe ("Unexpected token '<'"). Os 70 blocos atuais do curso
     não são afetados (a Parte D já os adaptou para insertAdjacentHTML),
     mas qualquer exemplo novo (ou código digitado pelo aluno) que misture
     HTML e JS falhava. A correção divide o código em segmentos e monta o
     quadro com cada parte no lugar certo, sem tocar no isolamento
     (o iframe continua sem allow-same-origin; o allow-popups veio depois,
     nas pendências A/B de 21/12/2026, só para abrir nova aba) e sem
     executar nada duas vezes. */
  var JS_FRAME_STYLE = 'body{ font-family: sans-serif; padding: 12px; color:#222; background:#fff; }' +
    '#console-saida{ font-family: "JetBrains Mono", monospace; background:#0b0d12; color:#7ec699; padding:10px 12px; border-radius:6px; margin-top:12px; white-space:pre-wrap; font-size:13px; min-height:20px; }' +
    '#console-saida .err-line{ color:#e07a7a; }' +
    '#console-saida .warn-line{ color:#e8c15a; }';
  /* Captador de console + dicas em português, injetado no quadro ANTES do
     código do aluno (mesmo conteúdo de antes da Correção 2, só movido para
     uma função para ser reutilizado nos quadros mistos). */
  function jsConsoleHarness() {
    return '<script>' +
      'var _origLog = console.log, _origErr = console.error, _origWarn = console.warn;' +
      'var _out = document.getElementById("console-saida");' +
      'function _fmt(a){ return (typeof a === "object" && a !== null) ? JSON.stringify(a) : String(a); }' +
      'function _write(cls, text){ var d = document.createElement("div"); if (cls) d.className = cls; d.textContent = text; _out.appendChild(d); }' +
      'console.log = function(){ var args = Array.prototype.slice.call(arguments); _write("", args.map(_fmt).join(" ")); _origLog.apply(console, arguments); };' +
      'console.error = function(){ var args = Array.prototype.slice.call(arguments); _write("err-line", "Erro: " + args.map(_fmt).join(" ")); _origErr.apply(console, arguments); };' +
      'console.warn = function(){ var args = Array.prototype.slice.call(arguments); _write("warn-line", "Aviso: " + args.map(_fmt).join(" ")); _origWarn.apply(console, arguments); };' +
      'var _HINTS = ' + JS_FRIENDLY_TABLE + ';' +
      'function _hint(msg){ for (var i = 0; i < _HINTS.length; i++) { var m = msg.match(new RegExp(_HINTS[i][0])); if (m) { return _HINTS[i][1].replace(/\\{(\\d)\\}/g, function(_, n){ return m[Number(n)] || ""; }); } } return ""; }' +
      // e.preventDefault(): o erro do código do aluno é mostrado DENTRO do
      // quadro (#console-saida, com dica) e NÃO vaza como exceção não tratada
      // para a página do curso.
      'window.addEventListener("error", function(e){ e.preventDefault(); var h = _hint(e.message || ""); _write("err-line", "Erro: " + e.message + (h ? "\\n\\uD83D\\uDCA1 " + h : "")); });' +
      '<\/script>';
  }
  /* Atributos permitidos numa tag <script> do aluno (o resto é descartado:
     nada de onload/onclick etc. dentro do quadro). */
  var SCRIPT_ATTRS_OK = ['src', 'type', 'async', 'defer', 'crossorigin', 'integrity', 'referrerpolicy', 'nomodule'];
  function cleanScriptAttrs(attrs) {
    var kept = [];
    String(attrs || '').replace(/([\w-]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g, function (m, name, value) {
      if (SCRIPT_ATTRS_OK.indexOf(name.toLowerCase()) >= 0) kept.push(value === undefined ? name : name + '=' + value);
      return '';
    });
    return kept.join(' ');
  }
  /* Procura o </script> que fecha um bloco de JS, ignorando os que estão
     dentro de strings ('...', "...", `...` com ${}) ou de comentários
     (// de linha e blocos). Devolve o índice ou -1 se não houver fechamento. */
  function findScriptClose(s, from) {
    var i = from, n = s.length, state = 'code', tplStack = [];
    while (i < n) {
      var ch = s[i], nx = s[i + 1];
      if (state === 'code') {
        if (ch === "'") state = 'sq';
        else if (ch === '"') state = 'dq';
        else if (ch === '`') state = 'tpl';
        else if (ch === '/' && nx === '/') state = 'line';
        else if (ch === '/' && nx === '*') state = 'block';
        else if (ch === '{') { if (tplStack.length) tplStack[tplStack.length - 1].depth++; }
        else if (ch === '}') {
          if (tplStack.length) {
            if (tplStack[tplStack.length - 1].depth === 0) { tplStack.pop(); state = 'tpl'; }
            else tplStack[tplStack.length - 1].depth--;
          }
        }
        else if (ch === '<' && s.slice(i, i + 8).toLowerCase() === '</script') {
          var after = s[i + 8];
          if (after === undefined || after === '>' || after === '/' || /\s/.test(after)) return i;
        }
        i++;
      } else if (state === 'sq' || state === 'dq') {
        var q = state === 'sq' ? "'" : '"';
        if (ch === '\\') i += 2;
        else if (ch === q) { state = 'code'; i++; }
        else if (ch === '\n') { state = 'code'; i++; }
        else i++;
      } else if (state === 'tpl') {
        if (ch === '\\') i += 2;
        else if (ch === '`') { state = 'code'; i++; }
        else if (ch === '$' && nx === '{') { tplStack.push({ depth: 0 }); state = 'code'; i += 2; }
        else i++;
      } else if (state === 'line') {
        if (ch === '\n') state = 'code';
        i++;
      } else { /* block */
        if (ch === '*' && nx === '/') { state = 'code'; i += 2; } else i++;
      }
    }
    return -1;
  }
  /* Divide o código em segmentos {type:'html'|'script', content, attrs}.
     O que está fora de <script> é HTML; o que está dentro é JS. */
  function splitJsMixed(code) {
    var s = String(code), segs = [], i = 0, n = s.length;
    var openRe = /<script\b[^>]*>/gi;
    while (i < n) {
      openRe.lastIndex = i;
      var m = openRe.exec(s);
      if (!m) { if (i < n) segs.push({ type: 'html', content: s.slice(i) }); break; }
      if (m.index > i) segs.push({ type: 'html', content: s.slice(i, m.index) });
      var attrs = m[0].replace(/^<script/i, '').replace(/>$/, '').trim();
      var bodyStart = openRe.lastIndex;
      var close = findScriptClose(s, bodyStart);
      if (close < 0) { segs.push({ type: 'script', content: s.slice(bodyStart), attrs: attrs }); break; }
      segs.push({ type: 'script', content: s.slice(bodyStart, close), attrs: attrs });
      var gt = s.indexOf('>', close);
      i = gt < 0 ? n : gt + 1;
    }
    return segs;
  }
  /* Sem nenhuma tag <script>, o código é HTML quando começa com uma tag
     conhecida (ou doctype). JS puro que só compara com < (ex.: a < b) não
     começa com tag, então continua sendo tratado como JS. */
  var HTML_START_RE = /^(?:<!doctype|<html\b|<(?:div|p|h[1-6]|span|button|input|ul|ol|li|section|article|header|footer|main|nav|form|table|img|a|label|select|textarea|strong|em|br|hr)\b)/i;
  function looksLikeHtml(code) { return HTML_START_RE.test(String(code).trim()); }
  /* Monta o srcdoc do quadro do JavaScript (função pura, testável em Node).
     - JS puro (sem <script> e sem cara de HTML): um único <script>, como antes.
     - Só HTML: renderiza como página, sem quadro de console.
     - Misto: HTML no corpo + cada <script> numa tag própria, na ordem.
     - Documento HTML completo (doctype/<html>): usa como está, só injeta o
       captador de console no início do <body> (ou após </head>).
     Cada parte aparece uma só vez; o isolamento não muda (o iframe
     continua sem allow-same-origin; o allow-popups, aplicado nas
     pendências A/B de 21/12/2026, só deixa links e window.open abrirem
     nova aba — o popup herda o sandbox e não acessa a página do curso). */
  function buildJsFrame(code) {
    var s = String(code);
    if (/<!doctype/i.test(s) || /<html[\s>]/i.test(s)) {
      var inject = '<div id="console-saida"></div>' + jsConsoleHarness();
      var bodyTag = s.match(/<body\b[^>]*>/i);
      if (bodyTag) return s.slice(0, bodyTag.index + bodyTag[0].length) + inject + s.slice(bodyTag.index + bodyTag[0].length);
      var headClose = s.match(/<\/head\s*>/i);
      if (headClose) return s.slice(0, headClose.index + headClose[0].length) + inject + s.slice(headClose.index + headClose[0].length);
      return inject + s;
    }
    var segs = splitJsMixed(s);
    var hasScript = segs.some(function (g) { return g.type === 'script'; });
    var headHtml = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>' + JS_FRAME_STYLE + '</style></head><body>';
    if (!hasScript) {
      // Sem <script>, splitJsMixed devolve tudo como "html" — por isso a
      // decisão aqui é só looksLikeHtml (código que começa com tag), e não
      // "tem conteúdo", senão JS puro também cairia como HTML.
      if (looksLikeHtml(s)) return headHtml + s + '</body></html>';
      return headHtml + '<div id="console-saida"></div>' + jsConsoleHarness() +
        '<script>' + escapeScriptClose(s) + '<\/script></body></html>';
    }
    var bodyHtml = '<div id="console-saida"></div>' + jsConsoleHarness();
    for (var i = 0; i < segs.length; i++) {
      var g = segs[i];
      if (g.type === 'html') { bodyHtml += g.content; continue; }
      var attrs = cleanScriptAttrs(g.attrs);
      if (/\bsrc\s*=/.test(attrs)) bodyHtml += '<script' + (attrs ? ' ' + attrs : '') + '><\/script>';
      else bodyHtml += '<script' + (attrs ? ' ' + attrs : '') + '>' + escapeScriptClose(g.content) + '<\/script>';
    }
    return headHtml + bodyHtml + '</body></html>';
  }
  function runJavascript(btn) {
    const block = btn.closest('.codeblock');
    const pre = block.querySelector('pre.code-editor');
    const out = block.nextElementSibling;
    const status = block.querySelector('.cb-status');
    const code = pre.innerText;
    // Correção 2: o quadro é montado por buildJsFrame (acima) — HTML fora
    // de <script> vira HTML de verdade, cada <script> vira uma tag própria
    // e JS puro continua num único <script>. O isolamento não muda, exceto
    // o allow-popups (pendências A/B, 21/12/2026): links e window.open
    // abrem nova aba; o popup herda o sandbox, sem acesso à página.
    const wrapped = buildJsFrame(code);
    out.classList.remove('placeholder', 'err');
    out.innerHTML = '<span class="lbl">RESULTADO (executado pelo navegador, num quadro isolado)</span>' +
      '<iframe class="html-preview" sandbox="allow-scripts allow-popups" title="Pré-visualização"></iframe>';
    out.querySelector('iframe').srcdoc = wrapped;
    out.classList.add('shown');
    if (status) {
      status.textContent = 'O código rodou isolado num quadro: se ele travar (laço infinito), só a pré-visualização trava — recarregue a página para tentar de novo.';
      status.classList.add('shown');
    }
    if (window.Cursos) window.Cursos.onCodeRun('js');
  }

  /* --- Java / Snake / Lição do Dia: saída pré-escrita (sem execução real) ---
     Decisão 3 (Diego, 20/12/2026): rótulo honesto "Ver saída demonstrativa"
     e NENHUM XP / contador de execução por revelar uma saída pré-escrita.
     Antes, runReveal chamava onCodeRun (+2 XP e codeRuns) — removido.
     Etapa 5: investigação de execução real de Java concluída sem viabilidade
     sem autorização (ver ETAPA-5-relatorio.md §2.4): Piston público virou
     whitelist (HTTP 401 sem chave desde 15/02/2026); CheerpJ 5 é o caminho
     real no navegador, mas é pesado e exige decisão do Diego. */
  function runReveal(btn, course) {
    const block = btn.closest('.codeblock');
    const out = block.nextElementSibling;
    if (!out) return;
    const showingExpected = out.classList.contains('shown') && !out.classList.contains('placeholder');
    if (showingExpected) {
      // esconde de novo: volta ao texto de aviso (Etapa 4)
      out.innerHTML = '<span class="lbl">SAÍDA</span><span class="out-placeholder">clique em “Ver saída demonstrativa” para ver a saída pré-escrita deste exemplo — não é execução real</span>';
      out.classList.add('placeholder');
      out.classList.remove('shown');
      return;
    }
    if (out.dataset.expected) {
      out.innerHTML = out.dataset.expected;
      out.classList.remove('placeholder');
    }
    out.classList.add('shown');
    if (window.Cursos) window.Cursos.toast('Saída pré-escrita — este curso não executa o código de verdade (só Python, HTML, CSS e JS executam). Nenhum XP foi concedido por esta visualização.');
  }

  const RUNNERS = {
    python: { run: runPython, copy: copyCode },
    html: { run: (b) => runHtmlPreview(b, 'html'), copy: copyCode },
    css: { run: (b) => runHtmlPreview(b, 'css'), copy: copyCode },
    js: { run: runJavascript, copy: copyCode },
    java: { run: (b) => runReveal(b, 'java'), copy: copyCode },
    snake: { run: (b) => runReveal(b, 'snake'), copy: copyCode },
    'licao-dia': { run: (b) => runReveal(b, 'licao-dia'), copy: copyCode },
  };

  /* Despachante global — os botões usam onclick="runCode(this)". Descobre o
     curso pelo contêiner [data-course] do botão (shell único, 1 app por vez). */
  function makeDispatcher() {
    if (typeof window === 'undefined') return;
    window.runCode = function (btn) {
      const host = btn && btn.closest ? btn.closest('[data-course]') : null;
      const key = (host && host.dataset.course) || window.__activeCourse;
      const r = key && RUNNERS[key];
      if (r && typeof r.run === 'function') return r.run(btn);
      console.error('Nenhum executor registrado para o curso:', key);
    };
    window.copyCode = function (btn) {
      const host = btn && btn.closest ? btn.closest('[data-course]') : null;
      const key = (host && host.dataset.course) || window.__activeCourse;
      const r = key && RUNNERS[key];
      if (r && typeof r.copy === 'function') return r.copy(btn);
      copyCode(btn);
    };
  }
  makeDispatcher();

  return { RUNNERS, placeholderOuts, restoreCode,
    friendlyPythonError, friendlyJsError, formatError, truncateOutput,
    escapeScriptClose, isPureCss, wrapCssDemo, MAX_OUT,
    splitJsMixed, buildJsFrame, looksLikeHtml, findScriptClose, cleanScriptAttrs };
});
