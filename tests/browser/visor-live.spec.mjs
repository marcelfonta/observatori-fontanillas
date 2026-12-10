import { test, expect } from '@playwright/test';

import { readFileSync } from 'node:fs';

function requestedPreview(){
  if(process.env.VISOR_PREVIEW_URL)return process.env.VISOR_PREVIEW_URL;
  if(process.env.GITHUB_EVENT_NAME!=='pull_request')return;
  const {pull_request:pr}=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  return pr?.body?.match(/^Previsualització per a la prova pública: (https:\/\/[a-z0-9-]+\.visor-fontanillas\.pages\.dev)\s*$/m)?.[1];
}
const preview=requestedPreview();
test('Comprovació pública del visor amb fonts reals', async ({page}, info) => {
  test.skip(!preview, 'Indica el desplegament amb VISOR_PREVIEW_URL');
  test.setTimeout(420000);
  const problems = [],nativeCells=new Map();
  page.on('response',async response=>{
    const url=new URL(response.url());
    if(!response.ok()||url.hostname!=='api.open-meteo.com'||url.searchParams.get('models')!=='meteofrance_arome_france_hd')return;
    const data=await response.json().catch(()=>null);
    if(Array.isArray(data))for(const cell of data)if(Number.isFinite(cell.latitude)&&Number.isFinite(cell.longitude))nativeCells.set(cell.latitude.toFixed(2)+','+cell.longitude.toFixed(2),cell.hourly);
  });
  page.on('pageerror', error => problems.push(error.message));
  page.on('requestfailed', request => {
    const {hostname,pathname}=new URL(request.url());
    if(hostname.endsWith('open-meteo.com'))console.log('Petició incompleta',hostname,pathname,request.failure()?.errorText);
  });
  page.on('response', async response => {
    if (response.status() >= 400) {
      const url = new URL(response.url());
      if (/open-meteo|rainviewer|workers\.dev/.test(url.hostname))
        console.log('Font', url.hostname, url.pathname, url.searchParams.get('models') || '', response.status(), (await response.json().catch(()=>null))?.reason || '');
    }
  });
  await page.setViewportSize({width:1280,height:800});
  const response = await page.goto(new URL('/?malla=arome&lat=41.69&lon=2.49', preview).href, {waitUntil:'domcontentloaded'});
  expect(response?.ok()).toBeTruthy();
  const status=page.locator('#status');
  await expect(status).toContainText(/81\/81|0\/81 punts amb dades · 0\/8 sortides$/, {timeout:165000});
  if(!(await status.innerText()).includes('81/81') && await page.locator('#retry').isVisible())await page.click('#retry');
  await expect(status).toContainText('81/81', {timeout:165000});
  await page.selectOption('#model','AROME HD');
  await expect(page.locator('#status')).toContainText('81/81', {timeout:165000});
  const iso=(await page.locator('#valid').getAttribute('datetime')).slice(0,16);
  const digits=new Intl.NumberFormat('ca-ES',{maximumFractionDigits:1});
  for(const [variable,source] of [['temperature','temperature_2m'],['rain','precipitation']]){
    await page.click('[data-variable='+variable+']');
    for(const [i,key] of [[0,'41.65,2.45'],[8,'41.65,2.53'],[40,'41.69,2.49'],[80,'41.73,2.53']]){
      await expect.poll(()=>nativeCells.has(key)).toBe(true);
      const row=nativeCells.get(key),value=row[source]?.[row.time.indexOf(iso)];
      expect(Number.isFinite(value),'Camp natiu AROME al punt '+key).toBe(true);
      await expect(page.locator('.sample').nth(i)).toHaveText(digits.format(value));
    }
  }
  await page.click('[data-variable=temperature]');
  await page.locator('.sample').nth(40).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Meteograma · 24 h'}).click();
  await expect(page.locator('#outlook section')).toContainText('mm de mediana',{timeout:30000});
  await info.attach('Meteograma real', {body:await page.screenshot(),contentType:'image/png'});
  await page.locator('#outlook form button').click();
  await page.setViewportSize({width:390,height:844});
  await page.click('#mode-radar');
  await expect(page.locator('#hour')).toHaveAttribute('max',/^(2[5-9]|[3-9]\d|\d{3})$/,{timeout:30000});
  await page.click('#next');
  await expect(page.locator('#title')).toHaveText('Previsió de precipitació');
  await page.click('#mode-consensus');
  await page.click('#panel-toggle');
  await page.click('#verify-station');
  await expect(page.locator('#station-skill tbody')).toContainText('(n=',{timeout:100000});
  for(const lead of ['12','24']){
    await page.selectOption('#station-skill select',lead);
    await expect(page.locator('#station-skill tbody')).toContainText('(n=');
  }
  console.log('Verificació a 24 h', await page.locator('#station-skill tbody').innerText());
  await info.attach('Verificació real en mòbil', {body:await page.screenshot(),contentType:'image/png'});
  await page.locator('#station-skill form button').click();
  await page.setViewportSize({width:1280,height:800});
  await page.locator('header a[href*="analisi"]').click();
  await expect(page.locator('[data-visor-view=models]')).toBeVisible();
  await expect(page).toHaveTitle(/Visor del territori/);
  await page.locator('[data-visor-view=models]').click();
  await expect(page.locator('[data-visor-view=models]')).toHaveAttribute('aria-current','page');
  expect(problems).toEqual([]);
});

