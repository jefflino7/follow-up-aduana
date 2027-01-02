/* Follow-Up Operacional: camada de nuvem (Firebase).
   Dados do Sigraweb chegam pelo robô (fu_lotes); o que a equipe preenche fica em fu_equipe.
   Tudo em tempo real para quem estiver com o sistema aberto. */
(function(){
const CFG=window.FU_FIREBASE;
if(!CFG||!CFG.apiKey||!window.firebase)return;
const fbApp=firebase.initializeApp(CFG,'fu'),auth=fbApp.auth(),db=fbApp.firestore(),FV=firebase.firestore.FieldValue,FP=firebase.firestore.FieldPath;
const NL=16,chave=c=>String(c).replace(/[^A-Za-z0-9-]/g,'_'),lote=k=>{let h=0;for(const ch of k)h=(h*31+ch.charCodeAt(0))>>>0;return String(h%NL)};
const tms=v=>v&&typeof v.toMillis==='function'?v.toMillis():typeof v==='number'?v:0;
const diaDe=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const N=window.NUVEM={on:true,user:null,perfil:'',nomeOk:false,lotes:{},equipe:{},mc:{},cfgJ:'',sent:new WeakSet(),online:[],robo:null,carregou:0,unsub:[],logDias:{},navRobo:new Set()};
N.podeEditar=()=>!!N.user&&(N.perfil==='admin'||N.perfil==='equipe');
N.admin=()=>!!N.user&&N.perfil==='admin';

/* ---------- estado inicial: nada de exemplo nem dados locais ---------- */
S.rows=[];S.manual={};S.log=[];S.users=[];S.me='';S.ok='';S.src=null;S.pop=false;S.login={modo:'entrar'};S.v=S.v==='imp'||S.v==='comp'?'geral':S.v;

/* ---------- conversão equipe (nuvem) <-> S.manual ---------- */
function paraNuvem(m){const o={f:{},ct:{}},w=m.__who||{},t=m.__t||{};
  Object.keys(m).forEach(k=>{if(k.startsWith('__'))return;const v=m[k];if(v===''||v==null)return;o.f[k]={v,u:(w[k]&&w[k].u)||'',t:t[k]||0}});
  Object.keys(m.__ct||{}).forEach(n=>{const c=m.__ct[n]||{};Object.keys(c).forEach(k=>{const v=c[k];if(v===''||v==null)return;const kk='ct:'+n+':'+k;(o.ct[n]=o.ct[n]||{})[k]={v,u:(w[kk]&&w[kk].u)||'',t:t[kk]||0}})});
  if(Array.isArray(m.__obs)&&m.__obs.length)o.obs=m.__obs;if(m.__dig)o.dig=m.__dig;return o}
function deNuvem(e){const m={__who:{},__t:{}};
  Object.keys(e.f||{}).forEach(k=>{const x=e.f[k];if(!x)return;m[k]=x.v;if(x.u)m.__who[k]={u:x.u,q:x.t?diaDe(x.t):hoje()};if(x.t)m.__t[k]=x.t});
  Object.keys(e.ct||{}).forEach(n=>{const c=e.ct[n]||{};Object.keys(c).forEach(k=>{const x=c[k];if(!x)return;((m.__ct=m.__ct||{})[n]=m.__ct[n]||{})[k]=x.v;const kk='ct:'+n+':'+k;if(x.u)m.__who[kk]={u:x.u,q:x.t?diaDe(x.t):hoje()};if(x.t)m.__t[kk]=x.t})});
  if(Array.isArray(e.obs))m.__obs=e.obs.map(o=>({...o}));if(e.dig)m.__dig={...e.dig};return m}
function achatar(o){const r={};Object.keys(o.f).forEach(k=>r['f\u0001'+k]=JSON.stringify(o.f[k]));Object.keys(o.ct).forEach(n=>Object.keys(o.ct[n]).forEach(k=>r['ct\u0001'+n+'\u0001'+k]=JSON.stringify(o.ct[n][k])));if(o.obs)r.obs=JSON.stringify(o.obs);if(o.dig)r.dig=JSON.stringify(o.dig);return r}

/* ---------- gravação: só o que mudou, campo a campo ---------- */
function gravar(){if(!N.podeEditar())return;const por={};
  const add=(code,p,v)=>{const k=chave(code),l=lote(k);(por[l]=por[l]||[]).push(new FP('m',k,...p.split('\u0001')),v)};
  Object.keys(S.manual).forEach(code=>{const k=chave(code),flat=achatar(paraNuvem(S.manual[code]||{})),prev=N.mc[k]||{};if(!Object.keys(flat).length&&!Object.keys(prev).length)return;flat.c=JSON.stringify(code);
    Object.keys(flat).forEach(p=>{if(prev[p]!==flat[p])add(code,p,JSON.parse(flat[p]))});
    Object.keys(prev).forEach(p=>{if(!(p in flat))add(code,p,FV.delete())});N.mc[k]=flat});
  const b=db.batch();let n=0;
  Object.keys(por).forEach(l=>{const ref=db.collection('fu_equipe').doc(l);b.set(ref,{t:FV.serverTimestamp()},{merge:true});b.update(ref,...por[l]);n++});
  const novos=S.log.filter(e=>!N.sent.has(e));if(novos.length){const dia=hoje(),ref=db.collection('fu_log').doc(dia);novos.forEach(e=>{e.t=e.t||Date.now();N.sent.add(e)});b.set(ref,{e:FV.arrayUnion(...novos.map(e=>({u:e.u||'',q:e.q||'',r:e.r||'',f:e.f||'',a:String(e.a??''),b:String(e.b??''),t:e.t})))},{merge:true});n++}
  const cfg={rc:S.rc,dc:S.dc,tarifas:S.tarifas,fun:S.fun||null,mapMem:S.mapMem||{},navInfo:S.navInfo,navExtra:S.navios.filter(x=>!NAVSET.has(x)&&!N.navRobo.has(x)),navDel:S.navDel},cj=JSON.stringify(cfg);
  if(cj!==N.cfgJ){N.cfgJ=cj;b.set(db.collection('fu_config').doc('geral'),{...cfg,t:FV.serverTimestamp()});n++}
  if(n)b.commit().catch(e=>{S.msg='Não foi possível salvar na nuvem: '+(e&&e.message||e)+'. Confira a conexão.';redrawSeguro()})}
save=function(){try{gravar()}catch(e){console.error(e)}};

/* ---------- leitura em tempo real ---------- */
let agRedraw=null;const tela=()=>{clearTimeout(agRedraw);agRedraw=setTimeout(()=>redrawSeguro(),120)};
function montarRows(){const all=[];Object.keys(N.lotes).forEach(l=>{const p=(N.lotes[l]||{}).p||{};Object.keys(p).forEach(k=>{if(p[k]&&p[k].codigo)all.push(p[k])})});
  all.sort((a,b)=>String(b.criacao||'').localeCompare(String(a.criacao||''))||String(b.codigo).localeCompare(String(a.codigo)));S.rows=all;const nv=all.map(r=>r.navio).filter(Boolean);nv.forEach(n=>N.navRobo.add(String(n).trim().replace(/\s+/g,' ').toUpperCase()));addNavios(nv)}
function montarManual(){const m={};N.mc={};Object.keys(N.equipe).forEach(l=>{const mm=(N.equipe[l]||{}).m||{};Object.keys(mm).forEach(k=>{const e=mm[k]||{},code=(e.c)||null;const man=deNuvem(e);const cd=code||codigoDe(k);if(!cd)return;m[cd]=man;N.mc[k]={...achatar(paraNuvem(man)),c:JSON.stringify(cd)}})});S.manual=m}
const codigoDe=k=>{const r=S.rows.find(x=>chave(x.codigo)===k);return r?r.codigo:k.replace(/_(?=\d+$)/,'/')};
function assinar(){N.unsub.forEach(u=>{try{u()}catch(e){}});N.unsub=[];
  N.unsub.push(db.collection('fu_lotes').onSnapshot(s=>{s.forEach(d=>{N.lotes[d.id]=d.data()});montarRows();if(N.carregou<1){N.carregou=1;S.pop=true;irParaFila();if(/Carregando os processos/.test(S.msg||''))S.msg=''}montarManual();atualizaSrc();tela()},erro));
  N.unsub.push(db.collection('fu_equipe').onSnapshot(s=>{s.forEach(d=>{N.equipe[d.id]=d.data()});montarManual();tela()},erro));
  N.unsub.push(db.collection('fu_usuarios').onSnapshot(s=>{const us=[];s.forEach(d=>{const x=d.data();us.push({id:d.id,nome:x.nome||'',sobrenome:x.sobrenome||'',ini:x.ini||'?',perfil:x.perfil||'pendente',email:x.email||''})});S.users=us;const eu=us.find(u=>u.id===N.user.uid);if(eu)N.perfil=eu.perfil;tela()},erro));
  N.unsub.push(db.collection('fu_config').doc('geral').onSnapshot(d=>{const c=d.exists?d.data():null;N.cfgOk=1;if(c){if(c.rc)S.rc=c.rc;if(c.fun&&Array.isArray(c.fun.funcoes))S.fun=c.fun;if(c.dc&&Array.isArray(c.dc.campos))S.dc=c.dc;if(c.tarifas&&Array.isArray(c.tarifas.faixas))S.tarifas=c.tarifas;S.mapMem=c.mapMem||{};S.navInfo=c.navInfo||{};S.navDel=c.navDel||[];const del=new Set(S.navDel);S.navios=[...new Set([...NAVBASE,...(c.navExtra||[]),...S.navios])].filter(n=>!del.has(n)).sort((a,b)=>a<b?-1:a>b?1:0);navIndex();N.cfgJ=JSON.stringify({rc:S.rc,dc:S.dc,tarifas:S.tarifas,fun:S.fun||null,mapMem:S.mapMem,navInfo:S.navInfo,navExtra:S.navios.filter(x=>!NAVSET.has(x)&&!N.navRobo.has(x)),navDel:S.navDel})}irParaFila();tela()},erro));
  for(let i=0;i<7;i++){const dia=add(hoje(),-i);N.unsub.push(db.collection('fu_log').doc(dia).onSnapshot(d=>{N.logDias[dia]=d.exists?(d.data().e||[]):[];const all=[];Object.values(N.logDias).forEach(l=>l.forEach(e=>{N.sent.add(e);all.push(e)}));all.sort((a,b)=>(b.t||0)-(a.t||0));S.log=all;tela()},erro))}
  N.unsub.push(db.collection('fu_presenca').onSnapshot(s=>{const ag=Date.now(),on=[];s.forEach(d=>{const x=d.data();if(ag-tms(x.em)<5*60e3)on.push({id:d.id,ini:x.ini,nome:x.nome,tela:x.tela})});N.online=on;tela()},()=>{}));
  N.unsub.push(db.collection('fu_robo').doc('estado').onSnapshot(d=>{N.robo=d.exists?d.data():null;atualizaSrc();tela()},()=>{}));
  N.unsub.push(db.collection('fu_robo').doc('api').onSnapshot(d=>{N.api=d.exists?d.data():null;tela()},()=>{}))}
function irParaFila(){if(!N.irFila||!N.carregou||!N.cfgOk)return;N.irFila=false;try{const p=euEquipe();if(p&&funcoesDe(p).length&&!funcoesDe(p).some(f=>f.todos)){S.v='fila';S.pop=false}}catch(e){}}
function atualizaSrc(){const r=N.robo&&N.robo.ultima,em=r&&tms(r.em);S.srcMs=em||0;S.src={nome:'Sigraweb',total:S.rows.length,em:em?new Date(em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'aguardando o robô'}}
function erro(e){S.msg=e&&e.code==='permission-denied'?'Seu acesso ainda não foi liberado pelo administrador.':'Falha na conexão com a nuvem: '+(e&&e.message||e);tela()}

/* ---------- presença ---------- */
let presT=null,ultTela='';function presenca(forcar){if(!N.user||!N.nomeOk)return;if(!forcar&&ultTela===S.v)return;ultTela=S.v;const u=N.eu||{};if(!u.ini)return;db.collection('fu_presenca').doc(N.user.uid).set({nome:(u.nome||'')+' '+(u.sobrenome||''),ini:u.ini||'',tela:S.v,em:FV.serverTimestamp()}).catch(()=>{})}
setInterval(()=>presenca(true),120e3);setInterval(()=>presenca(false),5e3);
setInterval(()=>{if(N.online.length)tela()},60e3);


(function(){const st2=document.createElement('style');st2.textContent='.foot .fonte{display:block;line-height:1.35;margin-top:3px}.foot .fonte b{font-weight:600;color:var(--side-fg)}.fdot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:1px}.f-ok{background:#4CC47A}.f-at{background:#E2B93B}.f-err{background:#E5534B}.f-off{background:#7d8a85}';document.head.appendChild(st2)})();
(function(){if(document.getElementById('lgcss'))return;const st=document.createElement('style');st.id='lgcss';st.textContent=`
.ov.lgov{background:#0B2029;background-image:radial-gradient(circle at 18% 22%,rgba(17,137,90,.35),transparent 45%),radial-gradient(circle at 85% 80%,rgba(226,192,110,.18),transparent 40%),repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 44px),repeating-linear-gradient(90deg,rgba(255,255,255,.035) 0 1px,transparent 1px 44px);padding:20px;align-items:center}
.lgbox{display:grid;grid-template-columns:1fr 1fr;width:min(880px,100%);border-radius:20px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.45);background:var(--panel)}
.lgart{background:linear-gradient(155deg,#0E3B2C 0%,#0B2A22 55%,#081B16 100%);color:#EAF4EF;padding:38px 34px;display:flex;flex-direction:column;gap:14px;position:relative;overflow:hidden}
.lgart::after{content:'';position:absolute;right:-90px;bottom:-90px;width:260px;height:260px;border-radius:50%;border:1px solid rgba(226,192,110,.25);box-shadow:0 0 0 30px rgba(226,192,110,.05),0 0 0 60px rgba(226,192,110,.03)}
.lgbig{display:block;width:110px;height:110px}.lgbig svg{width:100%;height:100%}
.lgart b{font:600 32px/1.1 var(--f-disp);letter-spacing:-.4px}
.lgemp{color:#E2C06E;font-size:13px;letter-spacing:.8px}
.lgart ul{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:10px;font-size:14px;color:#C9DDD4}
.lgart li{display:flex;gap:10px;align-items:center}.lgart li::before{content:'';width:8px;height:8px;border-radius:50%;background:#E2C06E;flex:none}
.lgfm{padding:40px 36px 26px;display:grid;gap:14px;align-content:center;background:var(--panel)}
.lgfm h2{font:600 26px var(--f-disp);margin:0 0 4px;color:var(--fg)}
.lgfm label{display:grid;gap:6px;font-size:13px;color:var(--muted)}.lgfm input{min-height:44px;font-size:15px;border-radius:10px}
.lgfm input:focus{border-color:#11895A;box-shadow:0 0 0 3px rgba(17,137,90,.18);outline:none}
.lgacts{display:flex;gap:8px;justify-content:stretch}.lgacts button{flex:1;justify-content:center;min-height:44px;border-radius:10px;font-size:15px}
.lgacts .pri{background:linear-gradient(180deg,#14935F,#0B6B43);border-color:#0B6B43;color:#fff;font-weight:600}.lgacts .pri:hover{filter:brightness(1.08)}
.lgfm .lnk{color:#0B6B43}.lgrod{margin:8px 0 0;text-align:center;font-size:11.5px;color:var(--muted)}
@media (max-width:720px){.ov.lgov{padding:14px;align-items:flex-start;overflow:auto}.lgbox{grid-template-columns:1fr;border-radius:16px}.lgart{padding:22px 22px 18px;flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px 14px}.lgbig{width:64px;height:64px}.lgart b{font-size:22px}.lgart b br{display:none}.lgart ul,.lgart::after{display:none}.lgemp{width:100%}.lgfm{padding:24px 22px 18px}}
`;document.head.appendChild(st)})();
/* ---------- login ---------- */
auth.onAuthStateChanged(async u=>{N.unsub.forEach(x=>{try{x()}catch(e){}});N.unsub=[];N.user=u;N.perfil='';N.nomeOk=false;N.lotes={};N.equipe={};N.carregou=0;
  S.rows=[];S.manual={};S.log=[];S.users=[];S.me='';S.ok='';
  if(!u){S.login={modo:'entrar'};redraw();return}
  S.me=u.uid;S.ok=u.uid;
  try{const d=await db.collection('fu_usuarios').doc(u.uid).get();if(!d.exists){const dn=await db.collection('fu_config').doc('dono').get();S.login={modo:dn.exists?'semacesso':'perfil'};redraw();return}const x=d.data();N.eu=x;N.perfil=x.perfil||'pendente';N.nomeOk=true;
    if(N.perfil==='pendente'){S.login={modo:'pendente'};redraw();return}
    S.login=null;S.msg='Olá, '+x.nome+'. Carregando os processos da equipe…';N.irFila=true;assinar();presenca(true);redraw()}
  catch(e){S.login={modo:'entrar',err:'Não consegui ler seu cadastro: '+(e&&e.message||e)};redraw()}});
const msgAuth=e=>{const c=e&&e.code||'';return c.includes('invalid-credential')||c.includes('wrong-password')||c.includes('user-not-found')?'E-mail ou senha incorretos.':c.includes('email-already-in-use')?'Este e-mail já tem acesso. Use Entrar.':c.includes('weak-password')?'A senha precisa ter pelo menos 6 caracteres.':c.includes('invalid-email')?'E-mail inválido.':c.includes('too-many-requests')?'Muitas tentativas. Aguarde alguns minutos.':c.includes('network')?'Sem conexão com a internet.':'Não foi possível entrar ('+(c||e)+').'};
loginDialog=function(){if(!S.login)return'';const L=S.login,lab='display:grid;gap:4px;font-size:13px;color:var(--muted)';let corpo='',tit='Entrar',sub='Use o e-mail e a senha do seu acesso ao Follow-Up.',bt='';
  if(L.modo==='entrar'||L.modo==='criar'){const cr=L.modo==='criar';tit=cr?'Criar acesso':'Entrar';sub=cr?'Crie seu acesso com o e-mail da empresa. O administrador libera antes do primeiro uso.':sub;
    corpo=`<label style="${lab}" for="lge">E-mail<input id="lge" type="email" autocomplete="username" value="${esc(L.email||'')}"></label><label style="${lab}" for="lgp">Senha<input id="lgp" type="password" autocomplete="${cr?'new-password':'current-password'}"></label>${cr?`<label style="${lab}" for="lgn">Nome<input id="lgn" autocomplete="given-name"></label><label style="${lab}" for="lgs">Sobrenome<input id="lgs" autocomplete="family-name"></label>`:''}`;
    const boot=/primeiro-acesso/.test(location.hash);bt=boot?`<button type="button" data-a="lgmodo" data-x="${cr?'entrar':'criar'}">${cr?'Já tenho acesso':'Criar acesso'}</button><button type="submit" class="pri">${cr?'Criar acesso':'Entrar'}</button>`:`<button type="submit" class="pri">Entrar</button>`;if(!cr)sub='Use o e-mail e a senha que o administrador criou para você. Não tem acesso? Peça ao administrador.'}
  else if(L.modo==='perfil'){tit='Complete seu cadastro';sub='Seu nome aparece no histórico e no visto do checklist.';corpo=`<label style="${lab}" for="lgn">Nome<input id="lgn" autocomplete="given-name"></label><label style="${lab}" for="lgs">Sobrenome<input id="lgs" autocomplete="family-name"></label>`;bt=`<button type="button" data-a="lgsair">Sair</button><button type="submit" class="pri">Salvar</button>`}
  else if(L.modo==='semacesso'){tit='Acesso não liberado';sub='Este login não está cadastrado no Follow-Up. Peça ao administrador para criar o seu acesso em Usuários.';bt=`<button type="button" class="pri" data-a="lgsair">Sair</button>`}
  else if(L.modo==='pendente'){tit='Aguardando liberação';sub='Seu acesso foi criado. Peça ao administrador para liberar em Usuários. Esta tela atualiza sozinha.';bt=`<button type="button" data-a="lgsair">Sair</button><button type="button" class="pri" data-a="lgrecheck">Já fui liberado</button>`}
  if(L.modo==='reset'){tit='Redefinir senha';sub='Enviaremos um link para o seu e-mail.';corpo=`<label style="${lab}" for="lge">E-mail<input id="lge" type="email" value="${esc(L.email||'')}"></label>`;bt=`<button type="button" data-a="lgmodo" data-x="entrar">Voltar</button><button type="submit" class="pri">Enviar link</button>`}
  const MK=typeof MARCA==='function'?MARCA('lg'):'';
  return `<div class="ov lgov"><div class="lgbox"><div class="lgart"><i class="lgbig" aria-hidden="true">${MK}</i><b>Follow-Up <br>Operacional</b><span class="lgemp">Aduana · Despacho aduaneiro</span><ul><li>Processos de importação em tempo real</li><li>Alertas para cada função da equipe</li><li>Integrado ao Sigraweb</li></ul></div><form class="lgfm" id="lgform" role="dialog" aria-modal="true" aria-labelledby="lgtit" novalidate><div><h2 id="lgtit">${tit}</h2><p class="note">${sub}</p></div>${corpo}${L.err?`<p class="err" role="alert" style="margin:0">${esc(L.err)}</p>`:''}${L.ok?`<p class="note" role="status" style="margin:0;color:var(--ok)">${esc(L.ok)}</p>`:''}<div class="acts lgacts">${bt}</div>${L.modo==='entrar'?'<p class="note" style="margin:0;text-align:center"><button type="button" class="lnk" data-a="lgmodo" data-x="reset">Esqueci a senha</button></p>':''}<p class="lgrod">© ${new Date().getFullYear()} Aduana · Acesso restrito à equipe</p></form></div></div>`};
entrar=async function(){const L=S.login;if(!L||L.busy)return;const v=id=>(document.getElementById(id)||{}).value||'';L.err='';L.ok='';
  try{if(L.modo==='entrar'){L.email=v('lge').trim();L.busy=true;await auth.signInWithEmailAndPassword(L.email,v('lgp'))}
    else if(L.modo==='criar'){if(!/primeiro-acesso/.test(location.hash)){L.modo='entrar';redraw();return}const n=v('lgn').trim(),s=v('lgs').trim();L.email=v('lge').trim();if(!n||!s){L.err='Informe nome e sobrenome.';redraw();return}L.busy=true;L.pend={n,s};const c=await auth.createUserWithEmailAndPassword(L.email,v('lgp'));await criarPerfil(c.user,n,s)}
    else if(L.modo==='perfil'){const n=v('lgn').trim(),s=v('lgs').trim();if(!n||!s){L.err='Informe nome e sobrenome.';redraw();return}L.busy=true;await criarPerfil(auth.currentUser,n,s)}
    else if(L.modo==='reset'){L.email=v('lge').trim();L.busy=true;await auth.sendPasswordResetEmail(L.email);L.ok='Link enviado. Confira seu e-mail.';L.busy=false;redraw()}}
  catch(e){L.err=msgAuth(e);L.busy=false;redraw()}};
async function criarPerfil(u,n,s){const us=await db.collection('fu_usuarios').get(),ini=[];us.forEach(d=>ini.push(d.data().ini));const ant=S.users;S.users=ini.map(i=>({ini:i}));const iv=gerarIni(n,s);S.users=ant;
  const dono=await db.collection('fu_config').doc('dono').get(),primeiro=!dono.exists,b=db.batch();
  if(primeiro)b.set(db.collection('fu_config').doc('dono'),{uid:u.uid,em:FV.serverTimestamp()});
  b.set(db.collection('fu_usuarios').doc(u.uid),{nome:n,sobrenome:s,ini:iv,email:u.email||'',perfil:primeiro?'admin':'pendente',t:FV.serverTimestamp()});await b.commit();
  N.eu={nome:n,sobrenome:s,ini:iv};N.perfil=primeiro?'admin':'pendente';N.nomeOk=true;if(primeiro){S.login=null;S.msg='Acesso criado. Você é o administrador. Instale o robô no Sigraweb em "Robô Sigraweb".';S.v='comp';assinar();presenca(true)}else S.login={modo:'pendente'};redraw()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
  if(a==='lgmodo'){e.stopImmediatePropagation();S.login={modo:b.dataset.x,email:(document.getElementById('lge')||{}).value||S.login&&S.login.email||''};redraw();return}
  if(a==='lgsair'||a==='lgout'){e.stopImmediatePropagation();auth.signOut();return}
  if(a==='lgrecheck'){e.stopImmediatePropagation();const u=auth.currentUser;if(u)db.collection('fu_usuarios').doc(u.uid).get().then(d=>{const p=d.exists&&d.data().perfil;if(p&&p!=='pendente'){N.perfil=p;S.login=null;assinar();presenca(true);redraw()}else{S.login.err='Ainda não liberado.';redraw()}}).catch(()=>{});return}
  if(a==='usrperf'){e.stopImmediatePropagation();return}
  if(a==='lgin'){e.stopImmediatePropagation();return}},true);
document.addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.perf!==undefined){e.stopImmediatePropagation();if(!N.admin())return;const uid=t.dataset.perf,p=t.value;if(uid===N.user.uid&&p!=='admin'&&!S.users.some(u=>u.id!==uid&&u.perfil==='admin')){S.msg='Precisa haver pelo menos um administrador.';redraw();return}
  db.collection('fu_usuarios').doc(uid).update({perfil:p}).then(()=>{const u=S.users.find(x=>x.id===uid);S.log.unshift({u:S.me,q:nowBr(),r:'Usuário',f:'Perfil de '+(u?u.ini:uid),a:'',b:PERF[p]||p});save()}).catch(er=>{S.msg='Não foi possível alterar: '+er.message;redraw()})}},true);
