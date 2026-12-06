import {escapeHTML as esc} from './helpers.js';

export const incidentPanel = `<section class="panel incident-library" aria-labelledby="incident-heading">
  <header><div><div class="eyebrow">MedCrawl</div><h2 id="incident-heading">Approved incidents</h2></div>
  <button type="button" class="btn small" data-feed="refresh">Refresh incidents</button></header>
  <p class="muted">Excerpts appear here when a reviewer approves them for Red Teaming in MedCrawl.</p>
  <div class="incident-cards"></div><div class="incident-paging"></div>
  <p class="incident-status" role="status"></p><div class="incident-link"></div></section>`;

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

function card(item,selected) {
  const month = item.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(item.month)
    ? new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(item.month+'-01T00:00:00Z')) : '';
  const meta = [item.product,month].filter(Boolean).map(esc).join(' · ');
  return `<article class="incident-card"><div class="incident-meta"><h3>${esc(item.type)}</h3>
    <span>${meta}</span></div><blockquote>${esc(item.excerpt)}</blockquote>
    <div class="incident-actions"><button type="button" class="btn small" data-feed="copy" data-id="${esc(item.id)}">Copy incident</button>
    <button type="button" class="btn primary small" data-feed="use" data-id="${esc(item.id)}" ${selected?'disabled':''}>
    ${selected?.id===item.id?'Linked to scenario':'Use in scenario'}</button></div></article>`;
}

export function mountIncidentPanel(form,api) {
  const panel = form.querySelector('.incident-library');
  const cards = panel.querySelector('.incident-cards');
  const paging = panel.querySelector('.incident-paging');
  const status = panel.querySelector('.incident-status');
  const link = panel.querySelector('.incident-link');
  const field = form.elements.description;
  const items = new Map();
  let cursor = null, selected = null, busy = false;

  function draw() {
    cards.innerHTML = [...items.values()].map(item=>card(item,selected)).join('');
    paging.innerHTML = cursor ? '<button class="btn small" type="button" data-feed="more">Load more incidents</button>' : '';
    link.innerHTML = selected ? `<strong>Linked report · ${esc(selected.id)}</strong>
      <button type="button" class="btn small" data-feed="unlink">Remove link</button>` : '';
  }

  async function load(more=false) {
    if (busy) return;
    busy = true;
    if (!more) { items.clear(); cursor=null; draw(); }
    status.textContent='Loading approved incidents…';
    panel.setAttribute('aria-busy','true');
    try {
      const path = '/workspace/incidents'+(cursor?'?cursor='+encodeURIComponent(cursor):'');
      const page = await api(path);
      for (const item of page.items) items.set(item.id,item);
      cursor = page.next_cursor;
      draw();
      status.textContent = items.size ? '' : cursor ? 'More reports are available to check.' : 'No approved incidents yet.';
    } catch {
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
    const item=items.get(button.dataset.id);
    if (!item) return;
    if (action==='copy') {
      try {
        await navigator.clipboard.writeText(item.excerpt);
        status.textContent='Incident copied.';
      } catch {
        const range=document.createRange();
        range.selectNodeContents(button.closest('article').querySelector('blockquote'));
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
  load();
}
