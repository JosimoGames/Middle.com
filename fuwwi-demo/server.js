/* Fuwwi online server. No packages needed:  node server.js
   Accounts, ranked ratings and matches all live here. Profiles are saved to DATA_FILE. */
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {checkName}=require('./names');
const E=new Function(fs.readFileSync(path.join(__dirname,'engine.js'),'utf8')+';return{startBoard,legalMoves,winnerAfter,STAR,MID}')();
const PAGE=fs.readFileSync(path.join(__dirname,'index.html'));
/* icons and link preview: only these exact files can be requested */
const ASSETS={};
for(const [url,file,type] of [['/og.png','og.png','image/png'],['/icon-192.png','icon-192.png','image/png'],['/icon-512.png','icon-512.png','image/png'],['/apple-touch-icon.png','apple-touch-icon.png','image/png'],['/favicon.png','favicon.png','image/png'],['/favicon-32.png','favicon-32.png','image/png'],['/favicon.ico','favicon.ico','image/x-icon'],['/icon-maskable-512.png','icon-maskable-512.png','image/png']]){
  try{ASSETS[url]={type,body:fs.readFileSync(path.join(__dirname,'static',file))};}catch(e){}}
ASSETS['/sw.js']={type:'text/javascript',body:Buffer.from("self.addEventListener('install',function(){self.skipWaiting()});self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});self.addEventListener('fetch',function(e){});")};
ASSETS['/manifest.webmanifest']={type:'application/manifest+json',body:Buffer.from(JSON.stringify({id:'/',name:'Fuwwi',short_name:'Fuwwi',description:'A free 7x7 strategy board game for two.',start_url:'/',scope:'/',display:'standalone',orientation:'portrait',background_color:'#10131c',theme_color:'#6a35d6',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/icon-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]}))};
const MODES={'1':1,'5':5,'10':10},GRACE=+process.env.GRACE_MS||30000,MAX_PLAYERS=500,MAX_PROFILES=50000;
const DATA_FILE=process.env.DATA_FILE||path.join(__dirname,'data','profiles.json');
/* DEMO BUILD: no accounts and nothing is saved. Guests pick a temporary name, every match is unranked, and a restart simply starts clean. */
const SESSION_MS=60*864e5;
/* Ranked rating: Elo, a rank every STEP points, less credit for repeat opponents, a steeper climb at higher ranks. */
const START=225,SCALE=450,STEP=450,K_NEW=48,K_BASE=32,PLACE=10;
const REPEAT=[1,.6,.35,.15],DAY=864e5;   /* share of the rating change kept, by rated games already played against the same opponent in the last 24 hours */
const CLIMB=.07,CLIMB_CAP=8;   /* per rank step: gains divided by (1+x), losses multiplied by (1+x), up to 8 ranks' worth */

/* ---------- saved data: profiles and login sessions ---------- */
/* stores have no prototype, so a key like "__proto__" is just a name and can never reach Object.prototype */
const nul=o=>Object.assign(Object.create(null),o);
const sh=t=>crypto.createHash('sha256').update(String(t||'')).digest('hex');   /* session tokens are only stored hashed */
let db={profiles:nul(),sessions:nul()};
try{const d=JSON.parse('{}');db={profiles:nul(d.profiles),sessions:nul()};
  for(const[k,v]of Object.entries(d.sessions||{}))if(/^[0-9a-f]{64}$/.test(k))db.sessions[k]=v;}   /* old unhashed tokens are dropped: those players log in again once */
catch(e){if(e.code!=='ENOENT'){console.error('Could not read '+DATA_FILE+': '+e.message);
  try{fs.renameSync(DATA_FILE,DATA_FILE+'.corrupt-'+Date.now());console.error('Moved it aside and started fresh.');}catch(x){}}}
let saveTimer=null;
function flush(){}
const persist=()=>{};   /* demo: nothing is written to disk */
for(const sig of['SIGTERM','SIGINT'])process.on(sig,()=>{flush();process.exit(0);});

const CC=new Set('AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' '));
const blocks=p=>p.bl||(p.bl=[]);
const isBlocked=(a,b)=>!!(a&&b&&(blocks(a).includes(b.key)||blocks(b).includes(a.key)));   /* either direction */
const EMOTES=['Good luck','Good game','Nice move','Oops','Thanks','Well played','Rematch?','Was that on purpose?'];
const CHAIN_LEAD=2,CHAIN_TAIL=7;   /* Nice move + Was that on purpose? can be sent as one line */
const kf=n=>String(n).toLowerCase().replace(/[^a-z0-9]/g,'_');
const COMMON=new Set('password,password1,password123,12345678,123456789,1234567890,qwertyui,qwerty123,iloveyou,11111111,00000000,abcd1234,letmein1,welcome1,admin123,midoky123,midokymidoky,football,baseball,superman,trustno1,sunshine,princess,dragon123'.split(','));
function pwProblem(pw,name){
  if(typeof pw!=='string'||pw.length<8||pw.length>128)return'Use a password of 8 to 128 characters.';
  const l=pw.toLowerCase();
  if(COMMON.has(l)||/^(.)\1+$/.test(pw))return'That password is too easy to guess. Try another.';
  if(name&&(l===String(name).toLowerCase()||l.includes(kf(name))))return'Do not use your name in your password.';
  return null;}
/* recovery code: 12 characters from an alphabet with no look-alikes (about 59 bits), shown once and stored only as a scrypt hash */
const CODE_CH='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode(){const b=crypto.randomBytes(12);let c='';for(const x of b)c+=CODE_CH[x%CODE_CH.length];return c.slice(0,4)+'-'+c.slice(4,8)+'-'+c.slice(8);}
const normCode=c=>String(c||'').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,12);
async function giveCode(prof){const code=newCode();prof.rsalt=crypto.randomBytes(16).toString('hex');prof.rhash=(await hashPw(normCode(code),prof.rsalt)).toString('hex');persist();return code;}
async function codeOk(prof,code){const got=await hashPw(normCode(code),prof&&prof.rsalt?prof.rsalt:'none');
  return !!(prof&&prof.rhash)&&normCode(code).length===12&&crypto.timingSafeEqual(got,Buffer.from(prof.rhash,'hex'));}
