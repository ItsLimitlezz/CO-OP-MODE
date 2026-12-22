// Copy buttons for the code blocks on the home page.
'use strict';
for (const button of document.querySelectorAll('.code .copy')) {
  button.addEventListener('click', async () => {
    const text = button.parentElement.querySelector('pre').textContent
      .split('\n').filter((line) => !line.trimStart().startsWith('#')).join('\n').trim();
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select it';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
}
