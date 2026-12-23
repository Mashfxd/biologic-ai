export const DATA_CHANGED_EVENT = 'biologic:data-changed';

export function notifyDataChanged(source = 'app') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(DATA_CHANGED_EVENT, {
      detail: { source, timestamp: Date.now() },
    })
  );
}
