import { t } from './strings';

let shown = false;

/** Shows what went wrong in plain sight, so a bug is never just a blank page. */
export function showError(error: unknown): void {
  console.error(error);
  if (shown) return;
  shown = true;
  const text = error instanceof Error ? `${error.message}\n\n${error.stack ?? ''}` : String(error);
  const box = document.createElement('div');
  box.className = 'error-screen';
  const title = document.createElement('h1');
  title.textContent = t('error.title');
  const note = document.createElement('p');
  note.textContent = t('error.note');
  const pre = document.createElement('pre');
  pre.textContent = text;
  const again = document.createElement('button');
  again.textContent = t('error.reload');
  again.onclick = () => location.reload();
  const copy = document.createElement('button');
  copy.textContent = t('error.copy');
  copy.onclick = () => void navigator.clipboard?.writeText(text);
  const row = document.createElement('div');
  row.append(again, copy);
  box.append(title, note, pre, row);
  document.body.append(box);
}

export function catchErrors(): void {
  addEventListener('error', (e) => {
    if (e.error || e.message) showError(e.error ?? e.message);
  });
  addEventListener('unhandledrejection', (e) => showError(e.reason));
}
