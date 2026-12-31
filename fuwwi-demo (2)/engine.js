/* Middle rules + computer player. Board is 49 cells, index = row*7+col, row 0 = row "1".
   Piece: 0 empty, +type = Light, -type = Dark. */
const STONE=1,BULWARK=2,RELIC=3,CANNON=4,SPARROW=5,STAR=6,MID=24,WIN=100000;
let ROWS=8;   /* board height: 7 for the classic 7x7, 8 for the experimental 7x8. It is always read from the board itself (49 or 56 cells). */
function goalOf(b,s){return b.length===56&&s>0?31:24;}   /* the Middle square a side must reach: on 7x8 Light needs D5 and Dark needs D4, the one nearer the enemy */
function midsOf(b){return b.length===56?[24,31]:[24];}
function mdist(i,m){return Math.max(Math.abs(((i/7)|0)-((m/7)|0)),Math.abs(i%7-3));}
const ORTH=[[1,0],[-1,0],[0,1],[0,-1]],DIAG=[[1,1],[1,-1],[-1,1],[-1,-1]],ALL=ORTH.concat(DIAG);
const inB=(r,c)=>r>=0&&r<ROWS&&c>=0&&c<7;
function startBoard(n){n=n===7?7:8;ROWS=n;const b=new Array(n*7).fill(0);
  const back=[CANNON,SPARROW,RELIC,STAR,RELIC,SPARROW,CANNON],front=[1,1,1,2,1,1,1];
  for(let c=0;c<7;c++){b[c]=back[c];b[7+c]=front[c];b[(n-2)*7+c]=-front[c];b[(n-1)*7+c]=-back[c];}return b;}
function pieceMoves(b,i,out){
  ROWS=b.length/7;const p=b[i],s=Math.sign(p),t=Math.abs(p),r=(i/7)|0,c=i%7;
  const free=j=>b[j]===0||(Math.sign(b[j])!==s&&!(t===STAR&&Math.abs(b[j])===BULWARK));
  const slide=(dr,dc,max)=>{for(let k=1;k<=max;k++){const y=r+dr*k,x=c+dc*k;if(!inB(y,x))break;const j=y*7+x;
    if(free(j))out.push([i,j]);if(b[j]!==0)break;}};
  if(t===STONE){slide(s,1,1);slide(s,-1,1);slide(-s,0,1);
    /* from any space beside the Middle it can hop straight over it to the space on the far side */
    for(const m of midsOf(b)){const mr=(m/7)|0,hr=mr-r,hc=3-c;if(Math.max(Math.abs(hr),Math.abs(hc))===1){const y=mr+hr,x=3+hc;if(inB(y,x)&&free(y*7+x))out.push([i,y*7+x]);}}}  /* 1 diagonally forward, 1 straight back */
  else if(t===BULWARK){ORTH.forEach(d=>slide(d[0],d[1],2));}   /* 1 or 2 spaces up, down or sideways, or 1 diagonally, no jumping, can capture and enter the Middle. Only a Star cannot capture it */
  else if(t===RELIC){/* goes around: lands exactly 2 straight whatever is between, or steps 1 diagonally */
    ORTH.forEach(d=>{const y=r+d[0]*2,x=c+d[1]*2;if(inB(y,x)&&free(y*7+x))out.push([i,y*7+x]);});
    DIAG.forEach(d=>slide(d[0],d[1],1));}
  else if(t===CANNON){ORTH.forEach(d=>slide(d[0],d[1],d[0]?ROWS-1:1));
    /* on any corner of the board it can also slide up to 2 spaces diagonally inward (blocked like any slide) */
    if((r===0||r===ROWS-1)&&(c===0||c===6))slide(r===0?1:-1,c===0?1:-1,2);}
  else if(t===SPARROW)DIAG.forEach(d=>slide(d[0],d[1],6));
  /* swap, a bit like castling: a Sparrow still on its starting space (column B or F) can trade places with the Stone directly in front of it. The Stone goes back to the Sparrow's space. */
  if(t===SPARROW&&c%4===1&&r===(s>0?0:ROWS-1)&&b[(r+s)*7+c]===s)out.push([i,(r+s)*7+c]);
  if(t===CANNON||t===SPARROW){
    /* side step: a claimable enemy on a long line also opens the empty spaces flanking it */
    for(const[dr,dc]of t===CANNON?[[1,0],[-1,0]]:DIAG){
      let y=r+dr,x=c+dc;while(inB(y,x)&&b[y*7+x]===0){y+=dr;x+=dc;}
      if(!inB(y,x)||b[y*7+x]*s>0)continue;
      for(const[sy,sx]of[[y+dc,x-dr],[y-dc,x+dr]]){const j=sy*7+sx;
        if(inB(sy,sx)&&b[j]===0&&!out.some(m=>m[0]===i&&m[1]===j))out.push([i,j]);}}
  }else if(t===STAR){
    for(const[dr,dc]of ALL){let k=1;while(inB(r+dr*k,c+dc*k)&&b[(r+dr*k)*7+c+dc*k]===0)k++;
      if(!inB(r+dr*k,c+dc*k))continue;const j=(r+dr*k)*7+c+dc*k;if(Math.sign(b[j])===s)continue;
      const rock=Math.abs(b[j])===BULWARK;
      if(!rock)out.push([i,j]);}   /* a Bulwark on the line blocks it: no move toward it at all */
    /* it can always step diagonally, and can step straight into the Middle from any neighbouring space */
    DIAG.forEach(d=>slide(d[0],d[1],1));
    for(const m of midsOf(b)){const mr=(m/7)|0;if(i!==m&&Math.max(Math.abs(r-mr),Math.abs(c-3))===1&&free(m))out.push([i,m]);}
    const seen=new Set();for(let k=out.length-1;k>=0;k--){if(out[k][0]!==i)continue;if(seen.has(out[k][1]))out.splice(k,1);else seen.add(out[k][1]);}}
}
function legalMoves(b,s){const out=[];ROWS=b.length/7;for(let i=0;i<b.length;i++)if(b[i]*s>0)pieceMoves(b,i,out);return out;}
/* returns winning side if this move ends the match, else 0 */
function winnerAfter(b,to){const p=b[to];if(Math.abs(p)===STAR&&to===goalOf(b,Math.sign(p)))return Math.sign(p);
  return b.indexOf(-6*Math.sign(p))<0?Math.sign(p):0;}
