/**
 * Where the keyboard is, kept over a redraw (#193). A redraw builds the
 * screen again, so the field the user types in is a new element: the old
 * one's place in the view (from the root down, the tag and its position
 * among siblings of that tag) finds the new one, which gets the focus and
 * the caret back. Counting per tag keeps the place when an element of
 * another kind comes or goes in front of it, such as the error bar. A
 * button must also keep its text, so a list that changed under it (a
 * task added or removed above) does not hand the focus to another row.
 */
export interface KeptFocus {
  readonly path: readonly string[];
  readonly id: string;
  readonly type: string | null;
  readonly name: string | null;
  /** The text of a control other than a field (a button's label). */
  readonly label: string | null;
  /** What a number field showed: the draft keeps only whole numbers. */
  readonly value?: string;
  readonly selection?: {
    readonly start: number;
    readonly end: number;
    readonly direction: 'forward' | 'backward' | 'none';
  };
}

type TextField = HTMLInputElement | HTMLTextAreaElement;

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const labelOf = (el: Element): string | null =>
  FIELDS.has(el.tagName) ? null : (el.getAttribute('aria-label') ?? el.textContent ?? '');
const isNumber = (el: Element): el is HTMLInputElement =>
  el.tagName === 'INPUT' && el.getAttribute('type') === 'number';

const step = (el: Element): string => {
  const same = el.parentElement
    ? [...el.parentElement.children].filter((sibling) => sibling.tagName === el.tagName)
    : [el];
  return `${el.tagName}:${same.indexOf(el)}`;
};

/** Number and date fields have no caret to read: selectionStart is null or throws. */
const selectionOf = (el: Element): KeptFocus['selection'] => {
  try {
    const field = el as TextField;
    const { selectionStart: start, selectionEnd: end, selectionDirection } = field;
    if (typeof start !== 'number' || typeof end !== 'number') return undefined;
    return { start, end, direction: selectionDirection ?? 'none' };
  } catch {
    return undefined;
  }
};

/** The focused element inside root, or nothing when the focus is elsewhere. */
export const rememberFocus = (root: HTMLElement): KeptFocus | undefined => {
  const el = root.ownerDocument.activeElement;
  if (!el || el === root || !root.contains(el)) return undefined;
  const path: string[] = [];
  for (let at: Element | null = el; at && at !== root; at = at.parentElement) {
    path.unshift(step(at));
  }
  const selection = selectionOf(el);
  return {
    path,
    id: el.id,
    type: el.getAttribute('type'),
    name: el.getAttribute('name'),
    label: labelOf(el),
    ...(isNumber(el) ? { value: el.value } : {}),
    ...(selection ? { selection } : {}),
  };
};

const find = (root: HTMLElement, kept: KeptFocus): Element | undefined => {
  if (kept.id) {
    const byId = root.ownerDocument.getElementById(kept.id);
    if (byId && root.contains(byId)) return byId;
  }
  let at: Element | undefined = root;
  for (const part of kept.path) {
    const [tag, index] = part.split(':');
    at = [...(at?.children ?? [])].filter((child) => child.tagName === tag)[Number(index)];
    if (!at) return undefined;
  }
  return at;
};

/**
 * Gives the focus back to the element at the kept place, when it is still
 * the same kind of control; the caret goes where it was. Scrolling stays
 * as the caller restored it.
 */
export const restoreFocus = (root: HTMLElement, kept: KeptFocus | undefined): void => {
  if (!kept) return;
  const el = find(root, kept);
  if (
    !el ||
    el === root.ownerDocument.activeElement ||
    el.getAttribute('type') !== kept.type ||
    el.getAttribute('name') !== kept.name ||
    labelOf(el) !== kept.label ||
    typeof (el as HTMLElement).focus !== 'function'
  )
    return;
  (el as HTMLElement).focus({ preventScroll: true });
  const { selection } = kept;
  if (!selection) {
    // A number field hides its caret; setting the value again puts it at
    // the end, where the user types, instead of the start. It is what the
    // field showed: an emptied or unfinished number never reached the
    // draft, and the new field must not bring the old one back under the
    // user's keys.
    if (isNumber(el) && kept.value !== undefined) {
      el.value = '';
      el.value = kept.value;
    }
    return;
  }
  try {
    (el as TextField).setSelectionRange(selection.start, selection.end, selection.direction);
  } catch {
    // a control without a caret
  }
};