async function pwOk(prof,pw){const got=await hashPw(typeof pw==='string'&&pw.length<=128?pw:'',prof?prof.salt:'none');
  return !!prof&&crypto.timingSafeEqual(got,Buffer.from(prof.hash,'hex'));}
/* wrong-guess lockouts are kept per account, so guessing is slow even from many addresses */
const lockedOut=(k,max,ms)=>{const f=fails.get(k);return !!(f&&f.n>=max&&Date.now()-f.t<ms);};
const failed=(k,ms)=>{const f=fails.get(k),now=Date.now();fails.set(k,{n:(f&&now-f.t<ms?f.n:0)+1,t:now});};
const hashPw=(pw,salt)=>new Promise((ok,no)=>crypto.scrypt(pw,salt,32,(e,k)=>e?no(e):ok(k)));
const pub=p=>({key:p.key,name:p.name,played:p.played||0,won:p.won||0,ach:p.ach||{},rt:rtPub(p),hasCode:!!p.rhash,cc:p.cc||''});
const modeOk=m=>(typeof m==='string'||typeof m==='number')&&Object.prototype.hasOwnProperty.call(MODES,String(m));
/* each timer mode (1, 5, 10 minutes) has its own rating. Older profiles carry their single rating over to the 5 minute mode. */
function rat(p,m){p.rt=p.rt||{};if(!p.rt[m])p.rt[m]=(m==='5'&&typeof p.elo==='number')?{elo:p.elo,rated:p.rated||0,last:p.last||null}:{elo:START,rated:0,last:null};return p.rt[m];}
const eloOf=(p,m)=>p?rat(p,m||'5').elo:START;
const rtPub=p=>{const o={};for(const m of Object.keys(MODES)){const r=rat(p,m);o[m]={elo:r.elo,rated:r.rated||0};}return o;};
function newSession(key){const t=crypto.randomBytes(32).toString('hex');
  const mine=Object.entries(db.sessions).filter(([,v])=>v.key===key).sort((a,b)=>a[1].t-b[1].t);   /* at most 8 devices signed in at once */
  while(mine.length>=8)delete db.sessions[mine.shift()[0]];
  db.sessions[sh(t)]={key,t:Date.now()};persist();return t;}
function endSessions(key,keep){for(const[h,v]of Object.entries(db.sessions))if(v.key===key&&h!==keep)delete db.sessions[h];persist();}
function auth(b){const id=sh(b&&b.session),s=typeof(b&&b.session)==='string'?db.sessions[id]:null;if(!s)return null;const now=Date.now();
  if(now-s.t>SESSION_MS){delete db.sessions[id];persist();return null;}
  const p=db.profiles[s.key];if(!p||p.banned){delete db.sessions[id];persist();return null;}
  if(now-s.t>864e5){s.t=now;persist();}
  return p;}

/* who is online: anyone signed in who has pinged or is connected recently */
const seen=new Map();
const online=()=>{const n=Date.now();let c=0;for(const[k,t]of seen){if(n-t>40000)seen.delete(k);else c++;}return c;};

/* ---------- ratings ---------- */
function applyRating(p,mode,mine,opp,S,oppKey){
  const r=rat(p,mode);
  const exp=1/(1+Math.pow(10,(opp-mine)/SCALE));
  const now=Date.now();p.vs=(p.vs||[]).filter(v=>now-v.t<DAY);
  const prior=p.vs.filter(v=>v.id===oppKey).length;
  const K=(r.rated||0)<PLACE?K_NEW:K_BASE,t=Math.min(mine/STEP,CLIMB_CAP);
  let d=K*(S-exp)*REPEAT[Math.min(prior,REPEAT.length-1)];
  d=d>0?d/(1+CLIMB*t):d*(1+CLIMB*t);
  d=Math.round(d);
  if(S===1&&d<1)d=1;if(S===0&&d>-1)d=-1;           /* a win or loss always moves you at least 1 */
  const next=Math.max(0,mine+d);d=next-mine;
  r.elo=next;r.rated=(r.rated||0)+1;p.vs.push({id:oppKey,t:now});if(p.vs.length>80)p.vs.splice(0,p.vs.length-80);
  return{from:mine,to:next,d,rated:r.rated,rep:prior>0};}

