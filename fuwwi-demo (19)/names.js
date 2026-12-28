/* Player name filter. Runs on the server so it cannot be bypassed from the browser.
   Lists are base64 so the source is not full of slurs; edit them in decoded form. */
const dec=s=>Buffer.from(s,'base64').toString().split(',');
// blocked anywhere in the name
const ANY=dec('ZnVjayxzaGl0LGJpdGNoLGN1bnQsbmlnZyxuaWdhLGZhZ2dvdCxyZXRhcmQsd2hvcmUsc2x1dCxwZW5pcyx2YWdpbmEscG9ybixyYXBpc3QsaGl0bGVyLG5hemksa2lrZSxjaGluayx3ZXRiYWNrLHRyYW5ueSxkaWxkbyxwdXNzeSxhc3Nob2xlLGJhc3RhcmQsbW9sZXN0LGtpbGx5b3Vyc2VsZixqaXp6LGJsb3dqb2IsaGFuZGpvYixib25lcixib29iLHRpdHRpZXMsb3JnYXNtLGluY2VzdCxra2ssamloYWQsc3dhc3Rpa2EsYmVhbmVyLGR5a2UsZGlja2hlYWQsY29ja3N1Y2tlcixwZWRvcGhpbGUsd2Fua2Vy');
// blocked only as a whole word, so names like "Cassie" or "Essex" still work
const WORD=['ass','arse','sex','tit','tits','cum','fag','hoe','rape','anal','anus','nude','kys','spic','homo','piss','crap','damn','hell',
  ...dec('Y29vbixkaWNrLGNvY2sscGVkbyxoZWlsLGlzaXMsbHluY2gsdHdhdCx3YW5rLGdvb2ssZGlja3MsY29ja3MscGVkb3M=')];
const RESERVED=['admin','administrator','moderator','mod','system','computer','middle','official','staff','you','chalk','clay'];
const LEET={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','9':'g'};
const squash=s=>s.replace(/(.)\1+/g,'$1');
function checkName(raw){
  const name=String(raw||'').trim().replace(/\s+/g,' ');
  if(!/^[A-Za-z0-9 _-]{3,16}$/.test(name))return{error:'Use 3 to 16 letters, numbers, spaces, - or _.'};
  if((name.match(/\d/g)||[]).length>6)return{error:'Use fewer numbers, so no one can post a phone number.'};
  const low=name.toLowerCase(),leet=low.replace(/[0-9]/g,d=>LEET[d]||d);
  const flat=[low,leet].map(s=>s.replace(/[^a-z]/g,''));
  const words=[low,leet].flatMap(s=>s.split(/[^a-z]+/)).concat(flat);
  const bad=ANY.some(w=>flat.some(f=>f.includes(w)||(squash(w).length>3&&squash(f).includes(squash(w)))))||words.some(w=>WORD.includes(w));
  if(bad)return{error:'That name is not allowed. Try another.'};
  if(RESERVED.includes(flat[0]))return{error:'That name is reserved.'};
  return{name};
}
module.exports={checkName};
