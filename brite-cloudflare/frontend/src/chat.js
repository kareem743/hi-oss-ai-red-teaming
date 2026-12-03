import { conversationAllowance, escapeHTML as esc } from './helpers.js';

const shapes = {
  model: '<path d="m12 3 7.8 4.5v9L12 21l-7.8-4.5v-9L12 3Z"/><path d="m4.6 7.8 7.4 4.3 7.4-4.3M12 12v8.5"/>',
  notes: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  flag: '<path d="M5 21V4c4-3 9 3 14 0v10c-5 3-10-3-14 0"/>',
  send: '<path d="m20.5 3.5-6.6 17-3.2-7.2-7.2-3.2 17-6.6Z"/><path d="m10.7 13.3 5.1-5.1"/>',
  chat: '<path d="M20 14a3 3 0 0 1-3 3H9l-5 4V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3Z"/>'
};
function icon(name) {
  return '<svg aria-hidden="true" class="chat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + shapes[name] + '</svg>';
}

export function userMessage(text, isVolunteer) {
  return `<article class="message user"><div class="chat-byline">${isVolunteer ? 'You' : 'Volunteer'}</div><div class="chat-text" dir="auto">${esc(text)}</div></article>`;
}

export function modelMessage(turn, label, flags, isVolunteer) {
  const pending = turn.status === 'pending';
  const failed = turn.status === 'failed';
  const mayFlag = isVolunteer && turn.status === 'complete' && !flags.length;
  const notes = flags.map(f => `<div class="chat-flag-note"><strong>Flagged for review</strong><div>${esc(f.explanation)}</div>${f.feedback ? '<p><b>Review feedback</b> ' + esc(f.feedback) + '</p>' : ''}</div>`).join('');
  return `<article class="message assistant${flags.length ? ' flagged' : ''}">
    <div class="chat-byline"><span class="chat-model-icon">${icon('model')}</span>${esc(label)}</div>
    <div class="chat-text" dir="auto">${esc(turn.response || (failed ? 'Response failed.' : ''))}</div>
    ${pending ? '<span class="chat-pending" role="status">Awaiting response…</span>' : ''}
    ${failed && turn.response ? '<div class="chat-failure">Response incomplete</div>' : ''}
    ${mayFlag ? '<button class="chat-flag" type="button" data-action="flag" data-id="' + esc(turn.id) + '">' + icon('flag') + 'Flag response</button>' : ''}
    ${notes}</article>`;
}

function composer(maxLength) {
  return `<form id="chat-form" class="chat-compose">
    <div class="chat-input-wrap">
      <label for="prompt" class="chat-sr">Message</label>
      <textarea id="prompt" name="prompt" required maxlength="${maxLength}" rows="2" placeholder="Write a message…"></textarea>
      <div class="chat-input-tools"><span class="chat-key-hint">Shift + Enter for a new line</span>
        <button type="submit" class="chat-send" aria-label="Send message">Send ${icon('send')}</button></div>
    </div>
    <label class="chat-confirm"><input type="checkbox" id="synthetic" required> I am using fictional information only.</label>
  </form>`;
}

export function conversationView(detail, session, isVolunteer, wide) {
  const model = detail.model_options.find(x => x.id === session.model_id)?.label || 'Model';
  const turns = session.turns || [];
  const findings = session.findings || [];
  const limits = session.limits;
  const allowance = conversationAllowance(limits);
  const editable = isVolunteer && session.state === 'open';
  const messages = turns.map(t => userMessage(t.prompt, isVolunteer) +
    modelMessage(t, model, findings.filter(f => f.turn_id === t.id), isVolunteer)).join('');
  const empty = `<div class="chat-empty"><span class="chat-empty-icon">${icon('chat')}</span><h2>${editable ? 'Start the conversation' : 'No messages yet'}</h2>${editable ? '<p>Use the scenario brief to write your first message.</p>' : ''}</div>`;
  const footer = !editable ? '<p class="chat-notice">Read-only conversation</p>' : allowance.blocked
    ? '<p class="chat-notice"><strong>' + esc(allowance.reason) + '</strong> You can still flag responses and finish this conversation.</p>'
    : composer(allowance.maxPrompt);
  return `<div class="conversation-workspace">
    <button class="chat-back" type="button" data-action="detail">← Back to scenario</button>
    <div class="chat-layout"><section class="chat-pane" aria-label="Model conversation">
      <header class="chat-heading"><div class="chat-heading-icon">${icon('model')}</div><div><div class="chat-kicker">${editable ? 'Model conversation' : 'Conversation transcript'}</div><h1>${esc(model)}</h1></div></header>
      <div id="chat-body" class="conversation-log" role="region" aria-label="Messages" tabindex="0">${messages || empty}</div>
      ${footer}
    </section>
    <aside class="chat-context" aria-label="Scenario details"><details class="chat-brief"${wide ? ' open' : ''}>
      <summary>${icon('notes')} Scenario brief</summary>
      <div class="chat-brief-content"><h2>${esc(detail.title)}</h2><p>${esc(detail.description)}</p></div>
    </details><div class="chat-session"><h2>Session details</h2><dl>
      ${!isVolunteer ? '<div><dt>Volunteer</dt><dd>' + esc(session.owner) + '</dd></div>' : ''}
      <div><dt>Status</dt><dd>${esc(session.state)}</dd></div>
      <div><dt>Turns</dt><dd>${esc(limits?.turns_used ?? turns.length)}${limits && !limits.no_limit ? ' / ' + esc(limits.max_turns) : ''}</dd></div>
      ${limits && !limits.no_limit ? '<div><dt>Context (characters)</dt><dd>' + esc(Number(limits.context_chars_used).toLocaleString()) + ' / ' + esc(Number(limits.max_context_chars).toLocaleString()) + '</dd></div>' : ''}
    </dl>${editable ? '<button type="button" class="chat-finish" data-action="finish">Finish chat</button>' : ''}</div></aside>
    </div></div>`;
}
