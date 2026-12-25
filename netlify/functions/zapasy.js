// Docasna diagnostika: nahradit obsah netlify/functions/zapasy.js
exports.handler = async function(event) {
  const date = event.queryStringParameters?.date || '2026-12-20';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return {statusCode:400,body:'Neplatne datum'};
  try {
    const r = await fetch(`https://json.esports.cz/hokejcz/scoreboard/${date}.json`, {signal:AbortSignal.timeout(10000)});
    if (!r.ok) return {statusCode:r.status,body:JSON.stringify({error:'Zdroj vratil HTTP '+r.status})};
    const raw = await r.json();
    const found = [];
    const seen = new Set();
    function scan(x, depth=0) {
      if (!x || typeof x !== 'object' || depth>7 || seen.has(x) || found.length>=3) return;
      seen.add(x);
      if (Array.isArray(x)) {for(const item of x) scan(item,depth+1);return;}
      const keys=Object.keys(x);
      if (keys.some(k=>/score|skore|home|away|domaci|host|guest/i.test(k))) {
        const subset={};
        for(const k of keys.filter(k=>/score|skore|home|away|domaci|host|guest|status|team/i.test(k)).slice(0,25)) {
          const v=x[k]; subset[k]=(v && typeof v==='object') ? JSON.stringify(v).slice(0,200) : v;
        }
        if(Object.keys(subset).length) found.push(subset);
      }
      for(const v of Object.values(x)) scan(v,depth+1);
    }
    scan(raw);
    return {statusCode:200,headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify({date,rootKeys:Object.keys(raw),samples:found})};
  } catch(e) {return {statusCode:502,body:JSON.stringify({error:String(e.message)})};}
};