test('Graella pública del Montseny i valor horari a Sant Celoni',async({page},info)=>{
  test.skip(!preview,'Cal una previsualització de Pages');
  test.setTimeout(360000);
  await page.setViewportSize({width:390,height:800});
  const source=page.waitForResponse(r=>r.ok() && new URL(r.url()).searchParams.has('bounding_box'),{timeout:140000}).then(r=>r.json()).catch(()=>null);
  const response=await page.goto(new URL('/montseny.html',preview).href,{waitUntil:'domcontentloaded'});
  expect(response?.ok()).toBeTruthy();
  await expect(page.locator('#status')).toContainText('768 de 768',{timeout:140000});
  const reading=page.locator('#reading'),both=/AROME HD [\d,]+ mm · Regional [\d,]+ mm/;
  await expect.poll(async()=>both.test(await reading.innerText()) || await page.locator('#retry').isVisible(),{timeout:120000}).toBe(true);
  if(!both.test(await reading.innerText()))await page.locator('#retry').click();
  await expect(reading).toHaveText(both,{timeout:110000});
  const cells=await source;
  const cell=cells?.find(row=>Math.round(row.latitude*100)===4169 && Math.round(row.longitude*100)===249);
  expect(cell).toBeTruthy();
  const valid=(await page.locator('#valid').getAttribute('datetime')).slice(0,16);
  const hour=cell.hourly.time.indexOf(valid),fmt=new Intl.NumberFormat('ca-ES',{maximumFractionDigits:2});
  expect(hour).toBeGreaterThanOrEqual(0);
  for(const [field,unit] of [['precipitation','mm'],['snowfall','cm']]){
    await page.selectOption('#field',field);
    const value=cell.hourly[field][hour];
    if(field==='precipitation')expect(Number.isFinite(value)).toBe(true);
    const expected=Number.isFinite(value)?fmt.format(value)+' '+unit:'—';
    await expect(page.locator('#reading')).toContainText('AROME HD '+expected+' · Regional');
    if(field==='snowfall' && cells.every(r=>!Number.isFinite(r.hourly.snowfall?.[r.hourly.time.indexOf(valid)]))){
      await expect(page.locator('#status')).toContainText('cap valor de neu nova');
    }
  }
  await info.attach('Montseny en mòbil',{body:await page.screenshot(),contentType:'image/png'});
});
