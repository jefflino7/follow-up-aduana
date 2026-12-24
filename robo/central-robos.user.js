// ==UserScript==
// @name         Aduana · Central de Robôs (Sigraweb)
// @namespace    https://jefflino7.github.io/follow-up-aduana/
// @version      1.0.0
// @description  Junta os robôs da Aduana numa barra só no Sigraweb: um botão "Robôs", um painel aberto por vez, sempre no mesmo lugar.
// @match        https://app.sigraweb.com/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://jefflino7.github.io/follow-up-aduana/robo/central-robos.user.js
// @downloadURL  https://jefflino7.github.io/follow-up-aduana/robo/central-robos.user.js
// ==/UserScript==
(function(){'use strict';
if(window.__aduanaDock)return;window.__aduanaDock=1;
const LS='aduana-dock',cfg=(()=>{try{return JSON.parse(localStorage.getItem(LS)||'{}')}catch(e){return{}}})();
const salvar=()=>{try{localStorage.setItem(LS,JSON.stringify(cfg))}catch(e){}};
if(cfg.on===undefined)cfg.on=true;
const RX=/rob[oô]|radar|cct|follow-?up|⇄/i;
const IGN='.modal,.modal-backdrop,#toast-container,.toast,.tooltip,.popover,.dropdown-menu,.ui-pnotify,.cg-busy,iframe,#adock,#adock-css';
const css=document.createElement('style');css.id='adock-css';css.textContent=`
#adock{position:fixed;left:52px;bottom:8px;z-index:2147483000;font:13px/1.35 system-ui,Segoe UI,sans-serif;color:#13232b}
#adock .ad-pill{display:inline-flex;align-items:center;gap:8px;background:#0E6F86;color:#fff;border:0;border-radius:999px;padding:6px 14px;cursor:pointer;font:600 13px system-ui,Segoe UI,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.22)}
#adock .ad-pill b{background:#fff;color:#0E6F86;border-radius:999px;padding:0 7px;font-size:11px}
#adock .ad-pill .ad-al{background:#d92d20;color:#fff}
#adock .ad-list{position:absolute;left:0;bottom:40px;width:290px;background:#fff;border:1px solid #d5dde1;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.22);padding:8px;display:grid;gap:4px}
#adock .ad-list h4{margin:2px 6px 6px;font:700 11px system-ui;letter-spacing:.8px;text-transform:uppercase;color:#5b6b73}
#adock .ad-it{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:#f4f7f8;border:1px solid transparent;border-radius:8px;padding:8px 10px;cursor:pointer;font:13px system-ui,Segoe UI,sans-serif;color:#13232b}
#adock .ad-it:hover{border-color:#0E6F86}
#adock .ad-it.on{background:#e2f1f4;border-color:#0E6F86;font-weight:600}
#adock .ad-it .ad-n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#adock .ad-it small{color:#5b6b73;font-weight:400;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#adock .ad-pe{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px;padding:6px 6px 0;border-top:1px solid #e6ecef;color:#5b6b73;font-size:12px}
#adock .ad-pe button{background:none;border:0;color:#0E6F86;cursor:pointer;font:600 12px system-ui;padding:2px}
.adock-off{display:none!important}
.adock-on{position:fixed!important;left:auto!important;top:auto!important;right:16px!important;bottom:16px!important;max-height:78vh!important;overflow:auto!important;z-index:2147482000!important;transform:none!important}
`;document.head.appendChild(css);
const dock=document.createElement('div');dock.id='adock';document.body.appendChild(dock);
let robos=[],aberto=false;
function nomeDe(el){const a=el.getAttribute('data-aduana-robo');if(a)return a;
  const h=el.querySelector('h1,h2,h3,h4,h5,strong,b,header,[class*=title],[class*=titulo],[class*=head]');let t=(h&&h.textContent||'').trim();
  if(!t||t.length>60||!RX.test(t)){const b=el.querySelector('button');t=(b&&b.textContent||el.textContent||'').trim()}
  t=t.replace(/\s+/g,' ').replace(/[⇄●•]/g,'').replace(/^[^\wÀ-ú]+/,'').trim();const bad=t.match(/^(.*?)\s+(\d+)$/);if(bad)t=bad[1];if(/^cct$/i.test(t))t='Consultar CCT';return t.slice(0,48)||'Robô'}
function resumo(el){const t=(el.textContent||'').replace(/\s+/g,' ').trim();if(t.length<=24){const n=t.match(/(\d+)\s*$/);return n?n[1]+' pendentes':''}const m=t.match(/(Erros?:?\s*\d+|Na fila:?\s*\d+|\b\d+\s*(?:processos|pendentes)\b)/i);return m?m[0]:''}
function candidatos(){const out=[];[...document.body.children].forEach(el=>{if(el.id==='adock'||el.matches(IGN))return;const cs=getComputedStyle(el);if(cs.position!=='fixed')return;if(!RX.test(el.textContent||''))return;if(el.offsetWidth>window.innerWidth*0.9&&el.offsetHeight>window.innerHeight*0.9)return;out.push(el)});return out}
function aplicar(){const cs=candidatos();
  cs.forEach(el=>{if(!robos.some(r=>r.el===el)){const nome=nomeDe(el);robos.push({el,nome,id:nome.toLowerCase().replace(/[^a-z0-9]+/g,'-')})}});
  robos=robos.filter(r=>document.body.contains(r.el));
  robos.forEach(r=>{r.nome=nomeDe(r.el)||r.nome;r.el.classList.toggle('adock-off',cfg.on&&cfg.sel!==r.id);r.el.classList.toggle('adock-on',cfg.on&&cfg.sel===r.id)});
  pintar()}
function alertaDe(r){const t=r.el.textContent||'';const m=t.match(/Erros?:?\s*(\d+)/i);if(m&&+m[1]>0)return true;return /\b(sem conexão|erro)\b/i.test(t)&&!/Erros?:?\s*0/i.test(t)}
function pintar(){const n=robos.length;if(!n){dock.innerHTML='';return}
  const al=robos.filter(alertaDe).length;
  dock.innerHTML=`${aberto?`<div class="ad-list" role="menu"><h4>Robôs da Aduana</h4>${robos.map(r=>`<button class="ad-it${cfg.on&&cfg.sel===r.id?' on':''}" data-ad="${r.id}" role="menuitem"><span class="ad-n" title="${esc(r.nome)}">${esc(r.nome)}</span>${resumo(r.el)?`<small>${esc(resumo(r.el))}</small>`:''}${alertaDe(r)?'<span title="Tem erro" style="color:#d92d20">●</span>':''}</button>`).join('')}
    <div class="ad-pe"><span>${cfg.on?'Um robô aberto por vez':'Todos os robôs na tela'}</span><button data-ad="__modo">${cfg.on?'Mostrar todos':'Organizar'}</button></div></div>`:''}
    <button class="ad-pill" data-ad="__tg" aria-expanded="${aberto}">🤖 Robôs <b class="${al?'ad-al':''}">${n}</b>${cfg.on&&cfg.sel?' · '+esc((robos.find(r=>r.id===cfg.sel)||{nome:''}).nome.slice(0,22)):''} ${aberto?'▾':'▴'}</button>`}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
dock.addEventListener('click',e=>{const b=e.target.closest('[data-ad]');if(!b)return;const a=b.dataset.ad;
  if(a==='__tg'){aberto=!aberto;pintar();return}
  if(a==='__modo'){cfg.on=!cfg.on;salvar();aplicar();return}
  cfg.on=true;if(cfg.sel===a){cfg.sel=null}else{cfg.sel=a;const r=robos.find(x=>x.id===a);
    if(r&&r.el.offsetHeight<60){setTimeout(()=>{const bt=r.el.querySelector('button,a,[role=button]');if(bt&&r.el.offsetHeight<60)bt.click()},50)}}
  salvar();aberto=false;aplicar()});
document.addEventListener('click',e=>{if(aberto&&!dock.contains(e.target)){aberto=false;pintar()}},true);
let t=0;new MutationObserver(()=>{clearTimeout(t);t=setTimeout(aplicar,250)}).observe(document.body,{childList:true});
setInterval(aplicar,2000);setTimeout(aplicar,800);
})();
