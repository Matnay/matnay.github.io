// Adds a "Copy" button to every <pre class="code-block">.
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('pre.code-block').forEach(function (pre) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-code';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', 'Copy code to clipboard');
    btn.addEventListener('click', function () {
      var text = pre.querySelector('code').innerText;
      var done = function (label) {
        btn.textContent = label;
        setTimeout(function () { btn.textContent = 'Copy'; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done('Copied'); }, function () { done('Failed'); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done('Copied'); } catch (e) { done('Failed'); }
        document.body.removeChild(ta);
      }
    });
    // Wrap so the button stays put when a long line scrolls horizontally.
    var wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    wrap.appendChild(btn);
  });
});
