import {test,expect} from '@playwright/test';

for(const width of [390,1280])test('Precipitació, neu i mostreig regional al Montseny a '+width+' px',async({page})=>{
  await page.setViewportSize({width,height:800});
  await page.route('https://api.open-meteo.com/**',route=>{
    const params=new URL(route.request().url()).searchParams;
    const h=params.get('start_hour'),next=new Date(Date.parse(h+'Z')+3600000).toISOString().slice(0,16);
    const row=(lat,lon,n)=>({latitude:lat,longitude:lon,hourly_units:{precipitation:'mm',snowfall:'cm'},
      hourly:{time:[h,next],precipitation:[n,null],snowfall:[null,n===4.2?1.6:0]}});
    const data=params.has('bounding_box')?[row(41.69,2.49,4.2)]:Array.from({length:9},()=>row(0,0,0));
    return route.fulfill({json:data});
  });
  await page.goto('/visor/montseny.html');
  await expect(page.locator('#status')).toContainText('1 de 768');
  await expect(page.locator('#reading')).toContainText('AROME HD 4,2 mm · Regional 0 mm');
  await page.selectOption('#field','snowfall');
  await expect(page.locator('#status')).toContainText('cap valor de neu nova');
  await expect(page.locator('#reading')).toContainText('AROME HD — · Regional —');
  await page.locator('#hour').focus();await page.keyboard.press('ArrowRight');
  await expect(page.locator('#reading')).toContainText('AROME HD 1,6 cm · Regional 0 cm');
  await page.keyboard.press('ArrowLeft');
  await page.selectOption('#field','precipitation');
  await page.selectOption('#resolution','regional');
  await expect(page.locator('#status')).toContainText('interpolació');
  await page.selectOption('#place','41.746,2.637');
  await expect(page.locator('#radar')).toHaveAttribute('href',/41.7460/);
  await page.locator('#hour').focus();await page.keyboard.press('ArrowRight');
  await expect(page.locator('#status')).toHaveText('Sense dades per a aquesta hora.');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
