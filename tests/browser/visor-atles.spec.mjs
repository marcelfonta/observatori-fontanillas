import { test, expect } from '@playwright/test';

for (const width of [390, 1280]) {
  test('Mapa animat, model i variable a '+width+' px', async ({page}) => {
    await page.setViewportSize({width,height:800});
    const first = Math.ceil(Date.now()/3600000)*3600000;
    const time = Array.from({length:26},(_,i)=>new Date(first+i*3600000).toISOString().slice(0,16));
    let requests=0;
    await page.route('https://api.open-meteo.com/**', async route=>{
      requests++;
      const url = new URL(route.request().url());
      const count = url.searchParams.get('latitude').split(',').length;
      const series = Array.from({length:time.length},(_,i)=>i+(url.pathname.endsWith('/gfs')?10:0));
      const hourly = {time,temperature_2m:series,precipitation:series.map((_,i)=>i===1?null:i===2?0:2.5),wind_speed_10m:series,cloud_cover:series};
      await route.fulfill({json:Array.from({length:count},()=>({hourly}))});
    });
    await page.goto('/visor/');
    if(width===390)await page.click('#panel-toggle');
    await expect(page.locator('#model')).toHaveValue('combined');
    await page.locator('#model').selectOption('native-compare');
    await expect(page.locator('#curtain')).toBeVisible();
    await expect(page.locator('#legend-title')).toHaveText('Temperatura a 2 m · °C');
    const city = page.locator('.city-label').filter({hasText:'Sant Celoni'}).locator('.city-temperature');
    await expect(city).toHaveText('0 °C');
    await page.selectOption('#left-model','GFS');
    await expect(page.locator('.curtain-labels span').first()).toHaveText('GFS');
    await expect(page.locator('#status')).toContainText('GFS i ARPEGE Europa');
    await page.selectOption('#right-model','GFS');
    await expect(page.locator('#left-model')).toHaveValue('ARPEGE Europa');
    await expect(page.locator('#status')).toContainText('ARPEGE Europa i GFS');
    await expect(city).toHaveText('10 °C');
    await page.selectOption('#left-model','AROME HD');
    await page.selectOption('#right-model','ARPEGE Europa');
    await expect(page.locator('#status')).toContainText('AROME HD i ARPEGE Europa');
    await expect(city).toHaveText('0 °C');
    await page.locator('#model').selectOption('combined');
    const points = page.locator('.sample');
    await expect(page.locator('#status')).toContainText('49/49');
    await expect(points.first()).toHaveText('0');
    await page.locator('#model').selectOption('agreement');
    await expect(points.first()).toHaveText('10');
    await page.locator('#model').selectOption('GFS');
    await expect(points.first()).toHaveText('10');
    await page.locator('#next').click();
    await expect(points.first()).toHaveText('11');
    await expect(city).toHaveText('11 °C');
    await page.getByRole('button',{name:'Pluja i neu',exact:true}).click();
    await expect(points.first()).toHaveText('—');
    await expect(city).toBeEmpty();
    await expect(page.locator('#status')).toContainText('0/49');
    await page.click('#next');
    await expect(city).toHaveText('0 mm');
    await expect(page.locator('#status')).toContainText('0 mm a totes les mostres disponibles');
    await page.click('#next');
    await expect(city).toHaveText('2,5 mm');
    await page.selectOption('#model','native-compare');
    await expect(city).toHaveText('2,5 mm');
    await expect(page.locator('#curtain')).toBeVisible();
    await page.getByRole('button',{name:'Vent',exact:true}).click();
    await expect(city).toHaveText('3 km/h');
    await page.getByRole('button',{name:'Núvols',exact:true}).click();
    await expect(city).toHaveText('3 %');
    await page.selectOption('#model','combined');
    await page.locator('#play').click();
    await expect.poll(()=>page.locator('#hour').inputValue()).not.toBe('3');
    await page.locator('#play').click();
    await expect(page.locator('#play')).toHaveAttribute('aria-pressed','false');
    expect(requests).toBe(8);
    expect(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight && document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

test('Un camp regional absent mostra la fallada i conserva l’hora en comparar',async({page})=>{
  await page.route('**/meteofrance/map?**',route=>route.fulfill({status:502,body:'Unavailable'}));
  await page.goto('/visor/');
  await page.locator('#model').selectOption('native-compare');
  await page.getByRole('button',{name:'Pluja i neu',exact:true}).click();
  await page.check('#original-image');
  await expect(page.locator('#status')).toContainText('Capa no disponible');
  await expect(page.locator('#retry')).toBeVisible();
  await page.locator('#next').click();
  await expect(page.locator('#hour')).toHaveValue('1');
  await page.locator('#model').selectOption('native-arpege');
  await expect(page.locator('#hour')).toHaveValue('1');
  await expect(page.locator('#status')).toContainText('Capa no disponible');
});

test('Cortina sincronitzada i canvi atòmic de fotograma',async({page})=>{
  let release;
  const delay=new Promise(resolve=>{release=resolve;});
  const seen=[];
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaHAAAAFEAMERbpc7AAAAAElFTkSuQmCC','base64');
  await page.route('**/meteofrance/map?**',async route=>{
    const params=new URL(route.request().url()).searchParams;
    seen.push([params.get('model'),params.get('time')]);
    if(seen.length>2)await delay;
    await route.fulfill({contentType:'image/png',body:png});
  });
  await page.goto('/visor/');
  await page.locator('#model').selectOption('native-compare');
  await page.getByRole('button',{name:'Pluja i neu',exact:true}).click();
  await page.check('#original-image');
  const curtain=page.locator('#curtain'),clock=page.locator('#frame-time');
  await expect(curtain).toBeVisible();
  const before=await clock.innerText();
  expect(seen.slice(0,2).map(item=>item[0]).sort()).toEqual(['arome','arpege']);
  expect(seen[0][1]).toBe(seen[1][1]);
  await page.locator('#divider').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#divider')).toHaveValue('51');
  await page.locator('#next').click();
  await expect(clock).toHaveText(before);
  release();
  await expect(clock).not.toHaveText(before);
  await page.locator('#model').selectOption('native-arome');
  await expect(curtain).toBeHidden();
});

test('Capes GFS segueixen el fotograma i respecten les dades absents', async ({page}) => {
  const first = Math.ceil(Date.now()/3600000)*3600000;
  const time = [0,1].map(h => new Date(first+h*3600000).toISOString().slice(0,16));
  await page.route('**/api.open-meteo.com/**',async route => {
    const params = new URL(route.request().url()).searchParams;
    const count = params.get('latitude').split(',').length;
    await route.fulfill({json:Array.from({length:count},(_,i)=>({hourly:{
      time,wind_speed_10m:[12,null],wind_direction_10m:[0,null],pressure_msl:[1001+i%7,null],
      temperature_2m:[15,16],precipitation:[0,0],cloud_cover:[40,35]
    }}))});
  });
  await page.goto('/visor/');
  await page.selectOption('#model','combined');
  await page.locator('.synoptic-tools summary').click();
  await page.check('#wind-arrows');
  await page.check('#isobars');
  await expect(page.locator('.wind-vector')).toHaveCount(49);
  await expect(page.locator('.wind-vector g').first()).toHaveAttribute('transform','rotate(180 18 18)');
  await expect(page.locator('.isobar')).toHaveCount(6);
  await expect(page.locator('.pressure-label').first()).toBeAttached();
  const flow=page.locator('.wind-flow').first();
  await expect(flow).toHaveCSS('animation-name','wind-travel');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(flow).toHaveCSS('animation-name','none');
  await page.click('#next');
  await expect(page.locator('.wind-vector')).toHaveCount(0);
  await expect(page.locator('.pressure-label')).toHaveCount(0);
  await expect(page.locator('#synoptic-status')).toContainText('Sense pressió');
});

test('El radar reprodueix només observacions i restaura el model i l’hora',async({page})=>{
  const start=Math.ceil(Date.now()/3600000)*3600000;
  const time=[0,1,2].map(i=>new Date(start+i*3600000).toISOString().slice(0,16));
  await page.route('https://api.open-meteo.com/**',async route=>{
    const n=new URL(route.request().url()).searchParams.get('latitude').split(',').length;
    await route.fulfill({json:Array.from({length:n},()=>({hourly:{time,temperature_2m:[8,9,10]}}))});
  });
  await page.route('**/public/weather-maps.json',route=>route.fulfill({json:{
    host:'https://tilecache.rainviewer.com',radar:{past:[{time:1700000000,path:'/v2/radar/1700000000'},{time:1700000600,path:'/v2/radar/1700000600'}],nowcast:[{time:1700001200,path:'/v2/radar/1700001200'}]}
  }}));
  await page.route('**/v2/radar/**',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaHAAAAFEAMERbpc7AAAAAElFTkSuQmCC','base64')}));
  await page.goto('/visor/');
  await expect(page.locator('#status')).toContainText('49/49');
  await page.click('#mode-models');
  await page.selectOption('#model','GFS');
  await page.click('#next');
  await page.click('#mode-radar');
  await expect(page.locator('#hour')).toHaveAttribute('max','26');
  await expect(page.locator('#hour')).toHaveValue('1');
  await expect(page.locator('.sample')).toHaveCount(0);
  await page.click('#next');
  await expect(page.locator('#hour')).toHaveValue('2');
  await expect(page.locator('#title')).toHaveText('Previsió de precipitació');
  await page.click('#prev');
  await expect(page.locator('#title')).toHaveText('Radar observat');
  await page.click('#prev');
  await expect(page.locator('#hour')).toHaveValue('0');
  await page.click('#mode-models');
  await expect(page.locator('#model')).toHaveValue('GFS');
  await expect(page.locator('#hour')).toHaveValue('1');
  await expect(page.locator('.sample').first()).toHaveText('9');
});

test('El floc es distingeix de la pluja i el punt conserva la coordenada del toc',async({page})=>{
  const start=Math.ceil(Date.now()/3600000)*3600000;
  const time=[0,1].map(i=>new Date(start+i*3600000).toISOString().slice(0,16));
  await page.route('https://api.open-meteo.com/**',async route=>{
    const params=new URL(route.request().url()).searchParams;
    expect(params.get('hourly')).toContain('snowfall');
    const n=params.get('latitude').split(',').length;
    await route.fulfill({json:Array.from({length:n},()=>({hourly:{time,precipitation:[2,2],snowfall:[1,0]}}))});
  });
  await page.goto('/visor/');
  await page.getByRole('button',{name:'Pluja i neu'}).click();
  await expect(page.locator('.phase-symbol').first()).toHaveText('❄');
  const map=page.locator('#map');
  const bounds=await map.boundingBox();
  const target={x:Math.round(bounds.width*.6),y:Math.round(bounds.height*.5)};
  await map.click({position:target});
  const pin=page.locator('.selected-location');
  await expect(pin).toBeVisible();
  await expect(page.locator('.leaflet-popup')).toContainText('Punt seleccionat');
  await expect(page.locator('.leaflet-popup')).toContainText('Neu prevista');
  await page.click('#next');
  await expect(page.locator('.phase-snow')).toHaveCount(0);
  await expect(page.locator('.phase-rain')).toHaveCount(49);
  await expect(page.locator('.leaflet-popup')).toContainText('Sense neu prevista');
  await page.locator('.leaflet-popup-close-button').click();
  await expect(pin).toHaveCount(0);
});

test('Malla AROME, meteograma al punt i passades verificades',async({page})=>{
  const start=Math.ceil(Date.now()/3600000)*3600000;
  const iso=ms=>new Date(ms).toISOString().slice(0,16);
  const times=Array.from({length:25},(_,i)=>iso(start+i*3600000));
  const hourly={time:times,temperature_2m:times.map(()=>12),wind_speed_10m:times.map(()=>5),precipitation:times.map((_,i)=>i===3?2:0),cloud_cover:times.map(()=>30)};
  let boxes=0,points=0;
  await page.route('https://api.open-meteo.com/**',async route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.has('bounding_box')){
      boxes++;
      const cells=Array.from({length:81},(_,i)=>({latitude:41.65+Math.floor(i/9)*.01,longitude:2.45+(i%9)*.01,hourly}));
      return route.fulfill({json:cells.reverse()});
    }
    const n=q.get('latitude').split(',').length;
    if(n===1)points++;
    return route.fulfill({json:n===1?{hourly}:Array.from({length:n},()=>({hourly}))});
  });
  await page.goto('/visor/?malla=arome&lat=41.69&lon=2.49');
  await expect(page.locator('#status')).toContainText('81/81 punts amb dades · 8/8');
  expect(boxes).toBe(1);
  await page.locator('.sample').nth(40).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Meteograma · 24 h'}).click();
  const panel=page.locator('#outlook');
  await expect(panel).toContainText('2 mm de mediana');
  await expect(panel.locator('tbody tr')).toHaveCount(24);
  await panel.locator('select[name=model]').selectOption('GFS');
  await expect(panel.locator('thead')).toContainText('GFS');
  expect(points).toBe(0);
  await expect(panel.locator('.location')).toContainText('mostra carregada del mapa');
  await panel.locator('form button').click();
  await page.locator('#map').click({position:{x:300,y:220}});
  await page.getByRole('button',{name:'Meteograma · 24 h'}).click();
  await expect.poll(()=>points).toBe(8);
  await expect(panel).toContainText('2 mm de mediana');
  await panel.locator('form button').click();
  const midnight=Date.parse(new Date().toISOString().slice(0,10)+'T00:00Z');
  const timestamps=[1,2,3].flatMap(d=>[6,12,24].flatMap(h=>Array.from({length:12},(_,i)=>(midnight+(h-d*24)*3600000)/1000-i*300)));
  await page.route('**/history?days=5&resolution=raw',route=>route.fulfill({json:timestamps.map(epoch=>({epoch,temperature:10,windSpeed:5,rainIncrement:0}))}));
  await page.route('https://single-runs-api.open-meteo.com/**',route=>{
    const params=new URL(route.request().url()).searchParams;
    expect(params.has('start_date') || params.has('end_date')).toBe(false);
    const run=Date.parse(params.get('run')+'Z');
    return route.fulfill({json:{hourly:{time:[6,12,24].map(h=>iso(run+h*3600000)),temperature_2m:[11,12,13],precipitation:[0,0,0],wind_speed_10m:[5,5,5]}}});
  });
  await page.click('#verify-station');
  const station=page.locator('#station-skill');
  await expect(station.locator('tbody tr').first()).toContainText('1 (n=3)');
  await station.locator('select').selectOption('24');
  await expect(station.locator('tbody tr').first()).toContainText('3 (n=3)');
});

for(const width of [390,1280]){
  test('Acumulats, discrepància i referència del model a '+width+' px',async({page})=>{
    await page.setViewportSize({width,height:800});
    const first=Math.ceil(Date.now()/3600000)*3600000;
    const time=Array.from({length:49},(_,i)=>new Date(first+(i-24)*3600000).toISOString().slice(0,16));
    await page.route('https://api.open-meteo.com/**',async route=>{
      const url=new URL(route.request().url()), n=url.searchParams.get('latitude')?.split(',').length||81;
      const gfs=url.pathname.endsWith('/gfs');
      const hourly={time,temperature_2m:time.map(()=>12),precipitation:time.map((_,i)=>i<24?1:i===(gfs?29:26)?2:0),
        snowfall:time.map(()=>0),wind_speed_10m:time.map(()=>12),wind_gusts_10m:time.map(()=>32),wind_direction_10m:time.map(()=>90),pressure_msl:time.map(()=>1012)};
      await route.fulfill({json:Array.from({length:n},()=>({hourly}))});
    });
    await page.goto('/visor/');
    if(width===390)await page.click('#panel-toggle');
    await expect(page.locator('#status')).toContainText('8/8');
    await page.click('[data-variable=rain]');
    await page.selectOption('#period','6');
    await expect(page.locator('.sample').first()).toHaveText('5');
    await page.selectOption('#hydro','snow');
    await expect(page.locator('#legend-title')).toContainText('cm / 6 h');
    await expect(page.locator('.sample').first()).toHaveText('0');
    await page.selectOption('#model','agreement');
    await page.selectOption('#discrepancy','timing');
    await expect(page.locator('.sample').first()).toHaveText('3');
    await page.selectOption('#discrepancy','footprint');
    await expect(page.locator('#footprint-key')).toContainText('Cap contorn');
    await page.selectOption('#model','ICON');
    await page.click('[data-variable=wind]');
    await page.selectOption('#wind-kind','gust');
    await expect(page.locator('.sample').first()).toHaveText('32');
    await page.click('.synoptic-tools summary');
    await expect(page.locator('#synoptic-source')).toHaveText('Referència ICON');
    await page.check('#wind-arrows');
    await expect(page.locator('.wind-vector')).toHaveCount(49);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

test('El zoom conserva hora i model, i l’estació compara la mateixa hora',async({page})=>{
  const now=Date.now(),target=Math.floor(now/3600000)*3600000,first=Math.ceil(now/3600000)*3600000;
  const time=Array.from({length:28},(_,i)=>new Date(first+(i-2)*3600000).toISOString().slice(0,16));
  const hourly={time,temperature_2m:time.map(()=>12)};
  await page.route('https://api.open-meteo.com/**',async route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.has('bounding_box'))return route.fulfill({json:[]});
    const lat=q.get('latitude').split(','),lon=q.get('longitude').split(',');
    return route.fulfill({json:lat.length===1?{hourly}:lat.map((v,i)=>({latitude:+v,longitude:+lon[i],hourly}))});
  });
  await page.route('**/history?days=1&resolution=raw',route=>route.fulfill({json:[{epoch:target/1000,temperature:14.5}]}));
  await page.goto('/visor/');
  await expect(page.locator('#status')).toContainText('8/8');
  await page.selectOption('#model','ICON');await page.click('#next');
  // Click the actual coordinates of the label on the Leaflet map.
  const city=page.locator('.city-label').filter({hasText:'Sant Celoni'});
  const box=await city.boundingBox();await page.mouse.click(box.x+2,box.y+8);
  await page.getByRole('button',{name:'Temperatura observada i prevista · Sant Celoni'}).click();
  await expect(page.locator('.leaflet-popup-content')).toContainText('14,5 °C | ICON');
  await expect(page.locator('.leaflet-popup-content')).toContainText('12 °C');
  await page.locator('.leaflet-popup-close-button').click();
  const activeUrl=page.url();
  for(let i=0;i<4;i++){
    await page.locator('.leaflet-control-zoom-in').click();
    await page.waitForTimeout(320);
  }
  await expect(page.locator('#status')).toContainText('81/81 punts');
  await expect(page.locator('#model')).toHaveValue('ICON');
  await expect(page.locator('#hour')).toHaveValue('1');
  expect(page.url()).toBe(activeUrl);
  await page.click('#center');await expect(page.locator('#status')).toContainText('49/49 punts');
});

test('Mapa compacte, escenari minoritari, pressió i ubicació compartida',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  const time=Array.from({length:52},(_,i)=>new Date(Math.ceil(Date.now()/3600000)*3600000+i*3600000).toISOString().slice(0,16));
  await page.route('https://api.open-meteo.com/**',route=>{
    const url=new URL(route.request().url()),n=url.searchParams.get('latitude')?.split(',').length||81;
    const hourly={time,temperature_2m:time.map(()=>12),precipitation:time.map(()=>url.pathname.endsWith('/gfs')?1:0),snowfall:time.map(()=>0),pressure_msl:time.map(()=>1017)};
    return route.fulfill({json:Array.from({length:n},()=>({hourly}))});
  });
  await page.goto('/visor/?variable=rain');
  await expect(page.locator('#status')).toContainText('8/8');
  expect((await page.locator('#map').boundingBox()).height).toBeGreaterThanOrEqual(416);
  await expect(page.locator('#status')).toContainText('Mediana de 0 mm');
  await expect(page.locator('.phase-symbol').first()).toHaveText('◇');
  await page.click('[data-variable=pressure]');
  await expect(page.locator('.sample').first()).toHaveText(/1[.]?017/);
  await page.locator('.sample').first().focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
  await expect(page.locator('.leaflet-popup-content')).toContainText('0 km');
  await page.keyboard.press('Escape');
  await page.goto('/visor/?model=GFS&variable=rain&centre=41.728,1.826&punt=41.728,1.826&zoom=9');
  await expect(page.locator('#model')).toHaveValue('GFS');await expect(page.locator('.selected-location')).toHaveCount(1);
});

test('Perfil vertical i segon model per a l’hora seleccionada',async({page})=>{
  const first=Math.ceil(Date.now()/3600000)*3600000;
  const time=Array.from({length:48},(_,i)=>new Date(first+i*3600000).toISOString().slice(0,16));
  await page.route('https://api.open-meteo.com/**',route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.get('hourly').includes('freezing_level_height'))return route.fulfill({json:{hourly:{time,surface_pressure:time.map(()=>950),temperature_1000hPa:time.map(()=>20),temperature_850hPa:time.map(()=>4),freezing_level_height:time.map((_,i)=>1800+i)}}});
    const n=q.get('latitude').split(',').length,hourly={time,temperature_2m:time.map(()=>10),precipitation:time.map(()=>0)};
    return route.fulfill({json:n===1?{hourly}:Array.from({length:n},()=>({hourly}))});
  });
  await page.goto('/visor/');await expect(page.locator('#status')).toContainText('8/8');
  await page.selectOption('#model','GFS');await page.click('#next');
  await page.locator('.sample').nth(24).focus();await page.keyboard.press('Enter');
  await page.click('.outlook-action');
  const dialog=page.locator('#outlook');await expect(dialog.locator('[name=model]')).toHaveValue('GFS');
  await dialog.locator('[name=second]').selectOption('ICON');await expect(dialog.locator('thead')).toContainText('ICON');
  await dialog.locator('[name=profile]').click();
  await expect(dialog.locator('.profile-values')).toContainText('1801 m');
  await expect(dialog.locator('.profile-values')).not.toContainText('1000 hPa');
});

test('Projecció geogràfica, avaria del mapa base i línia temporal accessible',async({page})=>{
  await page.route('**/*.tile.openstreetmap.org/**',route=>route.abort());
  const time=[new Date(Math.ceil(Date.now()/3600000)*3600000).toISOString().slice(0,16)];
  await page.route('https://api.open-meteo.com/**',route=>route.fulfill({json:Array.from({length:49},()=>({hourly:{time,temperature_2m:[12]}}))}));
  await page.goto('/visor/');await expect(page.locator('#base-status')).toBeVisible();await expect(page.locator('#status')).toContainText('49/49');
  await page.locator('.skip-time').focus();await page.keyboard.press('Enter');await expect(page.locator('#hour')).toBeFocused();
  const error=await page.evaluate(async()=>{
    const {project}=await import('/visor/regional.js');
    const src=document.createElement('canvas');src.width=1;src.height=500;
    const ctx=src.getContext('2d'),south=40.5,north=42.9,lat=41.7;
    ctx.fillStyle='white';ctx.fillRect(0,Math.floor((north-lat)/(north-south)*500),1,1);
    const image=new Image();image.src=project(src,[[south,0],[north,3.6]]);await image.decode();
    ctx.clearRect(0,0,1,500);ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,1,500).data,peak=Array.from({length:500},(_,i)=>i).find(i=>pixels[i*4+3]>0);
    const northY=L.CRS.EPSG3857.project(L.latLng(north,0)).y,southY=L.CRS.EPSG3857.project(L.latLng(south,0)).y,y=L.CRS.EPSG3857.project(L.latLng(lat,0)).y;
    return Math.abs(peak-(northY-y)/(northY-southY)*500);
  });
  expect(error).toBeLessThan(1.5);
});

