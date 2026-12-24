// ==UserScript==
// @name         Follow-Up Aduana ⇄ Sigraweb
// @namespace    jefflino7.follow-up
// @version      1.0.3
// @description  Lê os processos de importação do Sigraweb e mantém o Follow-Up Operacional atualizado em tempo real.
// @match        https://app.sigraweb.com/*
// @require      https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js
// @require      https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js
// @require      https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js
// @grant        none
// @run-at       document-idle
// @updateURL    https://jefflino7.github.io/follow-up-aduana/robo/follow-up-sigraweb.user.js
// @downloadURL  https://jefflino7.github.io/follow-up-aduana/robo/follow-up-sigraweb.user.js
// ==/UserScript==
(function(){'use strict';
/* Preencha com o mesmo bloco de configuração do site (firebase-config.js). */
const CFG=window.FU_FIREBASE_ROBO||/*CONFIG*/{
  apiKey: "AIzaSyA91p_NkAkuXPhKL1uwHGLXR7x2sEW2BkA",
  authDomain: "aduana-follow-up.firebaseapp.com",
  projectId: "aduana-follow-up",
  storageBucket: "aduana-follow-up.firebasestorage.app",
  messagingSenderId: "190832528163",
  appId: "1:190832528163:web:38372dcdbcf580775e1a96"
}/*FIM*/;
const EMP='106827',API='https://api.sigraweb.com',CICLO=10*60e3,LEASE=4*60e3,NL=16,ESPERA=350;
const chave=c=>String(c).replace(/[^A-Za-z0-9-]/g,'_'),lote=k=>{let h=0;for(const ch of k)h=(h*31+ch.charCodeAt(0))>>>0;return String(h%NL)};
const pad=n=>String(n).padStart(2,'0'),dia=s=>{if(!s)return'';const t=new Date(s);return isNaN(t)?'':t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),ABA=Math.random().toString(36).slice(2,10),tms=v=>v&&v.toMillis?v.toMillis():typeof v==='number'?v:0;
const LS=k=>{try{return localStorage.getItem('fu-robo-'+k)}catch(e){return null}},LSs=(k,v)=>{try{localStorage.setItem('fu-robo-'+k,v)}catch(e){}};
if(!CFG.apiKey){console.warn('[Follow-Up] Robô sem configuração do Firebase.');return}
const app=firebase.apps.find(a=>a.name==='fu-robo')||firebase.initializeApp(CFG,'fu-robo'),auth=app.auth(),db=app.firestore(),FV=firebase.firestore.FieldValue,FP=firebase.firestore.FieldPath;
const R={user:null,perfil:'',lider:false,rodando:false,st:'Iniciando…',ult:null,erro:'',lidos:0,alt:0,fila:new Set(),aberto:false,teste:null,ligado:LS('ligado')!=='0'};

/* ---------- acesso ao Sigraweb pela sessão do próprio usuário ---------- */
function inj(){try{const i=window.angular&&angular.element(document.body).injector();return i||null}catch(e){return null}}
function svc(n){const i=inj();try{return i&&i.get(n)}catch(e){return null}}
const BASE=()=>{try{return (window.options&&options.api&&options.api.base_url)||API}catch(e){return API}};
const PAG={tam:0,ultimo:false,amostra:null};
async function lista(filtros,pagina){const H=svc('$http');if(!H)throw new Error('Sigraweb ainda carregando');let r;try{r=(await H.post(BASE()+'/empresa/'+EMP+'/importacao/relatorios/preview?pagina='+pagina,filtros)).data;if(window.JSOG)r=JSOG.parse(JSON.stringify(r))}catch(e){const m=e&&e.data&&(e.data.message||e.data.erro||e.data)||e&&e.statusText||e;throw new Error('Lista do Sigraweb recusou o filtro ('+(filtros.map(x=>x.campo+' '+x.operacao).join(', '))+'): '+String(typeof m==='object'?JSON.stringify(m):m).slice(0,160))}
  let it=Array.isArray(r)?r:(r&&(r.content||r.lista||r.dados||r.itens||r.processos))||[];PAG.ultimo=!!(r&&!Array.isArray(r)&&(r.last===true||(r.totalPages!=null&&pagina>=r.totalPages-1)));
  if(pagina===0&&it.length>PAG.tam)PAG.tam=it.length;if(!PAG.amostra&&it[0])PAG.amostra=Object.keys(it[0]).slice(0,30).join(', ');
  return it.map(x=>x&&typeof x==='object'?Object.assign({},x,{id:x.id||x.idProcesso||x.processoId||(x.processo&&x.processo.id)}):x)}
async function detalhe(id){const H=svc('$http');if(!H)throw new Error('Sigraweb ainda carregando');const r=await H.get(BASE()+'/empresa/'+EMP+'/importacao/'+id);return r.data}

/* ---------- de processo do Sigraweb para linha do Follow-Up ---------- */
const nome=o=>o&&typeof o==='object'?(o.nome||o.razaoSocial||''):(o||'');
function modal(p){const n=String(nome(p.modal)).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();return n.startsWith('MAR')?'Marítimo':n.startsWith('AER')?'Aéreo':n.startsWith('ROD')?'Rodoviário':/^MI/.test(p.codigo)?'Marítimo':/^AI/.test(p.codigo)?'Aéreo':/^MR|^RI/.test(p.codigo)?'Rodoviário':''}
function mapear(p){const c=p.cctMaritimo||p.cct||{},fat=(p.faturas||[])[0],conts=(p.containers||[]).filter(Boolean),nums=(p.numerarios||[]).filter(n=>n&&n.valorBrl!=null);
  const tam=[...new Set(conts.map(x=>String(nome(x.tamanho)||x.tamanho||x.tipoTamanho||'').replace(/\D+$/,'')).filter(Boolean))];
  const fatDocs=(p.documentosInstrucao||[]).filter(d=>/FATURA/i.test(nome(d.tipoDocumentoInstrucao)||String(d.tipoDocumentoInstrucao||''))).map(d=>d.numero).filter(Boolean);
  const r={codigo:p.codigo,idsigra:String(p.id),importador:nome(p.parceiro),ref:p.codigoCliente,exportador:fat?nome(fat.fornecedor)||fat.exportadorOperacional:c.embarcadorEstrangeiro,pais:nome(p.paisProcedencia),
    bl:p.docCarga,ce:p.ceMercante&&p.ceMercante!=='0'?p.ceMercante:'',bldata:dia(c.dtEmissao||p.dtEmbarque),navio:p.nomeVeiculo,porto:p.localEmbarque,etd:dia(p.dtEmbarque||p.dtPrevisaoEmbarque),eta:dia(p.dtPrevisaoChegada),
    chegada:dia(p.dtChegadaBrasil),presenca:dia(p.dtPresencaCarga),armazem:nome(p.recinto),entrada:dia(p.dtEntradaRecinto),registro:dia(p.dtRegistro),duimp:p.cdDi,canal:p.canalRfb,desemb:dia(p.dtLiberacao),
    icms:dia(p.dtExoneracaoIcms||p.dtExoneracao),transp:nome(p.transportadorLocal)||nome(p.transportador),agend:dia(p.dtLiberacaoCarregamento),entrega:dia(p.dtEntregaTransportador||p.dtChegadaCliente),
    fatura:dia(p.dtEmissaoFaturamento),encerr:dia(p.dtEncerramento||p.dtFechamento),pend:p.ultimaPendencia,descricao:p.observacao,status:p.status,stduimp:p.impStatusDuimp,modal:modal(p),
    analista:nome(p.analistaDespachante),criacao:dia(p.dtCriacao),lcl:p.tipoCarga,cont:conts.map(x=>x.numero||x.nrContainer||x.codigo).filter(Boolean).join(' / '),tamcont:tam.map(t=>t+"'").join(' / '),
    numdata:nums.length?dia(nums[0].dtCriacao):'',numval:nums.length?'R$ '+nums.reduce((a,n)=>a+Number(n.valorBrl||0),0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'',
    fatcom:fatDocs.join(', ')};
  Object.keys(r).forEach(k=>{if(r[k]==null||r[k]==='')delete r[k];else if(typeof r[k]!=='string')r[k]=String(r[k])});
  const x={};Object.keys(p).forEach(k=>{if(/^dt[A-Z]/.test(k)&&p[k])x[k]=String(p[k]).slice(0,19)});r.__x=x;r.__mod=String(p.dtModificacao||'');r.__sinc=Date.now();return r}

/* ---------- gravação no Follow-Up ---------- */
async function gravar(linhas){const por={};linhas.forEach(r=>{const k=chave(r.codigo),l=lote(k);(por[l]=por[l]||[]).push(new FP('p',k),r)});
  const ls=Object.keys(por);for(let i=0;i<ls.length;i+=8){const b=db.batch();ls.slice(i,i+8).forEach(l=>{const ref=db.collection('fu_lotes').doc(l);b.set(ref,{t:FV.serverTimestamp()},{merge:true});b.update(ref,...por[l])});await b.commit()}}
async function remover(chaves){const por={};chaves.forEach(k=>{const l=lote(k);(por[l]=por[l]||[]).push(new FP('p',k),FV.delete())});const b=db.batch();Object.keys(por).forEach(l=>b.update(db.collection('fu_lotes').doc(l),...por[l]));if(Object.keys(por).length)await b.commit()}

/* ---------- leitura do Sigraweb ---------- */
const ORD={campo:'dtCriacao',operacao:'ordem',valores:['decrescente']};
const F_ABERTOS=[[{campo:'dtCriacao',operacao:'Ultimos 6 meses',valores:[]},ORD],
  [{campo:'dtCriacao',operacao:'ano passado',valores:[]},{campo:'dtFechamento',operacao:'pendente',valores:null},ORD]];
async function ciclo(completo,limite){if(R.rodando)return;R.rodando=true;R.erro='';const t0=Date.now();let lidos=0,alt=0;const est=(await db.collection('fu_robo').doc('estado').get()).data()||{},marca=completo?'':String(est.marca||''),novaMarca=[marca];
  const vistos=new Map(),diag=[];let guardados=null;
  if(!completo&&!limite){guardados=new Map();const sn=await db.collection('fu_lotes').get();sn.forEach(d=>{const pp=(d.data()||{}).p||{};Object.keys(pp).forEach(k=>{const r=pp[k]||{};if(r.idsigra)guardados.set(String(r.idsigra),String(r.__mod||''))})})}
  try{for(const f of F_ABERTOS){let paginas=0;try{for(let pg=0;pg<80;pg++){status((completo?'Leitura completa':'Buscando mudanças')+' · página '+(pg+1)+' · '+vistos.size+' processos');const it=await lista(f,pg);paginas++;if(!it.length)break;
        let novos=0;for(const x of it){if(!x||!x.id)continue;if(!vistos.has(x.id)){novos++;vistos.set(x.id,x)}const mod=String(x.dtModificacao||'');if(mod>novaMarca[0])novaMarca[0]=mod}
        if(!novos||PAG.ultimo||it.length<50||(limite&&vistos.size>=limite))break;await sleep(ESPERA)}}catch(er){if(f===F_ABERTOS[0])throw er;console.warn('[Follow-Up] filtro extra falhou',er);diag.push('filtro do ano passado falhou')}
      diag.push(paginas+' pág.');if(limite&&vistos.size>=limite)break}
    if(guardados){for(const [id,x] of [...vistos]){const g=guardados.get(String(id)),mod=String(x.dtModificacao||'');if(g!==undefined&&mod&&g===mod)vistos.delete(id)}}
    R.diag=diag.join(' + ')+' na lista';
    const ids=[...vistos.keys()].slice(0,limite||1e9),linhas=[];
    for(let i=0;i<ids.length;i++){status('Lendo processo '+(i+1)+' de '+ids.length);let p;try{p=await detalhe(ids[i])}catch(e){p=vistos.get(ids[i])}if(p&&p.codigo&&!p.cancelado){linhas.push(mapear(p));lidos++}
      if(!limite&&linhas.length>=40){await gravar(linhas.splice(0));}await sleep(ESPERA)}
    if(limite){R.teste=linhas;status(linhas.length?'Teste pronto: '+linhas.length+' processos lidos, nada gravado.':'Teste: nenhum processo lido. Campos da lista: '+(PAG.amostra||'lista vazia'));return}
    if(linhas.length)await gravar(linhas);alt=lidos;
    if(completo){status('Limpando encerrados antigos…');const corte=new Date(Date.now()-120*864e5).toISOString().slice(0,10),velhos=[];const s=await db.collection('fu_lotes').get();s.forEach(d=>{const p=(d.data()||{}).p||{};Object.keys(p).forEach(k=>{const r=p[k]||{},fim=r.encerr||r.entrega||'';if(fim&&fim<corte)velhos.push(k)})});if(velhos.length)await remover(velhos)}
    const up={marca:novaMarca[0]||marca,ultima:{em:FV.serverTimestamp(),por:R.user.uid,ini:R.ini||'',lidos,alterados:alt,seg:Math.round((Date.now()-t0)/1000),erro:''}};if(completo)up.completa={em:FV.serverTimestamp(),dia:new Date().toISOString().slice(0,10)};
    await db.collection('fu_robo').doc('estado').set(up,{merge:true});R.ult=Date.now();R.lidos=lidos;R.alt=alt;status((completo?'Leitura completa':'Atualizado')+': '+alt+' processos às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' ('+(R.diag||'')+')')}
  catch(e){R.erro=String(e&&e.message||e);status('Erro: '+R.erro);try{await db.collection('fu_robo').doc('estado').set({ultima:{em:FV.serverTimestamp(),por:R.user.uid,ini:R.ini||'',erro:R.erro}},{merge:true})}catch(_){}}
  finally{R.rodando=false;pintar()}}

/* ---------- só uma aba da equipe lê o Sigraweb por vez ---------- */
async function disputar(){if(!R.user||!R.ligado||!['admin','equipe'].includes(R.perfil))return;const ref=db.collection('fu_robo').doc('estado');
  try{R.lider=await db.runTransaction(async tx=>{const d=await tx.get(ref),x=d.exists?d.data():{},l=x.lider||{},agora=Date.now();if(!l.ate||tms(l.ate)<agora||l.aba===ABA){tx.set(ref,{lider:{uid:R.user.uid,ini:R.ini||'',nome:R.nome||'',aba:ABA,ate:agora+LEASE}},{merge:true});return true}return false});
    if(R.lider){const x=(await ref.get()).data()||{},ult=tms(x.ultima&&x.ultima.em),hojeS=new Date().toISOString().slice(0,10),h=new Date().getHours();
      if(!(x.completa&&x.completa.dia===hojeS)&&h>=6)await ciclo(true);else if(!ult||Date.now()-ult>=CICLO)await ciclo(false)}
    else status('Outra aba da equipe está lendo o Sigraweb. Esta fica de reserva.')}catch(e){status('Sem conexão com o Follow-Up: '+(e.message||e))}pintar()}
setInterval(disputar,60e3);

/* ---------- envio imediato quando alguém salva um processo ---------- */
const xo=XMLHttpRequest.prototype.open,xs=XMLHttpRequest.prototype.send;
XMLHttpRequest.prototype.open=function(m,u){this.__fu=[String(m).toUpperCase(),String(u)];return xo.apply(this,arguments)};
XMLHttpRequest.prototype.send=function(){const i=this.__fu;if(i&&(i[0]==='PUT'||i[0]==='POST')){const m=i[1].match(/\/empresa\/\d+\/importacao\/(\d+)(?:[/?]|$)/);if(m)this.addEventListener('load',()=>{if(this.status>=200&&this.status<300)agendar(m[1])})}return xs.apply(this,arguments)};
let filaT=null;function agendar(id){R.fila.add(id);clearTimeout(filaT);filaT=setTimeout(async()=>{if(!R.user||!['admin','equipe'].includes(R.perfil))return;const ids=[...R.fila];R.fila.clear();const ls=[];for(const id of ids){try{const p=await detalhe(id);if(p&&p.codigo)ls.push(mapear(p))}catch(e){}}if(ls.length){try{await gravar(ls);status('Enviado agora: '+ls.map(l=>l.codigo).join(', '))}catch(e){status('Não consegui enviar: '+e.message)}}pintar()},2500)}

/* ---------- painel ---------- */
const css=`#fu-robo{position:fixed;left:250px;bottom:6px;z-index:99999;font:13px/1.4 system-ui,Segoe UI,sans-serif}#fu-robo>button{background:#0E6F86;color:#fff;border:0;border-radius:6px;padding:4px 10px;cursor:pointer;font:600 12px system-ui}#fu-robo>button.off{background:#8a979d}#fu-robo>button.err{background:#B3321E}
#fu-pn{position:absolute;bottom:32px;left:0;width:330px;background:#fff;color:#132A35;border:1px solid #D5DFE3;border-radius:10px;box-shadow:0 10px 30px rgba(8,20,26,.25);padding:14px;display:grid;gap:9px}#fu-pn h3{margin:0;font:600 15px system-ui}#fu-pn p{margin:0;color:#566B76;font-size:12.5px}#fu-pn input{width:100%;box-sizing:border-box;padding:7px;border:1px solid #D5DFE3;border-radius:6px;font:13px system-ui}#fu-pn .b{display:flex;gap:6px;flex-wrap:wrap}#fu-pn .b button{border:1px solid #D5DFE3;background:#fff;border-radius:6px;padding:6px 10px;cursor:pointer;font:500 12.5px system-ui}#fu-pn .b button.p{background:#0E6F86;color:#fff;border-color:#0E6F86}#fu-pn .e{color:#B3321E}#fu-pn pre{max-height:180px;overflow:auto;background:#F2F5F6;padding:6px;border-radius:6px;font:11px ui-monospace,monospace;margin:0;white-space:pre-wrap}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);const box=document.createElement('div');box.id='fu-robo';document.body.appendChild(box);
function status(t){R.st=t;pintar()}
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function pintar(){const cls=!R.user?'off':R.erro?'err':R.ligado?'':'off',rot='⇄ Follow-Up'+(R.rodando?' …':R.lider?' ●':'');
  let pn='';if(R.aberto){if(!R.user)pn=`<h3>Robô Follow-Up</h3><p>Entre com o mesmo e-mail e senha do Follow-Up.</p><input id="fu-em" type="email" placeholder="E-mail" autocomplete="username"><input id="fu-se" type="password" placeholder="Senha" autocomplete="current-password"><div class="b"><button class="p" data-fu="in">Entrar</button><button data-fu="x">Fechar</button></div>${R.erro?`<p class="e">${e(R.erro)}</p>`:''}`;
    else pn=`<h3>Robô Follow-Up</h3><p>${e(R.nome||'')} · ${e(R.perfil)}</p><p><b>${e(R.st)}</b></p><p>${R.lider?'Esta aba está lendo o Sigraweb para a equipe.':'Esta aba está de reserva.'} Processos salvos aqui são enviados na hora.</p>${!['admin','equipe'].includes(R.perfil)?'<p class="e">Seu perfil no Follow-Up não permite gravar. Peça ao administrador.</p>':''}
      <label style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="checkbox" data-fu="lig" style="width:auto"${R.ligado?' checked':''}> Ler o Sigraweb a cada 10 minutos</label>
      <div class="b"><button class="p" data-fu="ag">Atualizar agora</button><button data-fu="te">Teste com 5 processos</button><button data-fu="out">Sair</button><button data-fu="x">Fechar</button></div>${R.teste?`<pre>${e(R.teste.map(r=>r.codigo+' · '+(r.importador||'')+' · ETA '+(r.eta||'-')+' · cheg '+(r.chegada||'-')+' · reg '+(r.registro||'-')+' · desemb '+(r.desemb||'-')+(r.cont?' · '+r.cont:'')).join('\n'))}</pre>`:''}`}
  box.innerHTML=`${pn?`<div id="fu-pn">${pn}</div>`:''}<button class="${cls}" data-fu="tg" title="${e(R.st)}">${rot}</button>`}
box.addEventListener('click',async ev=>{const b=ev.target.closest('[data-fu]');if(!b)return;const a=b.dataset.fu;
  if(a==='tg'){R.aberto=!R.aberto;pintar();return}if(a==='x'){R.aberto=false;pintar();return}
  if(a==='in'){R.erro='';try{await auth.signInWithEmailAndPassword(document.getElementById('fu-em').value.trim(),document.getElementById('fu-se').value)}catch(er){R.erro='E-mail ou senha incorretos.';pintar()}return}
  if(a==='out'){auth.signOut();return}if(a==='ag'){ciclo(false);return}if(a==='te'){R.teste=null;ciclo(true,5);return}});
box.addEventListener('change',ev=>{if(ev.target.dataset.fu==='lig'){R.ligado=ev.target.checked;LSs('ligado',R.ligado?'1':'0');if(R.ligado)disputar();pintar()}});
auth.onAuthStateChanged(async u=>{R.user=u;R.lider=false;if(u){try{const d=await db.collection('fu_usuarios').doc(u.uid).get(),x=d.data()||{};R.perfil=x.perfil||'pendente';R.ini=x.ini;R.nome=(x.nome||'')+' '+(x.sobrenome||'');status('Conectado.');setTimeout(disputar,4000)}catch(er){R.perfil='';status('Sem acesso ao Follow-Up.')}}else status('Entre para ativar.');pintar()});
pintar();
})();
