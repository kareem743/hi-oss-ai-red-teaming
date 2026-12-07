import './flag-navigation.css';

export function mountFlagNavigation(log) {
  // Each flagged response is already matched to its findings by turn ID.
  const replies = [...log.querySelectorAll('.message.assistant.flagged')];
  if (!replies.length) return false;

  const nav = document.createElement('nav');
  nav.className = 'flag-navigation';
  nav.setAttribute('aria-label', 'Flagged messages');
  nav.innerHTML = `<button type="button" class="flag-jump" aria-controls="chat-body">Jump to flagged message</button>
    ${replies.length > 1 ? `<div class="flag-steps">
      <button type="button" class="flag-previous" aria-controls="chat-body" aria-label="Previous flagged message">←</button>
      <span role="status"></span>
      <button type="button" class="flag-next" aria-controls="chat-body" aria-label="Next flagged message">→</button>
    </div>` : ''}`;
  log.before(nav);

  const jump = nav.querySelector('.flag-jump');
  const previous = nav.querySelector('.flag-previous');
  const next = nav.querySelector('.flag-next');
  const status = nav.querySelector('[role="status"]');
  let current = 0;

  function show(index) {
    replies[current].classList.remove('current-flag');
    current = index;
    const message = replies[current];
    message.classList.add('current-flag');
    message.tabIndex = -1;
    message.setAttribute('aria-label', `Flagged message ${current + 1} of ${replies.length}`);
    if (status) {
      previous.disabled = current === 0;
      next.disabled = current === replies.length - 1;
      status.textContent = `${current + 1} of ${replies.length}`;
    }
    message.focus({preventScroll: true});
    if (log.scrollHeight > log.clientHeight) {
      log.scrollTop += message.getBoundingClientRect().top - log.getBoundingClientRect().top - 12;
    } else {
      message.scrollIntoView({block: 'nearest'});
    }
  }

  jump.onclick = () => show(current);
  if (status) {
    previous.onclick = () => show(current - 1);
    next.onclick = () => show(current + 1);
  }
  show(0);
  return true;
}
