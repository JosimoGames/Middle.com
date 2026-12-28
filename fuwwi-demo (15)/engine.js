/* Middle rules + computer player. Board is 49 cells, index = row*7+col, row 0 = row "1".
   Piece: 0 empty, +type = Light, -type = Dark. */
const PEBBLE=1,BULWARK=2,SKIPPER=3,SPIRE=4,WHEEL=5,STAR=6,MID=24,WIN=100000;
const ORTH=[[1,0],[-1,0],[0,1],[0,-1]],DIAG=[[1,1],[1,-1],[-1,1],[-1,-1]],ALL=ORTH.concat(DIAG);
const inB=(r,c)=>r>=0&&r<7&&c>=0&&c<7;
function startBoard(){const b=new Array(49).fill(0);
  const back=[SPIRE,WHEEL,SKIPPER,STAR,SKIPPER,WHEEL,SPIRE],front=[1,1,1,2,1,1,1];
  for(let c=0;c<7;c++){b[c]=back[c];b[7+c]=front[c];b[35+c]=-front[c];b[42+c]=-back[c];}return b;}
function pieceMoves(b,i,out){
  const p=b[i],s=Math.sign(p),t=Math.abs(p),r=(i/7)|0,c=i%7;
  const free=j=>b[j]===0||(Math.sign(b[j])!==s&&!(t===STAR&&Math.abs(b[j])===BULWARK));
  const slide=(dr,dc,max)=>{for(let k=1;k<=max;k++){const y=r+dr*k,x=c+dc*k;if(!inB(y,x))break;const j=y*7+x;
    if(free(j))out.push([i,j]);if(b[j]!==0)break;}};
  if(t===PEBBLE){slide(s,1,1);slide(s,-1,1);slide(-s,0,1);
    /* from any space beside the Middle it can hop straight over it to the space on the far side */
    const hr=3-r,hc=3-c;if(Math.max(Math.abs(hr),Math.abs(hc))===1){const y=3+hr,x=3+hc;if(inB(y,x)&&free(y*7+x))out.push([i,y*7+x]);}}  /* 1 diagonally forward, 1 straight back */
  else if(t===BULWARK){ORTH.forEach(d=>slide(d[0],d[1],2));}   /* 1 or 2 spaces up, down or sideways, or 1 diagonally, no jumping, can capture and enter the Middle. Only a Star cannot capture it */
  else if(t===SKIPPER){/* goes around: lands exactly 2 straight whatever is between, or steps 1 diagonally */
    ORTH.forEach(d=>{const y=r+d[0]*2,x=c+d[1]*2;if(inB(y,x)&&free(y*7+x))out.push([i,y*7+x]);});
    DIAG.forEach(d=>slide(d[0],d[1],1));}
  else if(t===SPIRE){ORTH.forEach(d=>slide(d[0],d[1],d[0]?6:1));
    /* on any corner of the board it can also jump exactly 2 spaces diagonally inward, over whatever is between */
    if((r===0||r===6)&&(c===0||c===6)){const y=r===0?2:4,x=c===0?2:4;if(free(y*7+x))out.push([i,y*7+x]);}}
  else if(t===WHEEL)DIAG.forEach(d=>slide(d[0],d[1],6));
  if(t===SPIRE||t===WHEEL){
    /* side step: a claimable enemy on a long line also opens the empty spaces flanking it */
    for(const[dr,dc]of t===SPIRE?[[1,0],[-1,0]]:DIAG){
      let y=r+dr,x=c+dc;while(inB(y,x)&&b[y*7+x]===0){y+=dr;x+=dc;}
      if(!inB(y,x)||b[y*7+x]*s>0)continue;
      for(const[sy,sx]of[[y+dc,x-dr],[y-dc,x+dr]]){const j=sy*7+sx;
        if(inB(sy,sx)&&b[j]===0&&!out.some(m=>m[0]===i&&m[1]===j))out.push([i,j]);}}
  }else if(t===STAR){
    for(const[dr,dc]of ALL){let k=1;while(inB(r+dr*k,c+dc*k)&&b[(r+dr*k)*7+c+dc*k]===0)k++;
      if(!inB(r+dr*k,c+dc*k))continue;const j=(r+dr*k)*7+c+dc*k;if(Math.sign(b[j])===s)continue;
      const rock=Math.abs(b[j])===BULWARK;
      if(!rock)out.push([i,j]);else if(k>1)out.push([i,(r+dr*(k-1))*7+c+dc*(k-1)]);}
    /* it can always step diagonally, and can step straight into the Middle from any neighbouring space */
    DIAG.forEach(d=>slide(d[0],d[1],1));
    if(i!==MID&&Math.max(Math.abs(r-3),Math.abs(c-3))===1&&free(MID))out.push([i,MID]);
    const seen=new Set();for(let k=out.length-1;k>=0;k--){if(out[k][0]!==i)continue;if(seen.has(out[k][1]))out.splice(k,1);else seen.add(out[k][1]);}}
}
function legalMoves(b,s){const out=[];for(let i=0;i<49;i++)if(b[i]*s>0)pieceMoves(b,i,out);return out;}
/* returns winning side if this move ends the match, else 0 */
function winnerAfter(b,to){const p=b[to];if(Math.abs(p)===STAR&&to===MID)return Math.sign(p);
  return b.indexOf(-6*Math.sign(p))<0?Math.sign(p):0;}