test('Mesura de canvi de fotograma amb graella calenta en mòbil',async({page},info)=>{
  await page.setViewportSize({width:360,height:640});
  const first=Math.ceil(Date.now()/3600000)*3600000;
  const time=Array.from({length:25},(_,i)=>new Date(first+i*3600000).toISOString().slice(0,16));
  await page.route('https://api.open-meteo.com/**',route=>route.fulfill({json:Array.from({length:49},(_,p)=>({hourly:{time,temperature_2m:time.map((_,i)=>i+p/10)}}))}));
  await page.goto('/visor/');await expect(page.locator('#status')).toContainText('8/8');
  const metrics=await page.evaluate(async()=>{
    const slider=document.querySelector('#hour');
    async function render(i){
      const start=performance.now();slider.value=i;slider.dispatchEvent(new Event('input'));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return performance.now()-start;
    }
    for(let i=0;i<6;i++)await render(i);
    const values=[];for(let i=0;i<24;i++)values.push(await render(i%6));
    values.sort((a,b)=>a-b);
    return {n:values.length,p50_ms:Math.round(values[Math.ceil(values.length*.5)-1]),p95_ms:Math.round(values[Math.ceil(values.length*.95)-1])};
  });
  console.log('Fotogrames en mòbil emulat amb sis ràsters carregats',JSON.stringify(metrics));
  await info.attach('Temps de fotograma',{body:JSON.stringify(metrics),contentType:'application/json'});
});

