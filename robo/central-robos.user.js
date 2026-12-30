// ==UserScript==
// @name         Aduana · Central de Robôs (Sigraweb)
// @namespace    https://jefflino7.github.io/follow-up-aduana/
// @version      2.0.3
// @description  Junta os robôs da Aduana num botão só no Sigraweb. A tela abre limpa e só um robô aparece por vez, sempre no mesmo lugar.
// @match        https://app.sigraweb.com/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://jefflino7.github.io/follow-up-aduana/robo/central-robos.user.js
// @downloadURL  https://jefflino7.github.io/follow-up-aduana/robo/central-robos.user.js
// ==/UserScript==
/* Nomes internos: nunca comecar com "ad". Bloqueador de propaganda esconde (aconteceu na 2.0.0 com "ad-bt"). */
/* So organiza a tela: esconder um robo NAO para o robo. Nao le nem altera processo. */
(function () {
  'use strict';
  if (window.__aduanaDock) return; window.__aduanaDock = 2;

  var RX = /rob[oô]|radar|\bcct\b|follow-?up|⇄/i;
  // telas do proprio Sigraweb e janelas que nao sao painel de robo
  var IGN = '.modal,.modal-backdrop,#toast-container,.toast,.tooltip,.popover,.dropdown-menu,.ui-pnotify,.cg-busy,iframe,script,style,#central-robos,#aduana-dock,.caa,.caa-fundo,.caa-av,.caa-selo';
  var MIN = /^[—–\-−_×✕✖xX▁▾▴▢□+]$/;

  var css = document.createElement('style'); css.id = 'central-robos-css'; css.textContent =
    '#central-robos{position:fixed;left:52px;bottom:8px;z-index:2147483000;font:13px/1.35 "Segoe UI",system-ui,sans-serif;color:#13232b}' +
    '#central-robos .crb-barra{display:flex;gap:6px}' +
    '#central-robos .crb-bt{display:inline-flex;align-items:center;gap:8px;min-height:32px;background:#0E6F86;color:#fff;border:0;border-radius:6px;padding:5px 12px;cursor:pointer;font:600 13px "Segoe UI",system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.22)}' +
    '#central-robos .crb-bt:hover{background:#0a5a6d}#central-robos .crb-fe{background:#fff;color:#0a5a6d;border:1px solid #0E6F86}#central-robos .crb-fe:hover{background:#e8f3f5}' +
    '#central-robos button:focus-visible{outline:3px solid #f2b705;outline-offset:1px}' +
    '#central-robos .crb-tr{background:#fff;color:#0a5a6d;border-radius:4px;padding:1px 6px;font-size:12px}#central-robos .crb-er{background:#c6281c;color:#fff;border-radius:4px;padding:1px 6px;font-size:12px}' +
    '#central-robos .crb-lista{position:absolute;left:0;bottom:40px;width:340px;max-width:calc(100vw - 70px);max-height:calc(100vh - 70px);overflow:auto;background:#fff;border:1px solid #c9d3d8;border-radius:8px;box-shadow:0 10px 28px rgba(0,0,0,.22);padding:6px}' +
    '#central-robos .crb-it{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;text-align:left;background:#fff;border:0;border-radius:6px;padding:7px 10px;cursor:pointer;font:14px "Segoe UI",system-ui,sans-serif;color:#13232b}' +
    '#central-robos .crb-it:hover{background:#eef4f6}#central-robos .crb-it.on{background:#dceef2;font-weight:600}' +
    '#central-robos .crb-n{flex:1}#central-robos .crb-s{color:#4c5c64;font-size:13px;font-weight:400;white-space:nowrap}#central-robos .crb-s.e{color:#b3221a;font-weight:600}#central-robos .crb-s.t{color:#0a5a6d;font-weight:600}' +
    '#central-robos .crb-dup{margin:4px 4px 2px;padding:8px 10px;background:#fff5dc;border-radius:6px;color:#5c4300;font-size:13px}' +
    '.crb-p-off{display:none!important}' +
    // painel aberto: sempre no canto esquerdo, acima do botao (longe do Salvar e do Calcular seguro)
    '.crb-p-on{position:fixed!important;left:52px!important;bottom:48px!important;right:auto!important;top:auto!important;transform:none!important;margin:0!important;z-index:2147482000!important}' +
    '.crb-p-on.crb-p-alto{max-height:calc(100vh - 64px)!important;overflow:auto!important}' +
    // robos que usam a barra antiga: a barra some e o painel abre no mesmo lugar
    '.crb-ok body #aduana-dock{display:none!important}' +
    'body .aduana-painel{left:52px!important;bottom:48px!important;max-height:calc(100vh - 64px)!important;z-index:2147482000!important}' +
    // alertas do processo um pouco acima do botao Rascunho DUIMP
    'body .caa-selo{bottom:64px!important}';
  document.head.appendChild(css);

  var dock = document.createElement('div'); dock.id = 'central-robos'; document.body.appendChild(dock);
  var robos = [], sel = null, desde = 0, aberto = false, passe = false, ultimo = '', seq = 0;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function limpo(t) { return String(t || '').replace(/\s+/g, ' ').replace(/[⇄●•…]/g, '').replace(/^[^\wÀ-ú]+/, '').replace(/\s*[—–×]\s*$/, '').trim(); }
  function titulo(el) {
    var a = el.getAttribute('data-aduana-robo'); if (a) return a;
    var h = [].find.call(el.querySelectorAll('h1,h2,h3,h4,h5,strong,b,header,[class*=title],[class*=titulo]'), function (x) { var t = limpo(x.textContent); return t && t.length <= 60 && RX.test(t); });
    if (h) return limpo(h.textContent);
    // titulo escrito sem negrito nem h1-h5: pega o primeiro texto curto, fora de botao, que tenha nome de robo
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), x, t;
    while ((x = w.nextNode())) { t = limpo(x.nodeValue); if (t && t.length <= 60 && RX.test(t) && !x.parentElement.closest('button,a,label,pre,option,style,script')) return t; }
    var b = el.matches('button,a') ? el : el.querySelector('button,a,[role=button]');
    return limpo(b && b.textContent).replace(/\s+\d+$/, '').slice(0, 48) || 'Robô';
  }
  // texto do painel sem botoes, campos e historico
  function texto(el) {
    var c = el.cloneNode(true);
    [].forEach.call(c.querySelectorAll('pre,button,select,option,textarea,style,script'), function (x) { x.remove(); });
    return c.textContent.replace(/\s+/g, ' ');
  }
  function estado(el, chip) {
    var t = texto(el), bdg = chip && chip.querySelector('.bdg'), m = t.match(/erros?\s*:\s*(\d+)/i) || t.match(/(\d+)\s*erro(?:s|\(s\))?(?![a-z])/i);
    if (/trabalhando|rodando|executando|consultando…/i.test(t) || (bdg && bdg.textContent.trim() === '…')) return { c: 't', t: 'trabalhando' };
    if (m && +m[1] > 0) return { c: 'e', t: m[1] + (m[1] === '1' ? ' erro' : ' erros') };
    if (/sem conexão/i.test(t) || el.querySelector(':scope > button.err')) return { c: 'e', t: 'com erro' };
    m = t.match(/na fila\s*:?\s*(\d+)/i) || t.match(/(\d+)\s*na fila/i);
    if (m && +m[1] > 0) return { c: '', t: m[1] + ' na fila' };
    return null;
  }
  function visivel(c) { return c.offsetHeight > 60 && getComputedStyle(c).visibility !== 'hidden'; }
  function expandido(el) { return el.offsetHeight > 70 || [].some.call(el.children, visivel); }

  function procurar() {
    [].forEach.call(document.body.children, function (el) { try {
      if (el.matches(IGN) || robos.some(function (r) { return r.el === el; })) return;
      if (el.classList.contains('aduana-painel') || el.querySelector('.aduana-painel')) return;       // entra pela barra antiga
      if (getComputedStyle(el).position !== 'fixed' || !RX.test(el.textContent || '')) return;
      if (el.querySelector('nav,[ng-click],[ng-repeat]') || !el.matches('button,a') && !el.querySelector('button,a,[role=button]')) return;
      if (el.offsetWidth > innerWidth * 0.9 && el.offsetHeight > innerHeight * 0.9) return;
      robos.push({ id: 'r' + (++seq), el: el, nome: titulo(el) });
    } catch (e) { console.warn('[Central de Robôs]', e); } });
    [].forEach.call(document.querySelectorAll('#aduana-dock .aduana-chip'), function (ch) {
      if (robos.some(function (r) { return r.chip === ch; })) return;
      robos.push({ id: 'r' + (++seq), chip: ch, nome: limpo((ch.title || '').split('·')[0]) || limpo(ch.querySelector('.rot') && ch.querySelector('.rot').textContent) });
    });
    robos = robos.filter(function (r) { return document.body.contains(r.el || r.chip); });
    robos.sort(function (x, y) { return chave(x.nome).localeCompare(chave(y.nome)); });
    if (sel && !robos.some(function (r) { return r.id === sel; })) sel = null;
    robos.forEach(function (r) {
      if (!r.chip) return;
      var n = limpo(r.chip.querySelector('.rot') && r.chip.querySelector('.rot').textContent);
      r.nome = /^cct$/i.test(n) ? 'Consultar CCT' : n || r.nome;
      r.painel = document.querySelector('.aduana-painel.aberto') && r.chip.classList.contains('on') ? document.querySelector('.aduana-painel.aberto') : r.painel;
    });
  }
  // mesmo robo instalado duas vezes no Tampermonkey
  function chave(n) { return n.toLowerCase().replace(/^rob[oô]\s+/, '').replace(/[^a-z0-9à-ú]+/g, ' ').trim(); }
  function repetidos() {
    var v = {}, d = [];
    var nomes = robos.filter(function (r) { return r.el; }).map(function (r) { return r.nome; });
    [].forEach.call(document.querySelectorAll('.aduana-painel'), function (p) { nomes.push(titulo(p)); });
    nomes.forEach(function (n) { var k = chave(n); if (v[k] === 1) d.push(n); v[k] = (v[k] || 0) + 1; });
    return d;
  }

  function minimizador(el) { return [].find.call(el.querySelectorAll('span,button,a,i,div'), function (x) { return !x.children.length && MIN.test(x.textContent.trim()) && x.offsetHeight > 0; }); }
  function clicar(x) { passe = true; try { x.click(); } finally { passe = false; } }
  function abrir(r) {
    fecharTudo(); aberto = false; sel = r.id; desde = Date.now();
    if (r.chip) { if (!r.chip.classList.contains('on')) clicar(r.chip); }
    else {
      mostrar();
      if (!expandido(r.el)) { var b = minimizador(r.el) || (r.el.matches('button,a') ? r.el : r.el.querySelector('button,a,[role=button]')); if (b) clicar(b); }
    }
    aplicar();
  }
  function fecharTudo() {
    var c = document.querySelector('#aduana-dock .aduana-chip.on'); if (c) clicar(c);
    sel = null; mostrar();
  }
  function botaoVisivel() { var b = dock.querySelector('[data-crb="menu"]'); return !!b && b.offsetHeight > 0 && b.offsetWidth > 0 && getComputedStyle(b).visibility !== 'hidden'; }
  function mostrar() {
    var ok = botaoVisivel();                      // trava: sem o botao na tela, nenhum robo e escondido
    document.documentElement.classList.toggle('crb-ok', ok);
    robos.forEach(function (r) {
      if (!r.el) return;
      if (!ok) { r.el.classList.remove('crb-p-off', 'crb-p-on', 'crb-p-alto'); return; }
      var on = sel === r.id;
      if (r.el.classList.contains('crb-p-off') === on) r.el.classList.toggle('crb-p-off', !on);
      if (r.el.classList.contains('crb-p-on') !== on) r.el.classList.toggle('crb-p-on', on);
      r.el.classList.toggle('crb-p-alto', on && r.el.offsetHeight > 70);
    });
  }
  function aplicar() {
    procurar(); if (!ultimo) pintar();
    var a = robos.find(function (r) { return r.id === sel; });
    if (a && a.chip && !a.chip.classList.contains('on')) sel = null;            // fechou pelo proprio painel
    var lig = robos.find(function (r) { return r.chip && r.chip.classList.contains('on'); });
    if (lig && sel !== lig.id) sel = lig.id;
    mostrar();
    if (a && a.el && sel === a.id && Date.now() - desde > 1500 && !expandido(a.el)) { sel = null; mostrar(); }
    pintar();
  }
  function pintar() {
    var es = robos.map(function (r) { try { return estado(r.el || r.painel || document.createElement('i'), r.chip); } catch (e) { return null; } });
    var tr = es.filter(function (e) { return e && e.c === 't'; }).length, er = es.filter(function (e) { return e && e.c === 'e'; }).length;
    var a = robos.find(function (r) { return r.id === sel; }), h = '';
    {
      if (aberto) {
        h += '<div class="crb-lista" id="crb-lista">' + robos.map(function (r, i) {
          var e = es[i];
          return '<button type="button" class="crb-it' + (r.id === sel ? ' on' : '') + '" data-crb="' + r.id + '"><span class="crb-n">' + esc(r.nome) + '</span>' + (e ? '<span class="crb-s ' + e.c + '">' + esc(e.t) + '</span>' : '') + '</button>';
        }).join('');
        if (!robos.length) h += '<div class="crb-dup">Nenhum robô carregou nesta tela. Veja no Tampermonkey se eles estão ligados e recarregue a página.</div>';
        repetidos().forEach(function (n) { h += '<div class="crb-dup">' + esc(n) + ' está instalado duas vezes no Tampermonkey. Deixe só um ligado.</div>'; });
        h += '</div>';
      }
      h += '<div class="crb-barra"><button type="button" class="crb-bt" data-crb="menu" aria-expanded="' + aberto + '">🤖 Robôs (' + robos.length + ')' +
        (tr ? '<span class="crb-tr">' + tr + ' trabalhando</span>' : '') + (er ? '<span class="crb-er">' + er + ' com erro</span>' : '') + '</button>' +
        (a ? '<button type="button" class="crb-bt crb-fe" data-crb="fechar">Fechar ' + esc(a.nome) + '</button>' : '') + '</div>';
    }
    if (h === ultimo) return;
    var foco = document.activeElement && dock.contains(document.activeElement) && document.activeElement.getAttribute('data-crb');
    dock.innerHTML = h;
    ultimo = h;
    if (foco) { var f = dock.querySelector('[data-crb="' + foco + '"]') || dock.querySelector('[data-crb="menu"]'); if (f) f.focus(); }
  }

  dock.addEventListener('click', function (e) {
    var b = e.target.closest('[data-crb]'); if (!b) return;
    var q = b.getAttribute('data-crb');
    if (q === 'menu') { aberto = !aberto; if (aberto) fecharTudo(); aplicar(); return; }
    if (q === 'fechar') { fecharTudo(); aplicar(); return; }
    var r = robos.find(function (x) { return x.id === q; }); if (r) abrir(r);
  });
  document.addEventListener('click', function (e) {
    if (passe) return;
    if (aberto && !dock.contains(e.target)) { aberto = false; pintar(); }
    // o "—" do painel fecha de vez, em vez de deixar so a faixa do titulo na tela
    var a = robos.find(function (r) { return r.id === sel && r.el; });
    if (a && a.el.contains(e.target)) {
      if (!e.target.children.length && MIN.test(e.target.textContent.trim()) && !e.target.closest('input,select,textarea')) { e.stopPropagation(); e.preventDefault(); fecharTudo(); aplicar(); }
    }
    if (sel) setTimeout(aplicar, 60);
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && aberto) { aberto = false; pintar(); } });

  var t = 0; new MutationObserver(function () { clearTimeout(t); t = setTimeout(aplicar, 60); }).observe(document.body, { childList: true });
  setInterval(aplicar, 2000); aplicar();
})();
