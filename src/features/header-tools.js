import { getLanguage, setLanguage, t, translateDocument } from '../core/i18n.js';
import { searchMunicipalities } from '../services/weather-api.js';

const escapeHtml=value=>String(value??'').replace(/[&<>"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]));

export function initHeaderTools(){
  const header=document.querySelector('.site-header');
  if(!header||header.querySelector('.header-tools'))return;

  const tools=document.createElement('div');
  tools.className='header-tools';
  tools.innerHTML=`<form class="header-place-search" role="search" autocomplete="off">
    <label class="sr-only" for="header-place-query">Cerca el teu municipi</label>
    <button class="header-place-trigger" type="button" aria-label="Cerca el teu municipi" aria-controls="header-place-query" data-i18n-label data-i18n-source-label="Cerca el teu municipi"><span aria-hidden="true">⌕</span></button>
    <input id="header-place-query" name="municipi" type="search" role="combobox" minlength="2" maxlength="80" placeholder="Cerca el teu municipi" aria-autocomplete="list" aria-controls="header-place-suggestions" aria-expanded="false" data-i18n-placeholder data-i18n-source-placeholder="Cerca el teu municipi" />
    <div id="header-place-suggestions" class="header-place-suggestions" role="listbox" hidden></div>
  </form>
  <label class="header-language"><span aria-hidden="true">◎</span><span class="sr-only">Idioma</span><select id="header-language-select" name="idioma" aria-label="Idioma" data-i18n-label data-i18n-source-label="Idioma"><option value="ca">CA</option><option value="es">ES</option><option value="en">EN</option><option value="fr">FR</option></select></label>`;
  const socialSlot=header.querySelector('.header-social-slot');
  header.insertBefore(tools,socialSlot||null);
  translateDocument(tools);

  const form=tools.querySelector('form');
  const input=tools.querySelector('input');
  const trigger=tools.querySelector('.header-place-trigger');
  const suggestions=tools.querySelector('.header-place-suggestions');
  const select=tools.querySelector('select');
  let candidates=[];
  let timer;
  let requestNumber=0;
  let activeIndex=-1;

  select.value=getLanguage();
  select.addEventListener('change',()=>{
    setLanguage(select.value);
    const url=new URL(window.location.href);
    url.searchParams.set('lang',select.value);
    window.history.replaceState({},'',url);
  });
  document.addEventListener('observatori:language-change',()=>{select.value=getLanguage();clearTimeout(timer);requestNumber++;render([]);form.classList.remove('is-loading');});

  const close=()=>{clearTimeout(timer);requestNumber++;candidates=[];if(form.contains(document.activeElement))document.activeElement.blur();form.classList.remove('is-loading','is-open');suggestions.hidden=true;activeIndex=-1;input.setAttribute('aria-expanded','false');};
  trigger.addEventListener('click',()=>{form.classList.add('is-open');input.focus();});
  const focusOption=index=>{
    const options=[...suggestions.querySelectorAll('[role="option"]')];
    if(!options.length)return;
    activeIndex=(index+options.length)%options.length;
    options.forEach((option,itemIndex)=>option.setAttribute('aria-selected',String(itemIndex===activeIndex)));
    options[activeIndex].focus();
  };
  const openPlace=place=>{
    if(!place)return;
    const url=new URL('/municipis',window.location.href);
    url.searchParams.set('municipi',place.name);
    url.searchParams.set('lat',place.latitude);
    url.searchParams.set('lon',place.longitude);
    url.searchParams.set('lang',getLanguage());
    window.location.assign(url.href);
  };
  const render=items=>{
    candidates=items.slice(0,8);
    suggestions.innerHTML=candidates.map((place,index)=>`<button type="button" role="option" data-place-index="${index}" aria-selected="false"><b>${escapeHtml(place.name)}</b><small>${escapeHtml([place.admin2||place.admin1,place.country].filter(Boolean).join(' · '))}</small></button>`).join('');
    suggestions.hidden=!candidates.length;
    input.setAttribute('aria-expanded',String(Boolean(candidates.length)));
  };
  const search=async()=>{
    clearTimeout(timer);
    const query=input.value.trim();
    const currentRequest=++requestNumber;
    if(query.length<2){render([]);return [];}
    form.classList.add('is-loading');
    try{
      const items=await searchMunicipalities(query,getLanguage());
      if(currentRequest===requestNumber){render(items);return items;}
    }catch{if(currentRequest===requestNumber)render([]);}
    finally{if(currentRequest===requestNumber)form.classList.remove('is-loading');}
    return [];
  };
  const submitSearch=async()=>{clearTimeout(timer);if(candidates[0])openPlace(candidates[0]);else openPlace((await search())?.[0]);};

  input.addEventListener('input',()=>{clearTimeout(timer);requestNumber++;render([]);form.classList.remove('is-loading');timer=setTimeout(search,260);});
  input.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'&&!suggestions.hidden){event.preventDefault();focusOption(0);}
    if(event.key==='Escape'){close();input.blur();trigger.focus();}
    if(event.key==='Enter'){event.preventDefault();submitSearch();}
  });
  suggestions.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'){event.preventDefault();focusOption(activeIndex+1);}
    if(event.key==='ArrowUp'){event.preventDefault();if(activeIndex<=0)input.focus();else focusOption(activeIndex-1);}
    if(event.key==='Escape'){close();input.blur();trigger.focus();}
  });
  suggestions.addEventListener('click',event=>openPlace(candidates[Number(event.target.closest('[data-place-index]')?.dataset.placeIndex)]));
  form.addEventListener('submit',event=>{event.preventDefault();submitSearch();});
  document.addEventListener('click',event=>{if(!form.contains(event.target))close();});
}
