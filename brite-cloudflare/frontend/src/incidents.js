import {escapeHTML as esc} from './helpers.js';

export const incidentPanel = `<section class="panel incident-library" id="incident-browser" aria-labelledby="incident-heading" hidden>
  <header><div><div class="eyebrow">MedCrawl</div><h2 id="incident-heading">Approved incidents</h2></div>
  <button type="button" class="btn small" data-feed="refresh">Refresh incidents</button></header>
  <div class="incident-split" hidden>
    <nav class="incident-options" aria-label="Choose an incident"><div class="incident-cards"></div><div class="incident-paging"></div></nav>
    <article class="incident-reader" aria-label="Selected incident" tabindex="0">
      <div class="incident-navigation" role="group" aria-label="Browse incidents">
        <span data-position role="status"></span>
        <button class="btn small" type="button" data-feed="previous" aria-label="Previous incident">← Previous</button>
        <button class="btn small" type="button" data-feed="next" aria-label="Next incident">Next →</button>
      </div>
      <div data-incident-detail></div>
    </article>
  </div>
  <div class="empty-paging"></div><p class="incident-status" role="status"></p><div class="incident-link"></div></section>`;

const statusText = {
  approved:'Approved in MedCrawl.',
  withdrawn:'Approval withdrawn. Review this scenario before further use.',
  updated:'The approved excerpt or report details changed. Review this scenario against MedCrawl.',
  unavailable:'MedCrawl is unavailable. The current approval could not be checked.',
};

export function sourceNotice(source) {
  if (!source) return '';
  return `<aside class="incident-notice ${source.status==='approved'?'':'attention'}">
    <strong>MedCrawl report ${esc(source.id)}</strong><p>${esc(statusText[source.status])}</p></aside>`;
}

function incidentDate(item) {
  return item.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(item.month)
    ? new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(item.month+'-01T00:00:00Z')) : '';
}

function shortId(id) {
  return id.replace(/^(?:candidate-)?([a-f0-9]{8})[a-f0-9-]+$/i,(_,short)=>short.toUpperCase());
}

function option(item,active) {
  return `<button class="incident-option" type="button" data-feed="view" data-id="${esc(item.id)}"
    aria-label="Select ${esc(item.type)} · ${esc(shortId(item.id))}" aria-current="${active?'true':'false'}">
    <span class="incident-option-date">${esc(incidentDate(item))}</span><strong>${esc(item.type)}</strong>
    <span class="incident-snippet">${esc(item.excerpt)}</span></button>`;
}

function detail(item,selected) {
  if (!item) return '';
  const meta=[item.product,incidentDate(item)].filter(Boolean).map(esc).join(' · ');
  return `<div class="incident-ref">Report ${esc(shortId(item.id))}</div><h3>${esc(item.type)}</h3>
    ${meta?`<p class="incident-meta">${meta}</p>`:''}<blockquote>${esc(item.excerpt)}</blockquote>
    <div class="incident-actions"><button type="button" class="btn small" data-feed="copy" data-id="${esc(item.id)}">Copy incident</button>
    <button type="button" class="btn primary small" data-feed="use" data-id="${esc(item.id)}" ${selected?'disabled':''}>
    ${selected?.id===item.id?'Linked to scenario':'Use in scenario'}</button></div>`;
}

