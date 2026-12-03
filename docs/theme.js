/* theme.js — áp giao diện sớm (trước khi vẽ) để không nháy. Mặc định SÁNG; 'auto' theo máy. */
(function () {
  var t = 'light';
  try { t = localStorage.getItem('pvq-theme') || 'light'; } catch (e) { /* trình duyệt chặn lưu trữ */ }
  if (t === 'auto') t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
})();