setInterval(()=>{if(S.login&&S.login.modo==='pendente'&&auth.currentUser)db.collection('fu_usuarios').doc(auth.currentUser.uid).get().then(d=>{const p=d.exists&&d.data().perfil;if(p&&p!=='pendente'){N.perfil=p;S.login=null;assinar();presenca(true);redraw()}}).catch(()=>{})},30e3);

/* ---------- telas e textos que mudam na nuvem ---------- */
async function criarUsuario(){const v=id=>((document.getElementById(id)||{}).value||'').trim(),n=v('nun'),s=v('nus'),em=v('nue'),pw=(document.getElementById('nup')||{}).value||'',pf=v('nuf')||'equipe';N.nuErr=true;
  if(!n||!s||!em){N.nuMsg='Preencha nome, sobrenome e e-mail.';redraw();return}if(pw.length<6){N.nuMsg='A senha inicial precisa ter pelo menos 6 caracteres.';redraw();return}
  N.criando=true;N.nuMsg='';redraw();const app2=firebase.initializeApp(CFG,'novo'+Date.now());
  try{const c=await app2.auth().createUserWithEmailAndPassword(em,pw);const uid=c.user.uid;const ant=S.users;const iv=gerarIni(n,s);
    await db.collection('fu_usuarios').doc(uid).set({nome:n,sobrenome:s,ini:iv,email:em,perfil:pf,criadoPor:S.me||'',em:FV.serverTimestamp()});
    try{await app2.auth().signOut()}catch(e){}N.nuErr=false;N.nuMsg='Acesso criado para '+n+' '+s+' ('+em+'). Passe a senha inicial para a pessoa.'}
  catch(e){N.nuMsg=e&&e.code==='auth/email-already-in-use'?'Este e-mail já tem login. Se a pessoa não aparece na lista, peça para ela entrar uma vez e me avise para liberar.':msgAuth(e)}
  finally{try{await app2.delete()}catch(e){}N.criando=false;redraw()}}
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='nuform'){e.preventDefault();e.stopImmediatePropagation();criarUsuario()}},true);
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a=nureset],[data-a=nudel]');if(!b||!N.admin())return;e.stopImmediatePropagation();
  if(b.dataset.a==='nureset'){try{await auth.sendPasswordResetEmail(b.dataset.x);N.nuErr=false;N.nuMsg='Link para criar nova senha enviado para '+b.dataset.x+'.'}catch(er){N.nuErr=true;N.nuMsg=msgAuth(er)}redraw();return}
  if(b.dataset.a==='nudel'){const u=S.users.find(x=>x.id===b.dataset.x);if(!u||!confirm('Remover o acesso de '+u.nome+' '+u.sobrenome+'? A pessoa não consegue mais entrar no Follow-Up.'))return;try{await db.collection('fu_usuarios').doc(u.id).delete();N.nuErr=false;N.nuMsg='Acesso de '+u.nome+' removido.'}catch(er){N.nuErr=true;N.nuMsg='Não consegui remover: '+(er.message||er)}redraw()}},true);
