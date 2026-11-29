// Private to this browser. Read-only source data, with an exact grid/product key.
const cacheName='fontanillas-visor-grid-v1',ttl=12*60*1000,maxEntries=16;
let writes=Promise.resolve();
export async function cachedGrid(key){
  try{
    const cache=await caches.open(cacheName),response=await cache.match(key);
    if(!response)return null;
    const received=Number(response.headers.get('X-Received-At'));
    const age=Date.now()-received;
    if(!received||age<0||age>ttl)return null;
    const rows=await response.json();
    return {rows,received};
  }catch{return null;}
}
export function saveGrid(key,rows,received){
  writes=writes.then(async()=>{
    const cache=await caches.open(cacheName);
    const json=JSON.stringify(rows);
    if(json.length>2000000)return;
    const entries=await cache.keys();
    if(entries.length>=maxEntries)await cache.delete(entries[0]);
    await cache.put(key,new Response(json,{headers:{'Content-Type':'application/json','X-Received-At':String(received)}}));
  }).catch(()=>{});
}
