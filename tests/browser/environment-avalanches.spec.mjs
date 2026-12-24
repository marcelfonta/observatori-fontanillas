import {test,expect} from '@playwright/test';

for(const width of [390,1280])test(`allaus oficials a l'atles · ${width}`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/src/app.js'||url.hostname!=='127.0.0.1')return route.abort();
    return route.continue();
  });
  await page.goto('/?page=medi-ambient');
  await page.evaluate(async()=>{
    const section=document.getElementById('medi-ambient');
    document.body.replaceChildren(section);section.hidden=false;section.style.display='block';
    const module=await import('/src/features/environment.js');
    await module.initEnvironment();
  });
  await page.getByRole('button',{name:'Territori i clima'}).click();
  await page.getByRole('tab',{name:'Allaus · Pirineu'}).click();
  const panel=page.getByRole('tabpanel',{name:'Allaus · Pirineu'});
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('link',{name:'Consultar el butlletí vigent ↗'})).toHaveAttribute('href',/icgc\.cat\/ca\/Ambits-tematics\/Riscos-i-emergencies\/Allaus\/Butlleti/);
  await expect(panel).toContainText('no una dada ni un avís per a Sant Celoni');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