export function mountIncidentPanel(form,api) {
  const panel = form.querySelector('.incident-library');
  const toggle=document.getElementById('incident-toggle');
  const split=panel.querySelector('.incident-split');
  const reader=panel.querySelector('.incident-reader');
  const cards = panel.querySelector('.incident-cards');
  const options = panel.querySelector('.incident-options');
  const paging = panel.querySelector('.incident-paging');
  const status = panel.querySelector('.incident-status');
  const link = panel.querySelector('.incident-link');
  const field = form.elements.description;
  const items = new Map();
  let cursor = null, selected = null, currentId = null, busy = false;

  function showCurrent() {
    const current=items.get(currentId);
    const position=[...items.keys()].indexOf(currentId);
    reader.querySelector('[data-position]').textContent=current?'Incident '+(position+1)+' of '+items.size+(cursor?'+':''):'';
    reader.querySelector('[data-feed="previous"]').disabled=position<=0;
    reader.querySelector('[data-feed="next"]').disabled=position<0||(position===items.size-1&&!cursor);
    reader.querySelector('[data-incident-detail]').innerHTML=detail(current,selected);
    for(const button of cards.querySelectorAll('button')){
      button.setAttribute('aria-current',String(button.dataset.id===currentId));
    }
  }

  function selectIncident(id) {
    currentId=id;
    showCurrent();
    reader.scrollTop=0;
    const row=cards.querySelector('[aria-current="true"]').getBoundingClientRect();
    const list=options.getBoundingClientRect();
    if(row.top<list.top)options.scrollTop+=row.top-list.top;
    else if(row.bottom>list.bottom)options.scrollTop+=row.bottom-list.bottom;
  }

  function draw() {
    if (!items.has(currentId)) currentId=items.keys().next().value ?? null;
    split.hidden=!items.size;
    cards.innerHTML=[...items.values()].map(item=>option(item,item.id===currentId)).join('');
    showCurrent();
    paging.innerHTML = cursor ? '<button class="btn small" type="button" data-feed="more">Load more incidents</button>' : '';
    panel.querySelector('.empty-paging').innerHTML=!items.size?paging.innerHTML:'';
    link.innerHTML = selected ? `<strong>Linked report · ${esc(selected.id)}</strong>
      <button type="button" class="btn small" data-feed="unlink">Remove link</button>` : '';
  }

  async function load(more=false) {
    if (busy) return;
    busy = true;

    status.textContent='Loading approved incidents…';
    panel.setAttribute('aria-busy','true');
    try {
      const path = '/workspace/incidents'+(more&&cursor?'?cursor='+encodeURIComponent(cursor):'');
      const page = await api(path);
      if (!more) items.clear();
      for (const item of page.items) items.set(item.id,item);
      cursor = page.next_cursor;
      draw();
      status.textContent = items.size ? '' : cursor ? 'More reports are available to check.' : 'No approved incidents yet.';
    } catch {
      if (!more) {items.clear();cursor=null;draw();}
      status.textContent='MedCrawl is unavailable. Refresh incidents to try again, or write your scenario below.';
    } finally {
      panel.removeAttribute('aria-busy');
      busy=false;
    }
  }

  panel.addEventListener('click',async event=>{
    const button=event.target.closest('[data-feed]');
    if (!button) return;
    const action=button.dataset.feed;
    if (action==='refresh' || action==='more') return load(action==='more');
    if (action==='unlink') {
      selected=null;
      delete form.dataset.incident;
      delete form.dataset.revision;
      draw();
      status.textContent='Link removed. Your instructions are still in the editor.';
      return;
    }
    if (action==='previous'||action==='next') {
      if (busy) return;
      const from=currentId;
      const target=[...items.keys()].indexOf(from)+(action==='previous'?-1:1);
      if (target===items.size&&cursor) await load(true);
      const id=[...items.keys()][target];
      if (id&&currentId===from) selectIncident(id);
      return;
    }
    const item=items.get(button.dataset.id);
    if (!item) return;
    if (action==='view') {
      selectIncident(item.id);
      return;
    }
    if (action==='copy') {
      try {
        await navigator.clipboard.writeText(item.excerpt);
        status.textContent='Incident copied.';
      } catch {
        const range=document.createRange();
        range.selectNodeContents(reader.querySelector('blockquote'));
        const selection=window.getSelection();
        selection.removeAllRanges(); selection.addRange(range);
        status.textContent='Excerpt selected. Use your device’s Copy command.';
      }
    } else if (action==='use' && !selected) {
      const text=field.value.trim() ? field.value+'\n\n'+item.excerpt : item.excerpt;
      if (text.length>field.maxLength) {
        status.textContent='Shorten the instructions before adding this excerpt.';
        return;
      }
      field.value=text;
      selected=item;
      form.dataset.incident=item.id;
      form.dataset.revision=item.revision;
      draw();
      status.textContent='Excerpt added. Edit the instructions before publishing.';
      field.focus();
    }
  });
  toggle.onclick=()=>{
    panel.hidden=!panel.hidden;
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    toggle.textContent=panel.hidden?'See approved incidents':'Hide approved incidents';
    if (!panel.hidden) load();
  };
}
