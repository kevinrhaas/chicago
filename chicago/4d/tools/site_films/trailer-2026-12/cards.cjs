// Trailer cards, Kevin 2026-12-17: the earlier trailer's type (Barlow Semi Condensed light, Instrument Serif
// italic mint emphasis, soft radial shade), and a small white italic translucent year in the lower left.
const { chromium } = require('playwright');
const fs = require('fs');
const FF = n => 'data:font/woff2;base64,' + fs.readFileSync('/home/user/chicago/site/fonts/' + n).toString('base64');
const css = `
@font-face{font-family:D;font-weight:300;src:url(${FF('barlow-semi-condensed-300.woff2')})}
@font-face{font-family:D;font-weight:500;src:url(${FF('barlow-semi-condensed-500.woff2')})}
@font-face{font-family:S;src:url(${FF('instrument-serif-400.woff2')})}
@font-face{font-family:M;src:url(${FF('ibm-plex-mono-400.woff2')})}
html,body{margin:0;width:1920px;height:1080px;background:transparent;color:#F2EDE3;overflow:hidden}
.c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.sh{background:radial-gradient(ellipse 55% 38% at 50% 50%,rgba(4,6,10,.55) 0%,rgba(4,6,10,.32) 45%,rgba(4,6,10,0) 100%)}
.big{font:300 120px/1 D;letter-spacing:-.02em;text-shadow:0 4px 40px rgba(0,0,0,.6)}
.big em{font:400 1.05em/1 S;font-style:italic;color:#8CF5A8}
.mid{font:300 96px/1.08 D;letter-spacing:-.015em;max-width:1500px;text-shadow:0 4px 40px rgba(0,0,0,.75),0 0 8px rgba(0,0,0,.5)}
.mid em{font:400 1.06em/1 S;font-style:italic;color:#8CF5A8}
.sm{font:300 64px/1.15 D;letter-spacing:-.01em;max-width:1400px;text-shadow:0 4px 30px rgba(0,0,0,.8),0 0 8px rgba(0,0,0,.6)}
.sm em{font:400 1.06em/1 S;font-style:italic;color:#8CF5A8}
.k{font:400 26px/1 M;letter-spacing:.34em;text-transform:uppercase;color:#C9C3B6;margin-top:34px}
.yr{position:absolute;left:96px;bottom:78px;font:400 58px/1 S;font-style:italic;color:rgba(255,255,255,.58);letter-spacing:.01em;text-shadow:0 2px 18px rgba(0,0,0,.45)}
.yr small{font-size:.5em;margin-left:.45em;color:rgba(255,255,255,.5)}
.logo{font:500 64px/1 D;letter-spacing:.32em}
.logo b{color:#8CF5A8;font-weight:500;margin-left:.2em}
.rule{width:120px;height:2px;background:#8CF5A8;margin:40px auto}
.w{font:300 64px/1 D;letter-spacing:-.005em;color:#F2EDE3;text-shadow:0 3px 26px rgba(0,0,0,.85),0 0 8px rgba(0,0,0,.6);white-space:nowrap;padding:14px 22px;display:inline-block}
`;
const cards = {
  'c-past': `<div class="c sh"><div class=mid>Chicago's <em>past.</em></div></div>`,
  'c-never': `<div class="c sh"><div class=mid>As you've never <em>experienced it.</em></div></div>`,
  'c-land': `<div class="c sh"><div class=mid>The <em>land.</em></div></div>`,
  'c-river': `<div class="c sh"><div class=mid>The <em>river.</em></div></div>`,
  'c-streets': `<div class="c sh"><div class=mid>The <em>streets.</em></div></div>`,
  'c-buildings': `<div class="c sh"><div class=mid>The <em>buildings.</em></div></div>`,
  'c-people': `<div class="c sh"><div class=mid>The <em>people.</em></div></div>`,
  'c-business': `<div class="c sh"><div class=mid>The <em>businesses.</em></div></div>`,
  'c-events': `<div class="c sh"><div class=mid>The <em>events.</em></div></div>`,
  'c-dark': `<div class="c sh"><div class=mid>After <em>dark.</em></div></div>`,
  'c-sources': `<div class="c sh"><div class=sm><em>Rebuilt</em> from period maps, engravings, lithographs, photographs, city directories and the census.</div></div>`,
  'c-closer': `<div class="c sh"><div class=mid>Look <em>closer.</em></div></div>`,
  'c-move': `<div class="c sh"><div class=mid>Your <em>move.</em></div></div>`,
  'c-explore': `<div class="c sh"><div class=mid><em>Explore</em> it.</div></div>`,
  'c-title': `<div class=c><div class=big>Chicago's past. <em>Your move.</em></div><div class=rule></div><div class=logo>CHICAGO<b>4D</b></div><div class=k>Walk it. Ride it. Live it.</div><div class=k style="margin-top:22px;color:#8CF5A8">chicago.polecat.live</div></div>`,
  'c-shade': `<div class="c" style="background:radial-gradient(ellipse 70% 60% at 50% 50%,rgba(4,6,10,.62) 0%,rgba(4,6,10,.4) 60%,rgba(4,6,10,.2) 100%)"></div>`,
};
for (const y of ['1812', '1835', '1871', '1904']) cards['y-' + y] = `<div class=yr>${y}</div>`;
for (const y of ['1893', '1933']) cards['y-' + y + 'p'] = `<div class=yr>${y}<small>preview</small></div>`;
cards['y-1963'] = `<div class=yr>1963<small>photograph</small></div>`;
cards['y-1890s'] = `<div class=yr>1890s<small>photograph</small></div>`;
const words = ['Parks', 'Hospitals', 'Fire stations', 'Museums', 'Churches', 'Railroads', 'Markets', 'Stables', 'Theatres',
  'Wharves', 'Grain elevators', 'Bridges', 'Lumber yards', 'Printers', 'Coachmen', 'Hotels', 'Schools', 'Ball grounds'];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [id, html] of Object.entries(cards)) {
    await p.setContent('<html><head><style>' + css + '</style></head><body>' + html + '</body></html>');
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(120);
    await p.screenshot({ path: 'cards/' + id + '.png', omitBackground: true });
  }
  const sizes = {};
  for (const [i, w] of words.entries()) {
    await p.setContent('<html><head><style>' + css + '</style></head><body><span class=w id=w>' + w + '</span></body></html>');
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(80);
    const el = await p.$('#w'); const box = await el.boundingBox();
    sizes[w] = [Math.round(box.width), Math.round(box.height)];
    await el.screenshot({ path: `words/${String(i).padStart(2, '0')}.png`, omitBackground: true });
  }
  fs.writeFileSync('words/words.json', JSON.stringify({ words, sizes }, null, 1));
  await b.close();
})();