const PERF={admin:'Administrador',equipe:'Equipe (edita)',leitura:'Só leitura',pendente:'Aguardando liberação'};
trava=function(){if(N.podeEditar())return false;S.msg=N.user?'Seu perfil é só leitura. Peça ao administrador para liberar a edição.':'Entre para alterar.';S.undo=null;redraw();return true};
usuarios=function(){const uso={};S.log.forEach(l=>{if(l.u)uso[l.u]=(uso[l.u]||0)+1});const onl=new Set(N.online.map(o=>o.id)),adm=N.admin(),pend=S.users.filter(u=>u.perfil==='pendente');
  const novo=adm?`<section class="box"><div class="head"><h2>Novo usuário</h2><span class="note">Só o administrador cria acessos.</span></div><form id="nuform" class="filters" style="align-items:flex-end" novalidate><label style="display:grid;gap:4px"><span class="note">Nome</span><input id="nun" autocomplete="off" style="width:150px"></label><label style="display:grid;gap:4px"><span class="note">Sobrenome</span><input id="nus" autocomplete="off" style="width:150px"></label><label style="display:grid;gap:4px"><span class="note">E-mail</span><input id="nue" type="email" autocomplete="off" style="width:230px"></label><label style="display:grid;gap:4px"><span class="note">Senha inicial (mín. 6)</span><input id="nup" type="text" autocomplete="new-password" style="width:150px"></label><label style="display:grid;gap:4px"><span class="note">Perfil</span><select id="nuf"><option value="equipe">Equipe (edita)</option><option value="leitura">Só leitura</option><option value="admin">Administrador</option></select></label><button type="submit" class="pri"${N.criando?' disabled':''}>${N.criando?'Criando…':'Criar acesso'}</button></form>${N.nuMsg?`<p class="${N.nuErr?'err':'note'}" role="status" style="margin:0${N.nuErr?'':';color:var(--ok)'}">${esc(N.nuMsg)}</p>`:''}</section>`:'';
  return `${novo}${pend.length&&adm?`<section class="box" style="border-color:var(--novo)"><div class="head"><h2>Aguardando liberação (${pend.length})</h2></div><p class="note">Escolha o perfil de cada pessoa para liberar o acesso.</p></section>`:''}<section class="box"><div class="head"><h2>Usuários</h2><span class="note">${S.users.length} cadastrado${S.users.length===1?'':'s'} · ${N.online.length} online agora</span></div>
  <div class="tw"><table class="keep"><thead><tr><th>Iniciais</th><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Agora</th><th>Alterações</th>${adm?'<th></th>':''}</tr></thead><tbody>${S.users.slice().sort((a,b)=>(a.perfil==='pendente'?-1:0)-(b.perfil==='pendente'?-1:0)||a.nome.localeCompare(b.nome)).map(u=>{const o=N.online.find(x=>x.id===u.id);return `<tr><td><b class="mono">${esc(u.ini)}</b></td><td>${esc(u.nome+' '+u.sobrenome)}${u.id===S.me?' <span class="chip grn">Você</span>':''}</td><td class="mono">${esc(u.email)}</td><td>${adm?`<label class="vis" for="pf_${u.id}">Perfil de ${esc(u.nome)}</label><select id="pf_${u.id}" data-perf="${u.id}">${Object.keys(PERF).map(p=>`<option value="${p}"${u.perfil===p?' selected':''}>${PERF[p]}</option>`).join('')}</select>`:`<span class="chip${u.perfil==='pendente'?' red':''}">${PERF[u.perfil]||u.perfil}</span>`}</td><td>${o?`<span class="chip grn">Online</span> <span class="note" style="display:inline">${esc(TIT[o.tela]?TIT[o.tela][0]:STG[o.tela]||'')}</span>`:'<span class="empty">—</span>'}</td><td class="mono">${uso[u.id]||0}</td>${adm?`<td style="white-space:nowrap"><button class="lnk" data-a="nureset" data-x="${esc(u.email)}">Enviar nova senha</button>${u.id!==S.me?` · <button class="lnk" data-a="nudel" data-x="${u.id}">Remover acesso</button>`:''}</td>`:''}</tr>`}).join('')}</tbody></table></div>
  <p class="note">${adm?'Você cria o acesso com uma senha inicial e passa para a pessoa. Ela pode trocar depois em "Esqueci a senha". "Enviar nova senha" manda um link de redefinição para o e-mail dela. Perfis: Equipe edita, Só leitura apenas vê.':'Só o administrador cria acessos e muda perfis.'}</p></section>`};
