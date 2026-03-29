document.addEventListener('DOMContentLoaded', () => {
  const stripHtmlToggle = document.getElementById('stripHtmlToggle');
  const excludeBodyToggle = document.getElementById('excludeBodyToggle');
  const filenameSelect = document.getElementById('filenameSelect');
  const saveToast = document.getElementById('saveToast');

  // Load saved settings (defaults provided)
  chrome.storage.sync.get({
    stripHtml: false,
    excludeBody: false,
    filenameStyle: 'store'
  }, (items) => {
    stripHtmlToggle.checked = items.stripHtml;
    excludeBodyToggle.checked = items.excludeBody;
    filenameSelect.value = items.filenameStyle;
  });

  const showToast = () => {
    saveToast.classList.add('show');
    setTimeout(() => saveToast.classList.remove('show'), 2000);
  };

  const saveSettings = () => {
    chrome.storage.sync.set({
      stripHtml: stripHtmlToggle.checked,
      excludeBody: excludeBodyToggle.checked,
      filenameStyle: filenameSelect.value
    }, () => {
      showToast();
    });
  };

  stripHtmlToggle.addEventListener('change', saveSettings);
  excludeBodyToggle.addEventListener('change', saveSettings);
  filenameSelect.addEventListener('change', saveSettings);
});
