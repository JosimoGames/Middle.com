/* Player name filter. Runs on the server so it cannot be bypassed from the browser.
   Lists are base64 so the source is not full of slurs; edit them in decoded form. */
const dec=s=>Buffer.from(s,'base64').toString().split(',');
// blocked anywhere in the name
const ANY=dec('ZnVjayxzaGl0LGJpdGNoLGN1bnQsbmlnZyxuaWdhLGZhZ2dvdCxyZXRhcmQsd2hvcmUsc2x1dCxwZW5pcyx2YWdpbmEscG9ybixyYXBpc3QsaGl0bGVyLG5hemksa2lrZSxjaGluayx3ZXRiYWNrLHRyYW5ueSxkaWxkbyxwdXNzeSxhc3Nob2xlLGJhc3RhcmQsbW9sZXN0LGtpbGx5b3Vyc2VsZixqaXp6LGJsb3dqb2IsaGFuZGpvYixib25lcixib29iLHRpdHRpZXMsb3JnYXNtLGluY2VzdCxra2ssamloYWQsc3dhc3Rpa2EsYmVhbmVyLGR5a2UsZGlja2hlYWQsY29ja3N1Y2tlcixwZWRvcGhpbGUsd2Fua2Vy')
  .concat(dec('ZmFnZXQsZmFnaXQsZmFnb3Qsa3VudCxmdWssZmNrLHBodWNrLHBodWssZnZjayxmdXEsYmlhdGNoLGJpb3RjaCxzaHl0LHdoaXRlcG93ZXIsd2hpdGVwcmlkZSxzaWVnaGVpbCxoZWlsaGl0bGVyLGhhaWxoaXRsZXIsaGFpbGhpdGxhLGhlaWxoaXRsYSxnYXNjaGFtYmVyLGhvbG9jYXVzdCxnZW5vY2lkZSxiaW5sYWRlbixyYXBlbWUsc2Nob29sc2hvb3Qsa25lZWdybyxrbmVlZ3JvdyxuZWVncm8sbmVncm8sZGFya2llLGJlYW5lcix0b3dlbGhlYWQscmFnaGVhZCxyZWRza2luLHNxdWF3LHRyYW5ueSxzaGVtYWxlLGhlc2hlLHJldHJkLGxpYnRhcmQsbW9uZ29sb2lkLGxlc2JvLGZ1ZGdlcGFja2VyLGtrayxrbGFuLGhpdGxhLGhpdGxyLGhpdGxhcixuYXp6aSxuYWF6aSxzc2hvbGUsYXNzaGF0LGR1bWJhc3MsZGlwc2hpdCxidWxsc2hpdCxob3JzZXNoaXQsY3Vtc2hvdCxqZXJrb2ZmLGphY2tvZmYsYmxvd21lLHN1Y2tteSxlYXRteSxteWRpY2ssbXljb2NrLGJpZ2RpY2ssc21hbGxkaWNr'));
// blocked only as a whole word, so names like "Cassie" or "Essex" still work
const WORD=['ass','arse','sex','tit','tits','cum','fag','hoe','rape','anal','anus','nude','kys','spic','homo','piss','crap','damn','hell','coon','paki','spaz','honky','neger','niger',
  ...dec('Y29vbixkaWNrLGNvY2sscGVkbyxoZWlsLGlzaXMsbHluY2gsdHdhdCx3YW5rLGdvb2ssZGlja3MsY29ja3MscGVkb3M=')];
// sound-alike spellings of the worst words. These look at the name with the letters run together, so "Knee-Grow" and "Hail Hitla" are caught.
const PATTERNS=[
  /n[eiy]gr[aeiouy]/,              // negro, nigro, kneegrow, knee-grow, neegro
  /n[eiy]g+(a|ah|ga|uh|uh|er|ur)(?![a-z])/,  // nigga, nigah, niger at the end of a word
  /(^|[^w])h[eiy]+tl[aeo]/,         // hitler, hitla, hitlar, heitler (not Whitley)
  /s[eiy]+g?h?[ae]+[iy]l/,          // sieg heil, sig hail
  /f[au]+[ck]+(?:ing|er|ed|s)?$/,   // fuk, fuc at the end
  /k[aeiu]+n+t$/,                   // kunt
  /p[hf][au]+[ck]/,                 // phuck
  /fag+[aeio]t/,                    // faget, fagit, fagot
  /ni[gq]{2}/,                      // niqqa
  /(sh|s)[iy]+t(?!a|e|o|u|i|y)/,    // shit, shyt
];
const RESERVED=['admin','administrator','moderator','mod','system','computer','middle','official','staff','you','chalk','clay'];
const LEET={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','9':'g'};
const squash=s=>s.replace(/(.)\1+/g,'$1');
// spelling tricks people use to dodge a filter
const phon=s=>s.replace(/ph/g,'f').replace(/ck/g,'k').replace(/kn/g,'n').replace(/(^|[^a])c(?=[aou])/g,'$1k').replace(/q/g,'g').replace(/v/g,'u').replace(/z/g,'s');
function checkName(raw){
  const name=String(raw||'').trim().replace(/\s+/g,' ');
  if(!/^[A-Za-z0-9 _-]{3,16}$/.test(name))return{error:'Use 3 to 16 letters, numbers, spaces, - or _.'};
  if((name.match(/\d/g)||[]).length>6)return{error:'Use fewer numbers, so no one can post a phone number.'};
  if(/1488/.test(name.replace(/\D/g,'')))return{error:'That name is not allowed. Try another.'};
  const low=name.toLowerCase(),leet=low.replace(/[0-9]/g,d=>LEET[d]||d);
  const flat=[low,leet].map(s=>s.replace(/[^a-z]/g,''));
  const forms=flat.flatMap(f=>[f,phon(f)]);
  const words=[low,leet].flatMap(s=>s.split(/[^a-z]+/)).concat(flat);
  const bad=ANY.some(w=>forms.some(f=>f.includes(w)||(squash(w).length>3&&squash(f).includes(squash(w)))))
    ||words.some(w=>WORD.includes(w))
    ||forms.some(f=>PATTERNS.some(p=>p.test(squash(f))||p.test(f)));
  if(bad)return{error:'That name is not allowed. Try another.'};
  if(RESERVED.includes(flat[0]))return{error:'That name is reserved.'};
  return{name};
}
module.exports={checkName};
