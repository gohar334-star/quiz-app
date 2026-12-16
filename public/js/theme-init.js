// Apply the saved theme and language before the page paints (no flash).
// Kept as an external file so the Content-Security-Policy can forbid
// inline scripts.
try {
  var savedTheme = localStorage.getItem('eduquiz-theme');
  document.documentElement.dataset.theme = savedTheme === 'dark' ? 'dark' : 'light';
  var savedLang = localStorage.getItem('eduquiz_lang');
  if (savedLang) {
    document.documentElement.lang = savedLang;
    document.documentElement.dir = savedLang === 'ur' ? 'rtl' : 'ltr';
  }
} catch (e) {
  document.documentElement.dataset.theme = 'light';
}
