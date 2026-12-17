// In-app replacements for window.confirm / prompt / alert, shown by <DialogHost />.
//   if (!await ask({ title: 'Delete supplier?', confirm: 'Delete', danger: true })) return;
//   const note = await ask({ title: 'Approve?', input: { label: 'Note' } });   // null when cancelled
//   toast('Supplier saved');
export const ask = (options) => new Promise((resolve) => {
  window.dispatchEvent(new CustomEvent('smh-ask', { detail: { ...options, resolve } }));
});
export const toast = (message) => window.dispatchEvent(new CustomEvent('smh-toast', { detail: message }));
export const showError = (message) => window.dispatchEvent(new CustomEvent('smh-api-error', { detail: message }));