const ROBO_URL=new URL('robo/follow-up-sigraweb.user.js',location.href).href;
compartilhar=function(){const r=N.robo||{},ul=r.ultima||{},li=r.lider||{},ativo=li.ate&&tms(li.ate)>Date.now(),em=tms(ul.em),ha=em?Math.round((Date.now()-em)/60e3):null,comp=r.completa&&tms(r.completa.em);
  const cor=ha===null?'red':ha<=20?'grn':ha<=90?'':'red';
  return `<div class="kpis"><div class="kpi" style="border:1px solid var(--line)"><span>Última leitura do Sigraweb</span><b style="font-size:22px">${ha===null?'Nunca':ha<1?'Agora':ha<60?'há '+ha+' min':'há '+Math.round(ha/60)+' h'}</b><small>${em?new Date(em).toLocaleString('pt-BR'):'instale o robô'}</small></div>
  <div class="kpi" style="border:1px solid var(--line)"><span>Robô ativo agora</span><b style="font-size:22px">${ativo?esc(li.ini||'?'):'Nenhum'}</b><small>${ativo?esc(li.nome||''):'abra o Sigraweb com o robô instalado'}</small></div>
  <div class="kpi" style="border:1px solid var(--line)"><span>Processos no sistema</span><b>${S.rows.length.toLocaleString('pt-BR')}</b><small>${ul.alterados!=null?ul.alterados+' atualizados na última leitura':''}</small></div>
  <div class="kpi" style="border:1px solid var(--line)"><span>Leitura completa</span><b style="font-size:22px">${comp?new Date(comp).toLocaleDateString('pt-BR'):'—'}</b><small>uma vez por dia</small></div></div>
  ${ul.erro?`<section class="box" style="border-color:var(--alerta)"><p class="err" style="margin:0">Último erro do robô: ${esc(ul.erro)}</p></section>`:''}
  <section class="box"><div class="head"><h2>Como o Follow-Up se atualiza</h2><span class="chip ${cor}">${ha===null?'Sem robô':ha<=20?'Em dia':'Atrasado'}</span></div><ul style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px">
  <li>O robô roda dentro do Sigraweb de quem tiver o script instalado. Basta uma pessoa da equipe com o Sigraweb aberto: as outras abas ficam de reserva.</li>
  <li>A cada 10 minutos ele lê os processos que mudaram no Sigraweb e grava aqui. Uma vez por dia faz a leitura completa.</li>
  <li>Quando alguém clica em <strong>Salvar</strong> num processo do Sigraweb, o robô manda aquele processo na hora.</li>
  <li>O que a equipe preenche aqui aparece para todos em segundos. Campo que vem do Sigraweb fica travado: corrija no Sigraweb.</li></ul></section>
  <section class="box"><div class="head"><h2>Instalar o robô (uma vez por computador)</h2></div><ol style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px">
  <li>No Chrome, instale a extensão <strong>Tampermonkey</strong> (a mesma do Radar Navio/CE).</li>
  <li>Clique em <a href="${esc(ROBO_URL)}" target="_blank" rel="noopener"><strong>Instalar robô Follow-Up</strong></a> e confirme em Instalar.</li>
  <li>Abra o Sigraweb. No canto inferior aparece o botão <strong>⇄ Follow-Up</strong>. Clique e entre com o mesmo e-mail e senha daqui.</li>
  <li>Pronto. Deixe o Sigraweb aberto durante o expediente.</li></ol></section>
  <section class="box"><div class="head"><h2>Quem está online</h2></div>${N.online.length?`<p style="margin:0;display:flex;gap:8px;flex-wrap:wrap">${N.online.map(o=>`<span class="chip grn" title="${esc(o.nome)}">${esc(o.ini)} · ${esc(o.nome)}</span>`).join('')}</p>`:'<p class="note">Ninguém além de você.</p>'}</section>`};
