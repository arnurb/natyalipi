import { type Citation, authorLine, findCitation } from '../../data/citations';

/**
 * <citation-chip ref="toy-arnold-1980-rogue"></citation-chip>
 *
 * A subtle inline badge, "[Rogue, 1980]", for a reference in data/citations.json.
 * Hovering or focusing it shows a popover with the source's title, authors,
 * takeaway and a link to the primary source; clicking pins the popover open
 * until a click elsewhere or Escape.
 *
 * The attribute is `ref`, not `id`, so one source can be cited many times on a
 * page without duplicate element ids. Text inside the tag is a fallback for
 * places that do not run this script (GitHub shows it in the Markdown notes).
 */

/** Only http(s) links leave the page. */
export const safeUrl = (url: string): string | undefined => (/^https?:\/\//.test(url) ? url : undefined);

/** "Toy & Arnold · UNIX Programmer's Manual · 1980" */
export function citationByline(c: Citation): string {
  return [authorLine(c), c.publication, c.year ?? 'n.d.'].filter((part) => part !== '').join(' · ');
}

/** The badge text for a ref: "[Rogue, 1980]", or "[? ref]" for an unknown one. */
export function chipLabel(ref: string): string {
  const c = findCitation(ref);
  return c ? `[${c.shortLabel}]` : `[? ${ref}]`;
}

let open: CitationChip | undefined;
let nextId = 0;

/** HTMLElement in the browser; a stand-in under Node so tests can import the helpers. */
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export class CitationChip extends Base {
  private button?: HTMLButtonElement;

  connectedCallback(): void {
    if (this.button) return;
    const ref = this.getAttribute('ref') ?? '';
    const c = findCitation(ref);
    this.classList.add('cite-chip');
    this.replaceChildren();

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cite-label';
    button.textContent = chipLabel(ref);
    this.button = button;
    this.append(button);
    if (!c) {
      this.classList.add('cite-missing');
      button.title = `No citation with id "${ref}" in data/citations.json`;
      return;
    }

    const pop = document.createElement('span');
    pop.className = 'cite-pop';
    pop.id = `cite-pop-${nextId++}`;
    pop.setAttribute('role', 'note');
    const title = document.createElement('strong');
    title.className = 'cite-title';
    title.textContent = c.title;
    const by = document.createElement('span');
    by.className = 'cite-by';
    by.textContent = citationByline(c);
    const takeaway = document.createElement('span');
    takeaway.className = 'cite-takeaway';
    takeaway.textContent = c.takeaway;
    pop.append(title, by, takeaway);
    const url = safeUrl(c.url);
    if (url) {
      const a = document.createElement('a');
      a.className = 'cite-source';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'primary source ->';
      pop.append(a);
    } else {
      const none = document.createElement('span');
      none.className = 'cite-nosource';
      none.textContent = 'no link yet: source still being checked';
      pop.append(none);
    }
    this.append(pop);
    button.setAttribute('aria-describedby', pop.id);
    button.setAttribute('aria-expanded', 'false');
    // Open the popover leftward when it would run off the right edge.
    const place = () => this.classList.toggle('cite-flip', this.getBoundingClientRect().left + 350 > window.innerWidth);
    this.addEventListener('mouseenter', place);
    this.addEventListener('focusin', place);
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      place();
      this.setOpen(!this.classList.contains('open'));
    });
  }

  setOpen(on: boolean): void {
    if (on && open && open !== this) open.setOpen(false);
    this.classList.toggle('open', on);
    this.button?.setAttribute('aria-expanded', String(on));
    open = on ? this : open === this ? undefined : open;
  }
}

/** Registers <citation-chip> once; safe to call from every page script. */
export function defineCitationChip(): void {
  if (customElements.get('citation-chip')) return;
  customElements.define('citation-chip', CitationChip);
  document.addEventListener('click', (e) => {
    if (open && !open.contains(e.target as Node)) open.setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      const chip = open;
      chip.setOpen(false);
      chip.querySelector('button')?.focus();
    }
  });
}
