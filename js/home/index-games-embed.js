/* Games Room support: castle.html opens a game inside an iframe as index.html?embed=games&game=<id> */
(function () {
  var q = new URLSearchParams(location.search); if (q.get('embed') !== 'games') return;
  var game = q.get('game') || '';
  var st = document.createElement('style');
  st.textContent = '.embed-hide{display:none!important}#gamesWall{position:fixed!important;inset:0!important;overflow:auto!important;z-index:5!important;background:var(--paper)!important;margin:0!important;max-width:none!important;width:auto!important}#gamesWall>*{max-width:680px;margin-left:auto!important;margin-right:auto!important}#gamesWall .extras-close,#gamesWall .wall-close,#gamesWall .little-things-nav{display:none!important}';
  document.head.appendChild(st);
  var tries = 0, done = false, t = setInterval(function () {
    tries++; if (tries > 150 || done) return clearInterval(t);
    var btn = document.getElementById('gamesToggleBtn'), wall = document.getElementById('gamesWall'); if (!btn || !wall) return;
    if (wall.classList.contains('hidden')) { btn.click(); return; }
    var n = wall; while (n && n !== document.body) { var p = n.parentNode; Array.prototype.forEach.call(p.children, function (c) { if (c !== n && !/^(SCRIPT|STYLE|LINK)$/.test(c.tagName)) c.classList.add('embed-hide'); }); n = p; }
    var g = game && document.getElementById(game); if (g) g.click(); done = true; clearInterval(t);
  }, 400);
})();