TIT.conf=['Conferência','Dados errados ou incompletos no Sigraweb. Corrija lá; o robô atualiza aqui sozinho.'];
legend=function(){return `<div class="legend"><span><i class="dot d-p"></i>Vem do Sigraweb (corrija lá)</span><span><i class="dot d-n"></i>A equipe preenche aqui</span><span><i class="dot d-c"></i>Calculado</span><span>Texto cortado: passe o mouse para ver completo.</span></div>`};
[...F,...FC].forEach(f=>{if(f.o==='m'||f.o==='q')f.o=['exportador','bldata'].includes(f.k)?'p':'n'});
TIT.comp=['Robô Sigraweb','De onde vêm os dados e quem está atualizando agora.'];
const hOrig=header;header=function(A){let h=hOrig(A);
  h=h.replace('<button data-a="v" data-x="usr">Cadastrar usuário</button>','').replace('<button class="so-desk" data-a="imp">Importar planilha</button>','').replace('<button data-a="clear">Limpar dados</button>','');
  h=h.replace(/<span class="chip red" style="align-self:center">Só visualização<\/span><button class="pri" data-a="lgin">Entrar<\/button>/,N.user?'<span class="chip" style="align-self:center">Só leitura</span><button data-a="lgout">Sair</button>':'');
  const on=N.online.filter(o=>o.id!==S.me&&o.ini);if(on.length)h=h.replace('<div class="acts">',`<div class="acts"><span class="usel" title="${esc(on.map(o=>o.nome).join(', '))} online">${on.slice(0,6).map(o=>`<b class="chip grn" style="font-weight:600">${esc(o.ini)}</b>`).join('')}${on.length>6?`<span class="note">+${on.length-6}</span>`:''}</span>`);
  return h};
