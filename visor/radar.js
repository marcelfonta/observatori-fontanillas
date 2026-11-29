// Only the provider's observed frames belong on the radar timeline.
export function radarHistory(map, onTileError) {
  let frames = [], layer, pending, request;
  function hide(){
    const old=pending;pending=null;old?.remove();
    layer?.remove();layer=null;
  }
  function clear() {
    request?.abort();
    hide();
    frames = [];
  }
  async function load() {
    clear();
    const current = new AbortController();
    request = current;
    const response = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      signal:AbortSignal.any([current.signal, AbortSignal.timeout(15000)])
    });
    if (!response.ok) throw new Error('Radar indisponible');
    const data = await response.json();
    current.signal.throwIfAborted();
    frames = (data.radar?.past || []).filter(f=>Number.isFinite(f.time) && /^\/v2\/radar\/[\w/-]+$/.test(f.path))
      .sort((a,b)=>a.time-b.time).map(f=>({...f,host:data.host}));
    if (!frames.length) throw new Error('Sense observacions');
    return frames.length;
  }
  function show(index,onReady) {
    const frame=frames[index];
    if(!frame)return;
    const old=pending;pending=null;old?.remove();
    const next=L.tileLayer(frame.host+frame.path+'/256/{z}/{x}/{y}/2/1_1.png',{
      opacity:0,maxNativeZoom:7,maxZoom:15,attribution:'Radar © RainViewer'
    });
    pending=next;
    next.on('tileerror',()=>{
      if(next===pending){pending=null;next.remove();onTileError();}
      else if(next===layer)onTileError();
    });
    next.once('load',()=>{
      if(next!==pending)return;
      pending=null;const previous=layer;layer=next;
      next.setOpacity(.82);previous?.remove();
      onReady(new Date(frame.time*1000));
    });
    next.addTo(map);
  }
  return {clear,load,show,hide,time:i=>frames[i]?.time*1000,
    latest:()=>frames.at(-1)?.time*1000,
    findTime:ms=>frames.findIndex(f=>f.time*1000===ms)};
}