const VAL=[0,100,170,260,330,340,400];
function evaluate(b,s){let v=0;for(let i=0;i<49;i++){const p=b[i];if(!p)continue;const t=Math.abs(p),q=Math.sign(p),
  d=Math.max(Math.abs(((i/7)|0)-3),Math.abs(i%7-3));
  v+=q*(VAL[t]+(t===STAR?(3-d)*25:(3-d)*6));}return v*s;}
let deadline=0,nodes=0;
function search(b,s,depth,a,beta,ply){
  if((++nodes&1023)===0&&Date.now()>deadline)throw 'time';
  if(depth===0)return evaluate(b,s);
  const ms=legalMoves(b,s);if(!ms.length)return 0;
  const key=m=>b[m[1]]?(Math.abs(b[m[1]])===STAR?1e4:VAL[Math.abs(b[m[1]])]*10-Math.abs(b[m[0]])):(m[1]===MID&&Math.abs(b[m[0]])===STAR?2e4:0);
  ms.sort((x,y)=>key(y)-key(x));
  let best=-Infinity;
  for(const[f,t]of ms){const cap=b[t];b[t]=b[f];b[f]=0;
    let v;const w=winnerAfter(b,t);
    v=w?WIN-ply:-search(b,s*-1,depth-1,-beta,-a,ply+1);
    b[f]=b[t];b[t]=cap;
    if(v>best)best=v;if(v>a)a=v;if(a>=beta)break;}
  return best;}
function chooseMove(board,s,level,seen){
  const b=board.slice(),cfg=[{d:1,ms:200,noise:140},{d:3,ms:600,noise:25},{d:8,ms:1500,noise:4}][level];
  const ms=legalMoves(b,s);if(!ms.length)return null;
  let order=ms.map(m=>({m,v:0,n:Math.random()*cfg.noise}));
  deadline=Date.now()+cfg.ms;
  for(let d=1;d<=cfg.d;d++){const res=[];let top=-Infinity;
    try{for(const o of order){const[f,t]=o.m,w0=b.slice();let v;const cap=b[t];b[t]=b[f];b[f]=0;
        const w=winnerAfter(b,t);
        v=w?WIN:-search(b,s*-1,d-1,-Infinity,-(top-cfg.noise-30),1);
        b[f]=b[t];b[t]=cap;
        if(seen&&!w){const n=w0;n[t]=n[f];n[f]=0;if(seen[n.join()+(-s)]>=1)v-=40;}
        res.push({m:o.m,v,n:o.n});if(v>top)top=v;}}
    catch(e){if(e!=='time')throw e;for(let i=0;i<49;i++)b[i]=board[i];break;}
    order=res.sort((x,y)=>(y.v+y.n)-(x.v+x.n));
    if(Math.abs(order[0].v)>WIN-100)break;}
  return order[0].m;}