test('Anàlisi recupera la cartografia quan falla el CDN principal',async({page})=>{
  await page.route('https://unpkg.com/leaflet@1.9.4/**',route=>route.abort());
  await page.goto('/visor/analisi.html');
  const models=page.locator('[data-visor-view=models]');
  await models.click();
  await expect(models).toHaveAttribute('aria-current','page');
  await expect(page.locator('#map .leaflet-control-zoom-in')).toBeVisible();
});

test('Un sol model limitat per quota permet explorar els altres',async({page})=>{
  let gfs=0;
  const time=[new Date(Math.ceil(Date.now()/3600000)*3600000).toISOString().slice(0,16)];
  await page.route('https://api.open-meteo.com/**',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/gfs')&&++gfs===1)return route.fulfill({status:429,headers:{'Retry-After':'2','Access-Control-Expose-Headers':'Retry-After'},json:{reason:'minute'}});
    return route.fulfill({json:Array.from({length:49},()=>({hourly:{time,temperature_2m:[12]}}))});
  });
  await page.goto('/visor/');
  await expect(page.locator('#status')).toContainText('49/49');
  await page.selectOption('#model','ICON');await expect(page.locator('.sample').first()).toHaveText('12');
  await expect(page.locator('#status')).toContainText('8/8');
  expect(gfs).toBe(2);
});