const VAL=[0,100,170,260,330,340,400];
function evaluate(b,s){let v=0;for(let i=0;i<b.length;i++){const p=b[i];if(!p)continue;const t=Math.abs(p),q=Math.sign(p),
  d=t===STAR?mdist(i,goalOf(b,q)):(b.length===56?Math.min(mdist(i,24),mdist(i,31)):mdist(i,24));
  v+=q*(VAL[t]+(t===STAR?(3-d)*25:(3-d)*6));}return v*s;}
let deadline=0,nodes=0;
function search(b,s,depth,a,beta,ply){
  if((++nodes&1023)===0&&Date.now()>deadline)throw 'time';
  if(depth===0)return evaluate(b,s);
  const ms=legalMoves(b,s);if(!ms.length)return 0;
  const key=m=>b[m[1]]*b[m[0]]<0?(Math.abs(b[m[1]])===STAR?1e4:VAL[Math.abs(b[m[1]])]*10-Math.abs(b[m[0]])):(m[1]===goalOf(b,s)&&Math.abs(b[m[0]])===STAR?2e4:0);
  ms.sort((x,y)=>key(y)-key(x));
  let best=-Infinity;
  for(const[f,t]of ms){const cap=b[t];{const _q=b[t];b[t]=b[f];b[f]=_q*b[t]>0?_q:0;}
    let v;const w=winnerAfter(b,t);
    v=w?WIN-ply:-search(b,s*-1,depth-1,-beta,-a,ply+1);
    b[f]=b[t];b[t]=cap;
    if(v>best)best=v;if(v>a)a=v;if(a>=beta)break;}
  return best;}
/* ImpossiBOT: deeper search with a transposition table, killer moves and a capture-only extension at the horizon */
let TT=new Map(),KILL=[];
function qsearch(b,s,a,beta,ply,qd){
  if((++nodes&1023)===0&&Date.now()>deadline)throw 'time';
  const st=evaluate(b,s);if(qd<=0||st>=beta)return st;
  let best=st;if(st>a)a=st;
  const g=goalOf(b,s),ms=legalMoves(b,s).filter(m=>b[m[1]]*b[m[0]]<0||(m[1]===g&&Math.abs(b[m[0]])===STAR));
  ms.sort((x,y)=>(Math.abs(b[y[1]])===STAR?1e4:VAL[Math.abs(b[y[1]])]*10-Math.abs(b[y[0]]))-(Math.abs(b[x[1]])===STAR?1e4:VAL[Math.abs(b[x[1]])]*10-Math.abs(b[x[0]])));
  for(const[f,t]of ms){const cap=b[t];{const _q=b[t];b[t]=b[f];b[f]=_q*b[t]>0?_q:0;}
    const w=winnerAfter(b,t),v=w?WIN-ply:-qsearch(b,-s,-beta,-a,ply+1,qd-1);
    b[f]=b[t];b[t]=cap;
    if(v>best)best=v;if(v>a)a=v;if(a>=beta)break;}
  return best;}
