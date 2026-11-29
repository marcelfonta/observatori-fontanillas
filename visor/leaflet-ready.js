// Use the same pinned release and integrity digests on both distribution hosts.
export async function leafletReady(){
  const base='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
  const primary=document.querySelector('link[href*="/leaflet.css"]');
  if(primary&&!primary.sheet){
    const alternate=primary.cloneNode();alternate.href=base+'leaflet.css';document.head.append(alternate);
  }
  if(window.L)return true;
  return new Promise(resolve=>{
    const fallback=document.createElement('script');
    fallback.src=base+'leaflet.js';fallback.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    fallback.crossOrigin='anonymous';
    fallback.onload=()=>resolve(Boolean(window.L));fallback.onerror=()=>resolve(Boolean(window.L));
    document.head.append(fallback);
  });
}
