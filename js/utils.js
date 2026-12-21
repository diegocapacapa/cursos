/* js/utils.js — Etapa 2: funções puras compartilhadas pelo motor.
   Sem acesso a DOM nem a localStorage: testáveis em Node (tests/test_etapa2.mjs).
   Exporta via module.exports em Node e via window.CursosUtils no navegador. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CursosUtils = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /** Data local padronizada: America/Sao_Paulo, formato YYYY-MM-DD.
      Corrige o bug da Etapa 1 §2.2 item 4 (streak usava UTC via toISOString):
      das 21h às 23h59 em SP o "dia" já tinha virado em UTC. Usa Intl com
      timeZone fixo, então vale mesmo que o dispositivo esteja noutro fuso. */
  function todayLocalKey(now) {
    const d = now || new Date();
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(d); // en-CA => YYYY-MM-DD
    } catch (e) {
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function keyFromDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dateFromKey(key) {
    const p = String(key).split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function addDays(key, n) {
    const d = dateFromKey(key);
    d.setDate(d.getDate() + n);
    return keyFromDate(d);
  }
  function formatKeyBR(key) {
    try {
      return dateFromKey(key).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return key; }
  }

  /** Roteamento por hash — corrige o bug da Etapa 1 §2.2 item 1.
      Formato novo: #/curso/capitulo  (ex.: #/js/variaveis, #/snake/snake-licao-1)
      Formatos antigos aceitos (compatibilidade): #capitulo e #/curso.
      Retorna { course, chapter } com chapter no id prefixado quando conhecido. */
  function parseHash(hash, knownChapters) {
    // knownChapters: mapa legacyId -> {course, id} e mapa id prefixado -> {course, id}
    const raw = String(hash || '').replace(/^#/, '');
    if (!raw) return { course: null, chapter: null };
    const parts = raw.split('/').filter(Boolean);
    if (parts.length >= 2) {
      return { course: parts[0], chapter: parts.slice(1).join('/') };
    }
    if (parts.length === 1) {
      const only = parts[0];
      if (knownChapters && knownChapters[only]) {
        const hit = knownChapters[only];
        return { course: hit.course, chapter: hit.id };
      }
      // pode ser só o curso (#/python) ou só o capítulo legado (#variaveis)
      return { course: only, chapter: null };
    }
    return { course: null, chapter: null };
  }
  function buildHash(course, chapterId) {
    return chapterId ? '#/' + course + '/' + chapterId : '#/' + course;
  }

  /** Sorteio determinístico da Lição do Dia (mesmo algoritmo do v52:
      FNV-1a + mulberry32 — a mesma data sorteia a mesma lição). */
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function levelFor(xp, perLevel) { return Math.floor((xp || 0) / (perLevel || 100)) + 1; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  return {
    todayLocalKey, pad, keyFromDate, dateFromKey, addDays, formatKeyBR,
    parseHash, buildHash, hashStr, mulberry32, levelFor, esc,
  };
});