test('Congela una única emissió diària i conserva l’arxiu en tornar a obrir',async({page})=>{
  const base=Math.ceil(Date.now()/3600000)*3600000;
  const time=Array.from({length:28},(_,i)=>new Date(base+i*3600000).toISOString().slice(0,16));
  const hourly={time,temperature_2m:time.map(()=>12),precipitation:time.map(()=>0)};
  await page.route('https://api.open-meteo.com/**',route=>{
    const n=new URL(route.request().url()).searchParams.get('latitude').split(',').length;
    return route.fulfill({json:n===1?{hourly}:Array.from({length:n},()=>({hourly}))});
  });
  await page.route('**/history?days=*&resolution=raw',route=>route.fulfill({json:[{epoch:Math.floor(Date.now()/3600000)*3600,temperature:11,rainIncrement:0}]}));
  await page.route('https://single-runs-api.open-meteo.com/**',route=>route.fulfill({status:503,body:''}));
  await page.goto('/visor/');await page.click('#verify-station');
  const local=page.locator('.local-skill');await local.locator('summary').click();
  await local.getByRole('button').click();await expect(local.locator('output')).toContainText('Emissió desada · 8 sortides');
  await page.reload();await page.click('#verify-station');await local.locator('summary').click();
  await expect(local.locator('output')).toContainText('aquest navegador · 1');await local.getByRole('button').click();
  await expect(local.locator('output')).toContainText('ja està arxivada');
});
