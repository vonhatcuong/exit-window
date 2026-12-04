/** One-sentence explanations for the model's vocabulary, shown inline next to labels. */
export const TERMS = {
  p10: {
    label: 'What is P10?',
    text: 'The 10th percentile of capacity across all sampled windows: 9 out of 10 past windows had at least this much volume budget. It is a stressed estimate, not the average.',
  },
  participation: {
    label: 'What is participation?',
    text: 'The share of a pool’s traded volume you assume your own selling can take without moving the price. 5% means your sells make up one twentieth of each hour’s volume.',
  },
  outage: {
    label: 'What is the outage scenario?',
    text: 'A stress test where the busiest tracked pool goes offline. Capacity is recomputed from the remaining pools over the same hours.',
  },
  'quote-gap': {
    label: 'What is the quote gap?',
    text: 'How far a live Jupiter quote lands from the reference mark or the reference order. A negative gap means you would receive less USDC than the mark implies.',
  },
};

let counter = 0;

/** Turns every `[data-term]` placeholder under `root` into an accessible help toggle with a tooltip. */
export function attachTerms(root = document) {
  const placeholders = root.querySelectorAll('[data-term]:not([data-term-ready])');
  for (const holder of placeholders) {
    const term = TERMS[holder.dataset.term];
    if (!term) continue;
    holder.dataset.termReady = 'true';
    holder.className = 'term';
    const id = `term-tip-${++counter}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'term-help';
    button.setAttribute('aria-label', term.label);
    button.setAttribute('aria-describedby', id);
    button.setAttribute('aria-expanded', 'false');
    button.textContent = '?';
    const tip = document.createElement('span');
    tip.className = 'term-tip';
    tip.id = id;
    tip.setAttribute('role', 'tooltip');
    tip.textContent = term.text;
    holder.replaceChildren(button, tip);
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      setOpen(holder, holder.dataset.open !== 'true');
    });
    button.addEventListener('keydown', event => {
      if (event.key === 'Escape') setOpen(holder, false);
    });
    button.addEventListener('blur', () => setOpen(holder, false));
  }
  if (!attachTerms.listening) {
    attachTerms.listening = true;
    document.addEventListener('pointerdown', event => {
      for (const open of document.querySelectorAll('.term[data-open="true"]')) {
        if (!open.contains(event.target)) setOpen(open, false);
      }
    });
  }
}

function setOpen(holder, open) {
  holder.dataset.open = String(open);
  holder.querySelector('.term-help')?.setAttribute('aria-expanded', String(open));
  if (open) {
    const tip = holder.querySelector('.term-tip');
    tip.style.removeProperty('--shift');
    const box = tip.getBoundingClientRect();
    const overflow = box.right - (document.documentElement.clientWidth - 8);
    if (overflow > 0) tip.style.setProperty('--shift', `${-overflow}px`);
    else if (box.left < 8) tip.style.setProperty('--shift', `${8 - box.left}px`);
  }
}