const SO_ADM=['conf','regras','hist','usr','fun','nav','comp'];const soAdmGuard=()=>{if(N.user&&!N.admin()&&SO_ADM.includes(S.v))S.v='fila'};
const dOrigA=draw;draw=function(){soAdmGuard();return dOrigA.apply(this,arguments)};
const mOrig=menu;menu=function(A){soAdmGuard();if(S.v==='imp'||S.v==='mapa')S.v='geral';if(S.v==='sf')S.v='en';let h=mOrig(A);h=h.replace(/<button data-a="v" data-x="imp"[^]*?<\/button>/,'').replace(/<button data-a="v" data-x="mapa"[^]*?<\/button>/,'').replace(/<span>Compartilhar[^<]*<\/span>/,'<span>Robô Sigraweb</span>');
  const r=N.robo&&N.robo.ultima,em=r&&tms(r.em),ha=em?Math.round((Date.now()-em)/60e3):null;
  if(N.user&&!N.admin()){SO_ADM.forEach(v=>{h=h.replace(new RegExp('<button[^>]*data-a="v" data-x="'+v+'"[^]*?</button>'),'')});h=h.replace(/<div class="grp"><span>Cadastros<\/span><\/div>/,'')}h=h.replace(/<div class="foot">[^]*<\/div><\/aside>$/,`<div class="foot"><strong>Sigraweb · tempo real</strong><span>${S.rows.length.toLocaleString('pt-BR')} processos</span>${fonteLinha('Robô do navegador',ha,ha!==null&&ha<=30?'ok':ha!==null&&ha<=120?'at':'off',r&&r.ver?'versão '+r.ver:'')}${(()=>{const a=N.api;if(!a)return fonteLinha('API oficial',null,'off','ainda não leu');const ea=tms(a.em),hb=ea?Math.round((Date.now()-ea)/60e3):null,er=a.erro&&a.erroEm&&tms(a.erroEm)>=(ea||0);return fonteLinha('API oficial',hb,er?'err':hb!==null&&hb<=45?'ok':'at',er?'erro na última leitura':a.modo==='producao'?(a.relidos||0)+' processos atualizados':'em teste · ainda não grava')})()}</div></aside>`);return h};
function fonteLinha(nome,ha,st,extra){const q=ha===null?'nunca':ha<1?'agora':'há '+(ha<60?ha+' min':ha<2880?Math.round(ha/60)+' h':Math.round(ha/1440)+' dias');const tt={ok:'Funcionando',at:'Atrasado',err:'Com erro',off:'Parado'}[st];return `<span class="sy fonte" title="${nome}: ${tt}"><i class="fdot f-${st}" aria-label="${tt}"></i><b>${nome}</b> leu ${q}${extra?' · '+extra:''}</span>`}
redraw();
})();
