/* Middle online server. No packages needed:  node server.js  */
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {checkName}=require('./names');
const E=new Function(fs.readFileSync(path.join(__dirname,'engine.js'),'utf8')+';return{startBoard,legalMoves,winnerAfter,STAR,MID}')();
const PAGE=fs.readFileSync(path.join(__dirname,'index.html'));
const MINUTES=5,GRACE=+process.env.GRACE_MS||30000,MAX_PLAYERS=500;
const players=new Map();let queue=[];const hits=new Map();
const SIDE={1:'Chalk','-1':'Clay'};

const send=(p,msg)=>{if(p.res)p.res.write('data: '+JSON.stringify(msg)+'\n\n');};
function clocks(g){const c={...g.clock};if(!g.over&&g.moves.length)c[g.turn]-=Date.now()-g.since;return c;}
function push(g){for(const s of[1,-1]){const p=g.players[s];send(p,{type:'game',id:g.id,side:s,names:{1:g.players[1].name,'-1':g.players[-1].name},moves:g.moves,turn:g.turn,clock:clocks(g),over:g.over});}}
function end(g,w,why){if(g.over)return;g.clock=clocks(g);g.over={w,why};push(g);}
function match(){
  while(queue.length>1){
    const pair=[queue.shift(),queue.shift()];if(Math.random()<.5)pair.reverse();
    const g={id:crypto.randomUUID(),players:{1:pair[0],'-1':pair[1]},board:E.startBoard(),turn:1,moves:[],seen:{},quiet:0,over:null,since:Date.now(),made:Date.now(),clock:{1:MINUTES*60000,'-1':MINUTES*60000}};
    g.seen[g.board.join()+1]=1;pair.forEach(p=>p.game=g);push(g);
  }
  queue.forEach(p=>send(p,{type:'waiting',online:players.size}));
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
  players.delete(p.token);queue=queue.filter(q=>q!==p);
  const g=p.game;if(g&&!g.over){const s=g.players[1]===p?1:-1;end(g,-s,p.name+' '+why);}
  if(p.res)p.res.end();match();
}
setInterval(()=>{const now=Date.now();
  for(const p of players.values()){
    if(!p.res&&now-p.gone>GRACE){drop(p,'disconnected.');continue;}
    const g=p.game;if(g&&!g.over){
      if(g.moves.length&&clocks(g)[g.turn]<=0)end(g,-g.turn,SIDE[g.turn]+' ran out of time.');
      else if(!g.moves.length&&now-g.made>60000)end(g,0,'No opening move was made.');}
    send(p,{type:'ping'});}
},1000).unref();
setInterval(()=>hits.clear(),60000).unref();

const json=(res,code,o)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(o));};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(req.method==='GET'&&url.pathname==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(PAGE);}
  if(req.method==='GET'&&url.pathname==='/api/events'){
    const p=players.get(url.searchParams.get('token'));if(!p)return json(res,404,{error:'gone'});
    res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','x-accel-buffering':'no'});
    if(p.res)p.res.end();p.res=res;
    req.on('close',()=>{if(p.res===res){p.res=null;p.gone=Date.now();if(!p.game){players.delete(p.token);queue=queue.filter(q=>q!==p);match();}}});
    if(p.game)push(p.game);else match();return;
  }
  if(req.method!=='POST')return json(res,404,{error:'Not found.'});
  let body='';req.on('data',d=>{body+=d;if(body.length>500)req.destroy();});
  req.on('end',()=>{
    let b;try{b=JSON.parse(body||'{}')||{};}catch{return json(res,400,{error:'Bad request.'});}
    if(url.pathname==='/api/join'){
      const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').pop().trim();
      hits.set(ip,(hits.get(ip)||0)+1);
      if(hits.get(ip)>20)return json(res,429,{error:'Too many tries. Wait a minute.'});
      if(players.size>=MAX_PLAYERS)return json(res,503,{error:'The server is full.'});
      const r=checkName(b.name);if(r.error)return json(res,400,r);
      if([...players.values()].some(p=>p.name.toLowerCase()===r.name.toLowerCase()))return json(res,409,{error:'Someone online already has that name.'});
      const p={token:crypto.randomUUID(),name:r.name,res:null,gone:Date.now(),game:null};
      players.set(p.token,p);queue.push(p);return json(res,200,{token:p.token,name:p.name});
    }
    const p=players.get(b.token);if(!p)return json(res,404,{error:'You are no longer connected.'});
    if(url.pathname==='/api/move'){const error=move(p,b.from,b.to);return json(res,error?400:200,error?{error}:{});}
    if(url.pathname==='/api/leave'){drop(p,'left the match.');return json(res,200,{});}
    json(res,404,{error:'Not found.'});
  });
});
server.listen(process.env.PORT||3000,()=>console.log('Middle is running on port '+server.address().port));