/* ---------- matches ---------- */
const players=new Map();const queues={'1':[],'5':[],'10':[]};          /* account key -> {key,name,res,gone,game,mode} */
const dequeue=p=>{for(const m in queues)queues[m]=queues[m].filter(q=>q!==p);};
/* rooms: a host makes a short code, one friend types it, and the two are paired in an unranked match */
const rooms=new Map(),ROOM_CH='ACDEFGHJKMNPQRSTUVWXYZ234679',ROOM_MS=10*60000;
const dropRoom=p=>{for(const[c,r]of rooms)if(r.host===p)rooms.delete(c);};

const SIDE={1:'Chalk','-1':'Clay'};
const send=(p,msg)=>{if(p.res)p.res.write('data: '+JSON.stringify(msg)+'\n\n');};
function clocks(g){const c={...g.clock};if(!g.over&&g.moves.length)c[g.turn]-=Date.now()-g.since;return c;}
function push(g){for(const s of[1,-1]){const p=g.players[s];
  send(p,{type:'game',id:g.id,side:s,oid:g.players[-s].key,names:{1:g.players[1].name,'-1':g.players[-1].name},moves:g.moves,turn:g.turn,clock:clocks(g),over:g.over,elos:g.elo0,elo:g.ratings?g.ratings[s]:undefined,mode:g.mode,mins:MODES[g.mode],priv:!!g.priv,cc:{1:(db.profiles[g.players[1].key]||{}).cc||'','-1':(db.profiles[g.players[-1].key]||{}).cc||''},
    rm:{can:!!g.over&&!g.rm&&!g.gone,me:!!g.rq[s],opp:!!g.rq[-s]}});}}
let played=0;   /* finished online matches since the server last woke up (kept in memory only) */
function end(g,w,why){if(g.over)return;g.clock=clocks(g);g.over={w,why};g.ended=Date.now();if(g.moves.length)played++;
  if(g.moves.length&&!g.priv){g.ratings={};
    for(const s of[1,-1]){const prof=db.profiles[g.players[s].key];if(!prof)continue;
      g.ratings[s]=applyRating(prof,g.mode,g.elo0[s],g.elo0[-s],w===0?.5:(w===s?1:0),g.players[-s].key);}
    persist();}
  push(g);}
function newGame(a,b,mode,priv,rm){
  const g={id:crypto.randomUUID(),players:{1:a,'-1':b},board:E.startBoard(),turn:1,moves:[],seen:{},quiet:0,over:null,ratings:null,mode,priv:!!priv,rm:!!rm,rq:{1:false,'-1':false},gone:false,
    elo0:{1:eloOf(db.profiles[a.key],mode),'-1':eloOf(db.profiles[b.key],mode)},
    since:Date.now(),made:Date.now(),clock:{1:MODES[mode]*60000,'-1':MODES[mode]*60000}};
  g.seen[g.board.join()+1]=1;a.game=b.game=g;push(g);return g;}
function match(){
  for(const mode of Object.keys(MODES)){const queue=queues[mode];
    const rest=[];
    while(queue.length){
      const a=queue.shift(),i=queue.findIndex(b=>!isBlocked(db.profiles[a.key],db.profiles[b.key]));
      if(i<0){rest.push(a);continue;}
      const pair=[a,queue.splice(i,1)[0]];if(Math.random()<.5)pair.reverse();
      newGame(pair[0],pair[1],mode,true);   /* demo: every match is unranked */
    }
    queue.push(...rest);
    queue.forEach(p=>send(p,{type:'waiting',online:online(),mode}));}
}
function move(p,from,to){
  const g=p.game;if(!g||g.over)return'No match in progress.';
  const s=g.players[1]===p?1:-1;if(g.turn!==s)return'It is not your turn.';
  if(!E.legalMoves(g.board,s).some(m=>m[0]===from&&m[1]===to))return'That move is not allowed.';
  if(clocks(g)[s]<=0){end(g,-s,SIDE[s]+' ran out of time.');return;}
  g.clock=clocks(g);g.since=Date.now();
  const cap=g.board[to],piece=g.board[from];g.board[to]=piece;g.board[from]=0;g.moves.push([from,to]);g.quiet=cap?0:g.quiet+1;g.turn=-s;
  const key=g.board.join()+g.turn;g.seen[key]=(g.seen[key]||0)+1;
  const w=E.winnerAfter(g.board,to);
  if(w)end(g,w,to===E.MID&&Math.abs(piece)===E.STAR?'The Lodestar reached the Middle.':'The last Lodestar was claimed.');
  else if(!E.legalMoves(g.board,g.turn).length)end(g,0,SIDE[g.turn]+' has no move.');
  else if(g.seen[key]>=3)end(g,0,'The same position came up three times.');
  else if(g.quiet>=100)end(g,0,'50 turns each passed with nothing claimed.');
  else push(g);
}
function drop(p,why){
  if(players.get(p.key)===p)players.delete(p.key);dequeue(p);dropRoom(p);
  const g=p.game;if(g&&!g.over){const s=g.players[1]===p?1:-1;end(g,-s,p.name+' '+why);}
  if(g&&g.over&&!g.gone){g.gone=true;push(g);}   /* whoever leaves, the rematch is off */
  if(p.res)p.res.end();match();
}
setInterval(()=>{const now=Date.now();
  for(const[c,r]of rooms)if(now-r.made>ROOM_MS||players.get(r.host.key)!==r.host){rooms.delete(c);send(r.host,{type:'roomEnd'});}
  for(const p of players.values()){
    if(p.res)seen.set(p.key,now);
    if(!p.res&&now-p.gone>GRACE){drop(p,'disconnected.');continue;}
    const g=p.game;if(g&&!g.over){
      if(g.moves.length&&clocks(g)[g.turn]<=0)end(g,-g.turn,SIDE[g.turn]+' ran out of time.');
      else if(!g.moves.length&&now-g.made>60000)end(g,0,'No opening move was made.');}
    if(g&&g.over&&!g.gone&&g.ended&&now-g.ended>60000){g.gone=true;push(g);}
    send(p,{type:'ping'});}
},1000).unref();
const lb={};
const hits={auth:new Map(),join:new Map(),soc:new Map(),emo:new Map(),here:new Map(),room:new Map()},fails=new Map(),regs=new Map();
const regLimited=ip=>{const now=Date.now(),a=(regs.get(ip)||[]).filter(t=>now-t<3600000);a.push(now);regs.set(ip,a);return a.length>40;};   /* 6 new profiles an hour per address */
const limited=(kind,ip,max)=>{const m=hits[kind];m.set(ip,(m.get(ip)||0)+1);return m.get(ip)>max;};
setInterval(()=>{hits.auth.clear();hits.join.clear();hits.soc.clear();hits.emo.clear();hits.room.clear();},60000).unref();
setInterval(()=>{const now=Date.now();
  for(const[t,s]of Object.entries(db.sessions))if(now-s.t>SESSION_MS)delete db.sessions[t];
  for(const[k,f]of fails)if(now-f.t>3600000)fails.delete(k);for(const[k,a]of regs)if(!a.some(t=>now-t<3600000))regs.delete(k);persist();},3600000).unref();


