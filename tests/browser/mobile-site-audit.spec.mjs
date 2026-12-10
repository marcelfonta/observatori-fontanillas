import {test,expect} from '@playwright/test';

const place={name:'Sant Celoni',latitude:41.69,longitude:2.49,country:'Espanya',admin1:'Catalunya'};

test.beforeEach(async({page})=>{
  page.on('pageerror',error=>console.error('MOBILE PAGE ERROR:',error.message));
  page.on('requestfailed',request=>{if(request.url().startsWith('http://127.0.0.1:8765/src/'))console.error('MOBILE SCRIPT FAILED:',request.url(),request.failure()?.errorText);});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.hostname==='geocoding-api.open-meteo.com')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({results:[place]})});
    return route.abort();
  });
});

test('cerca municipal: la lupa obre el camp, mostra resultats i permet seleccionar-los',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage();
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.hostname==='geocoding-api.open-meteo.com')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({results:[place]})});
    return route.abort();
  });
  await page.goto('/?page=inici');
  await page.evaluate(async()=>{const {initHeaderTools}=await import('/src/features/header-tools.js');initHeaderTools();});
  const trigger=page.locator('.header-place-trigger');
  await trigger.tap();
  await expect(page.locator('.header-place-search')).toHaveClass(/is-open/);
  await expect(page.locator('#header-place-query')).toBeFocused();
  await page.locator('#header-place-query').fill('Sant Celoni');
  await expect(page.locator('#header-place-suggestions [role="option"]')).toHaveCount(1);
  await expect(page.locator('#header-place-query')).toHaveAttribute('aria-expanded','true');
  await page.locator('#header-place-suggestions [role="option"]').tap();
  await expect(page).toHaveURL(/\/municipis\?municipi=Sant\+Celoni&lat=41\.69&lon=2\.49/);
  await context.close();
});

test('cerca municipal: Enter cerca directament i Escape tanca el camp',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?page=inici');
  await page.evaluate(async()=>{const {initHeaderTools}=await import('/src/features/header-tools.js');initHeaderTools();});
  await page.locator('.header-place-trigger').click();
  const input=page.locator('#header-place-query');
  await input.fill('Sant Celoni');
  await input.press('Escape');
  await expect(page.locator('.header-place-search')).not.toHaveClass(/is-open/);
  await page.locator('.header-place-trigger').click();
  await input.fill('Sant Celoni');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/municipis\?municipi=Sant\+Celoni&lat=41\.69&lon=2\.49/);
});

for(const width of [320,360,390,430]){
  test(`estructura mòbil a ${width} px`,async({page})=>{
    await page.setViewportSize({width,height:844});
    for(const route of ['inici','estacio','prediccio','avisos','radar','medi-ambient','meteo-ia']){
      await page.goto(`/?page=${route}`);
      await expect(page.locator('.site-header')).toBeVisible();
      await page.waitForTimeout(150);
      const layout=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(el=>{const rect=el.getBoundingClientRect();return rect.width>0&&rect.right>innerWidth+1&&getComputedStyle(el).position!=='fixed';}).slice(0,8).map(el=>el.tagName.toLowerCase()+'.'+el.className)}));
      expect(layout.scrollWidth,`${route}: ${layout.offenders.join(', ')}`).toBeLessThanOrEqual(width);
      if(await page.locator('body.has-portal-shell').count()){
        await expect(page.locator('.portal-mobile-nav')).toBeVisible();
        await expect(page.locator('.portal-menu-button')).toBeVisible();
      }
    }
  });
}

for(const width of [320,390]){
  test(`pàgina municipal a ${width} px`,async({page})=>{
    await page.setViewportSize({width,height:844});
    await page.goto('/municipis.html');
    await expect(page.locator('.municipality-search')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