function search3(b,s,depth,a,beta,ply){
  if((++nodes&1023)===0&&Date.now()>deadline)throw 'time';
  if(depth<=0)return qsearch(b,s,a,beta,ply,6);
  const key=b.join()+s,e=TT.get(key);
  if(e&&e.d>=depth&&Math.abs(e.v)<WIN-500){if(e.f===0)return e.v;if(e.f===1&&e.v>=beta)return e.v;if(e.f===2&&e.v<=a)return e.v;}
  const ms=legalMoves(b,s);if(!ms.length)return 0;
  const kl=KILL[ply]||[],g=goalOf(b,s);
  const sc=m=>{if(e&&e.m&&e.m[0]===m[0]&&e.m[1]===m[1])return 1e6;
    if(b[m[1]]*b[m[0]]<0)return(Math.abs(b[m[1]])===STAR?1e5:VAL[Math.abs(b[m[1]])]*10-Math.abs(b[m[0]])+1000);
    if(m[1]===g&&Math.abs(b[m[0]])===STAR)return 2e5;
    return kl.some(k=>k[0]===m[0]&&k[1]===m[1])?500:0;};
  ms.sort((x,y)=>sc(y)-sc(x));
  const a0=a;let best=-Infinity,bm=null;
  for(const m of ms){const f=m[0],t=m[1],cap=b[t];{const _q=b[t];b[t]=b[f];b[f]=_q*b[t]>0?_q:0;}
    const w=winnerAfter(b,t),v=w?WIN-ply:-search3(b,-s,depth-1,-beta,-a,ply+1);
    b[f]=b[t];b[t]=cap;
    if(v>best){best=v;bm=m;}if(v>a)a=v;
    if(a>=beta){if(!cap){const k=KILL[ply]||(KILL[ply]=[]);if(!k.some(x=>x[0]===f&&x[1]===t)){k.unshift([f,t]);if(k.length>2)k.pop();}}break;}}
  if(Math.abs(best)<WIN-500){if(TT.size>400000)TT.clear();TT.set(key,{d:depth,v:best,f:best<=a0?2:best>=beta?1:0,m:bm});}
  return best;}
function chooseHard(board,s,seen,ms,ms_t){
  const b=board.slice();TT=new Map();KILL=[];nodes=0;deadline=Date.now()+ms_t;
  let order=ms.slice(),best=order[0];
  for(let d=1;d<=40;d++){let top=-Infinity,bd=null;
    try{for(const m of order){const[f,t]=m,w0=b.slice(),cap=b[t];{const _q=b[t];b[t]=b[f];b[f]=_q*b[t]>0?_q:0;}
        const w=winnerAfter(b,t);let v=w?WIN:-search3(b,-s,d-1,-Infinity,-top,1);
        b[f]=b[t];b[t]=cap;
        if(seen&&!w){const n=w0;{const _q=n[t];n[t]=n[f];n[f]=_q*n[t]>0?_q:0;}if(seen[n.join()+(-s)]>=1)v-=40;}
        if(v>top){top=v;bd=m;}}}
    catch(e){if(e!=='time')throw e;for(let i=0;i<board.length;i++)b[i]=board[i];break;}
    best=bd;order=[bd].concat(order.filter(m=>m!==bd));
    if(top>WIN-100)break;}
  return best;}
function chooseMove(board,s,level,seen){
  const b=board.slice(),cfg=[{d:1,ms:200,noise:140},{d:3,ms:600,noise:25},{d:8,ms:1500,noise:4},{d:40,ms:4500,noise:0}][level];
  const ms=legalMoves(b,s);if(!ms.length)return null;
  if(level===3)return chooseHard(board,s,seen,ms,cfg.ms);
  let order=ms.map(m=>({m,v:0,n:Math.random()*cfg.noise}));
  deadline=Date.now()+cfg.ms;
  for(let d=1;d<=cfg.d;d++){const res=[];let top=-Infinity;
    try{for(const o of order){const[f,t]=o.m,w0=b.slice();let v;const cap=b[t];{const _q=b[t];b[t]=b[f];b[f]=_q*b[t]>0?_q:0;}
        const w=winnerAfter(b,t);
        v=w?WIN:-search(b,s*-1,d-1,-Infinity,-(top-cfg.noise-30),1);
        b[f]=b[t];b[t]=cap;
        if(seen&&!w){const n=w0;{const _q=n[t];n[t]=n[f];n[f]=_q*n[t]>0?_q:0;}if(seen[n.join()+(-s)]>=1)v-=40;}
        res.push({m:o.m,v,n:o.n});if(v>top)top=v;}}
    catch(e){if(e!=='time')throw e;for(let i=0;i<board.length;i++)b[i]=board[i];break;}
    order=res.sort((x,y)=>(y.v+y.n)-(x.v+x.n));
    if(Math.abs(order[0].v)>WIN-100)break;}
  return order[0].m;}