/* ---------- friends, invites and private matches ---------- */
const frOf=p=>p.fr||(p.fr={f:[],i:[],o:[]});
const isOn=k=>(seen.get(k)||0)>Date.now()-40000;
const invites=new Map(),INV_MS=90000;                 /* "from>to" -> {from,to,mode,t} */
const busy=k=>{const x=players.get(k);return !!(x&&x.game&&!x.game.over);};
const cut=(a,k)=>{const i=a.indexOf(k);if(i>=0)a.splice(i,1);};
const rel=(me,k)=>{const f=frOf(me);return f.f.includes(k)?'friend':f.i.includes(k)?'in':f.o.includes(k)?'out':'none';};
const card=k=>{const q=db.profiles[k];return q?{key:q.key,name:q.name,cc:q.cc||'',rt:rtPub(q),online:isOn(k),busy:busy(k)}:null;};
function social(prof){const f=frOf(prof),now=Date.now(),pl=players.get(prof.key);
  for(const[id,v]of invites)if(now-v.t>INV_MS)invites.delete(id);
  const inv=[],sent=[];
  for(const v of invites.values()){if(v.to===prof.key&&db.profiles[v.from])inv.push({from:v.from,fn:db.profiles[v.from].name,mode:v.mode});
    if(v.from===prof.key&&db.profiles[v.to])sent.push({to:v.to,tn:db.profiles[v.to].name,mode:v.mode});}
  return{blocked:blocks(prof).map(k=>({key:k,name:(db.profiles[k]||{}).name||k})),friends:f.f.map(card).filter(Boolean),inc:f.i.map(card).filter(Boolean),out:f.o.map(card).filter(Boolean),invites:inv,sent,
    ready:!!(pl&&pl.game&&!pl.game.over),online:online()};}
