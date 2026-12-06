(function () {
  const DATA = window.BIO_DATA;
  const root = document.getElementById('books');
  if (!DATA || !root) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  root.innerHTML = DATA.books.filter((book) => book.chapters.length).map((book) => {
    const cards = book.chapters.map((c) => {
      const tb = c.textbook ? `教材题 ${c.textbook}` : '教材题 待补';
      return `<a class="card" href="chapter.html?ch=${encodeURIComponent(c.id)}">
        <div class="no">${c.no}</div>
        <div class="info">
          <b>${esc(c.name)}</b>
          <span><em>考点 ${c.points}</em>　·　${tb}　·　真题 ${c.real}</span>
        </div>
      </a>`;
    }).join('');
    return `<section class="book">
      <h2>${esc(book.name)}<span>${book.chapters.length} 章</span></h2>
      <div class="grid">${cards}</div>
    </section>`;
  }).join('');
})();