function friendRoute(p,b,prof,ip,res){
  const f=frOf(prof);
  if(p==='/api/social')return json(res,200,social(prof));
  if(p==='/api/search'){
    if(limited('soc',ip,120))return json(res,429,{error:'Too many searches. Wait a minute.'});
    const q=String(b.q||'').trim().toLowerCase().slice(0,16);if(q.length<2)return json(res,200,{results:[]});
    const out=[];for(const o of Object.values(db.profiles)){if(o.key===prof.key||o.banned||isBlocked(prof,o)||!o.name.toLowerCase().includes(q))continue;
      out.push({...card(o.key),rel:rel(prof,o.key),pre:o.name.toLowerCase().startsWith(q)?0:1});if(out.length>=60)break;}
    out.sort((a,c)=>a.pre-c.pre||a.name.localeCompare(c.name));
    return json(res,200,{results:out.slice(0,8)});}
  const t=db.profiles[String(b.key||'')];
  if(['/api/friend/request','/api/friend/accept','/api/friend/decline','/api/friend/remove'].includes(p)){
    if(limited('soc',ip,120))return json(res,429,{error:'Too many tries. Wait a minute.'});
    if(!t||t.key===prof.key||(p==='/api/friend/request'&&isBlocked(prof,t)))return json(res,404,{error:'No such player.'});
    const g=frOf(t);
    if(p==='/api/friend/request'){
      if(f.f.includes(t.key))return json(res,200,{});
      if(f.i.includes(t.key)){cut(f.i,t.key);cut(g.o,prof.key);f.f.push(t.key);g.f.push(prof.key);persist();return json(res,200,{});}   /* they had asked you already */
      if(f.f.length>=100)return json(res,400,{error:'Your friends list is full.'});
      if(g.i.length>=50)return json(res,400,{error:'That player has too many pending requests.'});
      if(!f.o.includes(t.key))f.o.push(t.key);if(!g.i.includes(prof.key))g.i.push(prof.key);persist();return json(res,200,{});}
    if(p==='/api/friend/accept'){
      if(!f.i.includes(t.key))return json(res,400,{error:'That request is gone.'});
      cut(f.i,t.key);cut(g.o,prof.key);if(!f.f.includes(t.key))f.f.push(t.key);if(!g.f.includes(prof.key))g.f.push(prof.key);persist();return json(res,200,{});}
    if(p==='/api/friend/decline'){cut(f.i,t.key);cut(g.o,prof.key);persist();return json(res,200,{});}
    cut(f.f,t.key);cut(g.f,prof.key);cut(f.o,t.key);cut(g.i,prof.key);cut(f.i,t.key);cut(g.o,prof.key);
    invites.delete(prof.key+'>'+t.key);invites.delete(t.key+'>'+prof.key);persist();return json(res,200,{});}
  if(p==='/api/invite'){
    const mode=modeOk(b.mode)?String(b.mode):'5';
    if(!t||!f.f.includes(t.key)||isBlocked(prof,t))return json(res,400,{error:'You can only invite friends.'});
    if(!isOn(t.key))return json(res,400,{error:t.name+' is not online right now.'});
    if(busy(t.key)||busy(prof.key))return json(res,400,{error:'Someone is already in a match.'});
    for(const[id,v]of invites)if(v.from===prof.key)invites.delete(id);
    invites.set(prof.key+'>'+t.key,{from:prof.key,to:t.key,mode,t:Date.now()});return json(res,200,{});}
  if(p==='/api/invite/cancel'){for(const[id,v]of invites)if(v.from===prof.key)invites.delete(id);return json(res,200,{});}
  if(p==='/api/invite/decline'){invites.delete(String(b.key||'')+'>'+prof.key);return json(res,200,{});}
  if(p==='/api/invite/accept'){
    const v=invites.get(String(b.key||'')+'>'+prof.key);
    if(!v||Date.now()-v.t>INV_MS||!t)return json(res,400,{error:'That invite has expired.'});
    if(!f.f.includes(t.key))return json(res,400,{error:'You are not friends any more.'});
    if(busy(t.key)||busy(prof.key))return json(res,400,{error:'Someone is already in a match.'});
    invites.delete(v.from+'>'+v.to);
    const mk=k=>{let x=players.get(k);if(!x){x={key:k,name:db.profiles[k].name,res:null,gone:Date.now(),game:null};players.set(k,x);}dequeue(x);x.game=null;return x;};
    let a=mk(v.from),c=mk(v.to);if(Math.random()<.5)[a,c]=[c,a];
    newGame(a,c,v.mode,true);return json(res,200,{});}
  return null;}

/* ---------- web ---------- */
/* the page is a single file with inline code, so it may only talk to this server, load Google Fonts, and use data: images and sounds */
const SEC={
 'content-security-policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data:; media-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; manifest-src 'self'",
 'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer',
 'permissions-policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
 'cross-origin-opener-policy':'same-origin','strict-transport-security':'max-age=31536000'};
const json=(res,code,o)=>{res.writeHead(code,{...SEC,'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(o));};
const ipOf=req=>String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').pop().trim();
async function route(p,b,req,res){
  const ip=ipOf(req);
  if(p==='/api/here'){   /* how many people have the site open right now (no login needed; only a random id the page made up) */
    if(limited('here',ip,40))return json(res,429,{error:'Slow down.'});
    const id=String(b.id||'');if(/^[a-z0-9]{8,40}$/.test(id)&&(visitors.has(id)||visitors.size<5000))visitors.set(id,Date.now());
    return json(res,200,{here:hereNow(),played});}
  if(['/api/login','/api/recover','/api/password','/api/recovery/new'].includes(p))return json(res,404,{error:'Accounts are turned off in the demo.'});
  if(p==='/api/register'){
    if(limited('auth',ip,20))return json(res,429,{error:'Too many tries. Wait a minute.'});
    const r=checkName(b.name);if(r.error)return json(res,400,r);
    /* demo: a guest only needs a name. If it is already in use, a number is added. No password, no recovery code. */
    if(regLimited(ip))return json(res,429,{error:'Too many new guests from this connection. Try again later.'});
    if(Object.keys(db.profiles).length>=MAX_PROFILES)return json(res,503,{error:'The demo is full right now. Try again in a few minutes.'});
    let nm=r.name,key=kf(nm),i=1;
    while(db.profiles[key]||key.startsWith('__')){i++;if(i>999)return json(res,503,{error:'That name is busy. Try another.'});nm=r.name.slice(0,16-String(i).length)+i;key=kf(nm);}
    const guest=db.profiles[key]={key,name:nm,salt:'',hash:'',played:0,won:0,ach:{},elo:START,rated:0,last:null,created:Date.now(),seenAt:Date.now()};
    seen.set(key,Date.now());
    return json(res,200,{session:newSession(key),profile:pub(guest),online:online()});}
  if(false){
    const r={},pw='',pp=null;
    const key=kf(r.name);if(key.startsWith('__'))return json(res,400,{error:'That name is not allowed. Try another.'});
    if(regLimited(ip))return json(res,429,{error:'Too many new profiles from this connection. Try again later.'});
    if(db.profiles[key])return json(res,409,{error:'That name is taken. Log in if it is yours.'});
    if(Object.keys(db.profiles).length>=MAX_PROFILES)return json(res,503,{error:'Sign-ups are full right now.'});
    const salt=crypto.randomBytes(16).toString('hex'),hash=(await hashPw(pw,salt)).toString('hex');
    if(db.profiles[key])return json(res,409,{error:'That name is taken. Log in if it is yours.'});
    const prof=db.profiles[key]={key,name:r.name,salt,hash,played:0,won:0,ach:{},elo:START,rated:0,last:null,created:Date.now()};
    const recovery=await giveCode(prof);persist();seen.set(key,Date.now());
    return json(res,200,{session:newSession(key),profile:pub(prof),online:online(),recovery});}
  if(p==='/api/login'){
    if(limited('auth',ip,20))return json(res,429,{error:'Too many tries. Wait a minute.'});
    const r=checkName(b.name);if(r.error)return json(res,400,r);
    const key=kf(r.name),now=Date.now();
    if(lockedOut(key,8,600000))return json(res,429,{error:'Too many wrong tries. Wait a few minutes.'});
    const prof=db.profiles[key];
    if(prof&&prof.banned&&await pwOk(prof,b.password))return json(res,403,{error:'This account is suspended.'});
    if(!await pwOk(prof,b.password)){failed(key,600000);return json(res,401,{error:'Wrong name or password.'});}
    fails.delete(key);seen.set(key,now);
    return json(res,200,{session:newSession(key),profile:pub(prof),online:online()});}
  if(p==='/api/recover'){
    if(limited('auth',ip,10))return json(res,429,{error:'Too many tries. Wait a minute.'});
    const r=checkName(b.name);if(r.error)return json(res,400,{error:'Wrong name or recovery code.'});
    const key=kf(r.name),fk='rec:'+key,prof=db.profiles[key];
    if(lockedOut(fk,5,3600000))return json(res,429,{error:'Too many wrong codes. Try again in an hour.'});
    const pp=pwProblem(b.password,r.name);if(pp)return json(res,400,{error:pp});
    if(!await codeOk(prof,b.code)){failed(fk,3600000);return json(res,401,{error:'Wrong name or recovery code.'});}
    fails.delete(fk);fails.delete(key);
    prof.salt=crypto.randomBytes(16).toString('hex');prof.hash=(await hashPw(b.password,prof.salt)).toString('hex');
    endSessions(key);const x=players.get(key);if(x)drop(x,'left the match.');
    const recovery=await giveCode(prof);persist();   /* a recovery code works once: this is the new one */
    return json(res,200,{recovery});}
  const prof=auth(b);
  if(!prof)return json(res,401,{error:'You are signed out. Log in again.'});
  const pl=players.get(prof.key);seen.set(prof.key,Date.now());prof.seenAt=Date.now();
  if(p==='/api/me')return json(res,200,{profile:pub(prof),online:online()});
  if(p==='/api/ping')return json(res,200,{online:online()});
  if(p==='/api/password'||p==='/api/recovery/new'){
    if(limited('auth',ip,10))return json(res,429,{error:'Too many tries. Wait a minute.'});
    if(lockedOut(prof.key,8,600000))return json(res,429,{error:'Too many wrong tries. Wait a few minutes.'});
    if(!await pwOk(prof,b.old)){failed(prof.key,600000);return json(res,401,{error:'Your current password is wrong.'});}
    fails.delete(prof.key);
    if(p==='/api/recovery/new')return json(res,200,{recovery:await giveCode(prof),profile:pub(prof)});
    const pp=pwProblem(b.password,prof.name);if(pp)return json(res,400,{error:pp});
    prof.salt=crypto.randomBytes(16).toString('hex');prof.hash=(await hashPw(b.password,prof.salt)).toString('hex');
    endSessions(prof.key,sh(b.session));persist();return json(res,200,{});}
  if(p==='/api/profile'){
    /* counters and achievements come from the page; ratings are only ever changed here, by finished online matches */
    const played=Math.floor(+b.played),won=Math.floor(+b.won);
    if(Number.isFinite(played)&&played>=0&&played<1e6)prof.played=Math.max(prof.played||0,played);
    if(Number.isFinite(won)&&won>=0)prof.won=Math.min(Math.max(prof.won||0,won),prof.played||0);
    if(b.ach&&typeof b.ach==='object'){prof.ach=prof.ach||{};let n=Object.keys(prof.ach).length;
      for(const[k,v]of Object.entries(b.ach)){if(!/^[a-z0-9_]{1,24}$/.test(k)||!Number.isFinite(+v)||k in prof.ach)continue;if(n>=40)break;prof.ach[k]=+v;n++;}}
    if(typeof b.cc==='string'){const c=b.cc.toUpperCase();if(c===''||CC.has(c))prof.cc=c;}
    persist();return json(res,200,{profile:pub(prof)});}
  if(p==='/api/logout'){delete db.sessions[sh(b.session)];persist();if(pl)drop(pl,'left the match.');return json(res,200,{});}
  if(p==='/api/join'){
    if(limited('join',ip,40))return json(res,429,{error:'Too many tries. Wait a minute.'});
    if(pl&&pl.game&&!pl.game.over)return json(res,200,{});            /* already in a match: the page reconnects to it */
    const mode=modeOk(b.mode)?String(b.mode):'5';
    if(pl){pl.game=null;dequeue(pl);dropRoom(pl);pl.mode=mode;queues[mode].push(pl);}
    else{if(players.size>=MAX_PLAYERS)return json(res,503,{error:'The server is full.'});
      const np={key:prof.key,name:prof.name,res:null,gone:Date.now(),game:null,mode};players.set(np.key,np);queues[mode].push(np);}
    return json(res,200,{});}
  if(p==='/api/room/create'){
    if(limited('room',ip,30))return json(res,429,{error:'Too many tries. Wait a minute.'});
    if(pl&&pl.game&&!pl.game.over)return json(res,400,{error:'Finish your match first.'});
    const mode=modeOk(b.mode)?String(b.mode):'5';
    if(rooms.size>=2000)return json(res,503,{error:'Too many rooms right now. Try again soon.'});
    let host=pl;
    if(host){host.game=null;dequeue(host);dropRoom(host);host.mode=mode;}
    else{if(players.size>=MAX_PLAYERS)return json(res,503,{error:'The server is full.'});
      host={key:prof.key,name:prof.name,res:null,gone:Date.now(),game:null,mode};players.set(host.key,host);}
    let code;do{code=Array.from(crypto.randomBytes(4),x=>ROOM_CH[x%ROOM_CH.length]).join('');}while(rooms.has(code));
    rooms.set(code,{code,host,mode,made:Date.now()});
    return json(res,200,{code,mode});}
  if(p==='/api/room/join'){
    if(limited('room',ip,30))return json(res,429,{error:'Too many tries. Wait a minute.'});
    const bad='That code did not work. Check it and try again.';
    const code=String(b.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8),r=rooms.get(code);
    if(!r||Date.now()-r.made>ROOM_MS)return json(res,400,{error:bad});
    const host=r.host;
    if(host.key===prof.key)return json(res,400,{error:'That is your own room code. Share it with a friend.'});
    if(players.get(host.key)!==host||(host.game&&!host.game.over)){rooms.delete(code);return json(res,400,{error:bad});}
    if(pl&&pl.game&&!pl.game.over)return json(res,400,{error:'Finish your match first.'});
    let guest=pl;
    if(guest){guest.game=null;dequeue(guest);dropRoom(guest);}
    else{if(players.size>=MAX_PLAYERS)return json(res,503,{error:'The server is full.'});
      guest={key:prof.key,name:prof.name,res:null,gone:Date.now(),game:null,mode:r.mode};players.set(guest.key,guest);}
    rooms.delete(code);dequeue(host);
    let a=host,c=guest;if(Math.random()<.5)[a,c]=[c,a];
    newGame(a,c,r.mode,true);return json(res,200,{});}
  if(p==='/api/room/cancel'){if(pl)dropRoom(pl);return json(res,200,{});}
  if(p==='/api/move'){if(!pl)return json(res,400,{error:'No match in progress.'});const error=move(pl,b.from,b.to);return json(res,error?400:200,error?{error}:{});}
  if(p==='/api/leave'){if(pl)drop(pl,'left the match.');return json(res,200,{});}
  if(p==='/api/rematch'){
    const g=pl&&pl.game;if(!g||!g.over||g.rm||g.gone)return json(res,400,{error:'A rematch is not available.'});
    const s=g.players[1]===pl?1:-1,o=g.players[-s];
    if(players.get(o.key)!==o||o.game!==g)return json(res,400,{error:'Your opponent has left.'});
    if(isBlocked(prof,db.profiles[o.key]))return json(res,400,{error:'A rematch is not available.'});
    g.rq[s]=true;
    if(g.rq[-s]){dequeue(pl);dequeue(o);const ng=newGame(g.players[-1],g.players[1],g.mode,g.priv,true);g.gone=true;return json(res,200,{started:ng.id});}
    push(g);return json(res,200,{});}
  if(p==='/api/emote'){
    if(limited('emo',ip,300))return json(res,429,{error:'Slow down.'});
    const g=pl&&pl.game;if(!g)return json(res,400,{error:'No match.'});
    const id=Math.floor(+b.id);if(!(id>=0&&id<EMOTES.length))return json(res,400,{error:'Bad request.'});
    const now=Date.now();if(now-(pl.lastEmote||0)<2500)return json(res,429,{error:'One moment.'});
    g.em=g.em||{};g.em[pl.key]=(g.em[pl.key]||0)+1;if(g.em[pl.key]>20)return json(res,429,{error:'That is enough chat for this match.'});
    pl.lastEmote=now;const s=g.players[1]===pl?1:-1,o=g.players[-s];
    const then=(id===CHAIN_LEAD&&Math.floor(+b.then)===CHAIN_TAIL)?CHAIN_TAIL:undefined;
    if(!isBlocked(prof,db.profiles[o.key]))send(o,{type:'emote',id,then,name:pl.name});
    return json(res,200,{});}
  if(p==='/api/block'||p==='/api/unblock'){
    const t=db.profiles[String(b.key||'')];if(!t||t.key===prof.key)return json(res,404,{error:'No such player.'});
    const bl=blocks(prof);
    if(p==='/api/unblock')cut(bl,t.key);
    else{if(!bl.includes(t.key)){if(bl.length>=200)return json(res,400,{error:'Your block list is full.'});bl.push(t.key);}
      const f=frOf(prof),g=frOf(t);for(const k of['f','i','o'])cut(f[k],t.key);for(const k of['f','i','o'])cut(g[k],prof.key);
      invites.delete(prof.key+'>'+t.key);invites.delete(t.key+'>'+prof.key);}
    persist();return json(res,200,{});}
  if(p==='/api/leaders'){
    const mode=modeOk(b.mode)?String(b.mode):'5',now=Date.now();
    lb[mode]=lb[mode]&&now-lb[mode].t<30000?lb[mode]:{t:now,rows:Object.values(db.profiles).filter(q=>!q.banned&&rat(q,mode).rated>=5).map(q=>({key:q.key,name:q.name,cc:q.cc||'',elo:rat(q,mode).elo,rated:rat(q,mode).rated})).sort((x,y)=>y.elo-x.elo||y.rated-x.rated)};
    const rows=lb[mode].rows,i=rows.findIndex(r=>r.key===prof.key);
    return json(res,200,{mode,top:rows.slice(0,25).map((r,k)=>({...r,rank:k+1})),me:i>=0?{rank:i+1,elo:rows[i].elo,rated:rows[i].rated}:{rank:0,elo:eloOf(prof,mode),rated:rat(prof,mode).rated},total:rows.length});}
  if(friendRoute(p,b,prof,ip,res)!==null)return;
  json(res,404,{error:'Not found.'});
}
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(req.method==='GET'&&url.pathname==='/'){res.writeHead(200,{...SEC,'content-type':'text/html; charset=utf-8','cache-control':'no-cache'});return res.end(PAGE);}
  if(req.method==='GET'&&ASSETS[url.pathname]){const A=ASSETS[url.pathname];res.writeHead(200,{...SEC,'content-type':A.type,'cache-control':url.pathname==='/sw.js'?'no-cache':'public, max-age=86400','cross-origin-resource-policy':'cross-origin','service-worker-allowed':'/'});return res.end(A.body);}
  if(req.method==='GET'&&url.pathname==='/healthz'){res.writeHead(200,{...SEC,'content-type':'text/plain'});return res.end('ok');}
  if(req.method==='GET'&&url.pathname==='/api/events'){
    const prof=auth({session:url.searchParams.get('session')}),p=prof&&players.get(prof.key);if(!p)return json(res,404,{error:'gone'});
    res.writeHead(200,{...SEC,'content-type':'text/event-stream','cache-control':'no-cache','x-accel-buffering':'no'});
    if(p.res)p.res.end();p.res=res;
    req.on('close',()=>{if(p.res===res){p.res=null;p.gone=Date.now();if(!p.game){if(players.get(p.key)===p)players.delete(p.key);dequeue(p);match();}}});
    if(p.game)push(p.game);else match();return;
  }
  if(req.method!=='POST')return json(res,404,{error:'Not found.'});
  /* only this site's own page may call the API, and only with JSON */
  const og=req.headers.origin;if(og){let h='';try{h=new URL(og).host;}catch{}if(h!==req.headers.host)return json(res,403,{error:'Not allowed.'});}
  if(!/^application\/json/i.test(req.headers['content-type']||''))return json(res,415,{error:'Bad request.'});
  let body='';req.on('data',d=>{body+=d;if(body.length>4000){req.destroy();}});
  req.on('end',()=>{
    let b;try{b=JSON.parse(body||'{}')||{};}catch{return json(res,400,{error:'Bad request.'});}
    route(url.pathname,b,req,res).catch(e=>{console.error(e);if(!res.headersSent)json(res,500,{error:'Something went wrong. Try again.'});});
  });
});
server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=60;
const visitors=new Map();
function hereNow(){const n=Date.now();let c=0;for(const[k,t]of visitors){if(n-t>45000)visitors.delete(k);else c++;}return c;}
/* demo: forget guests who have been gone for 30 minutes */
setInterval(()=>{const now=Date.now();for(const[k,pr]of Object.entries(db.profiles)){
  if(players.has(k))continue;if(now-(pr.seenAt||pr.created||0)>1800000){delete db.profiles[k];endSessions(k);}}},300000);
server.listen(process.env.PORT||3000,()=>console.log('Fuwwi is running on port '+server.address().port+'. Demo mode: guests only, nothing is saved.'));
