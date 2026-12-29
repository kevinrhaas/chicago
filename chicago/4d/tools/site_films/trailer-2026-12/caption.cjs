// Render year and subject plates into the approved reel. Run from the project root.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const cues = require('./subjects.json');
const [, , original, target] = process.argv;
const frames = 2337;
const expected = '5e839d838e13f1fff18a8e1a1bf8e32d954239947818ec9714661bc0efa28fe7';

async function main() {
  assert(original && target, 'Usage: node caption.cjs original.mp4 output.mp4');
  assert.equal(createHash('sha256').update(fs.readFileSync(original)).digest('hex'), expected);
  assert(!fs.existsSync(target), 'Choose a new output file');
  const font = fs.readFileSync('site/fonts/barlow-semi-condensed-500.woff2').toString('base64');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] });
  const plates = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 96 } });
    // The input has the old year stamps baked into x=80..290, y=790..828.
    // Keep this part of the band fully opaque on every stamped frame.
    await page.setContent(`<style>
      @font-face{font-family:Barlow;src:url(data:font/woff2;base64,${font})}
      body{margin:0;overflow:hidden}
      div{position:absolute;left:56px;top:9px;height:78px;display:flex;align-items:center;
          white-space:nowrap;background:linear-gradient(90deg,#091527 300px,rgba(9,21,39,.88));
          padding:0 25px 2px 22px;border-left:4px solid #8cf5a8;
          font:42px/1 Barlow;color:#fffaf1;box-sizing:border-box}
      b{font-weight:normal;color:#9bf7b6}
      i{font-style:normal;margin:0 14px;color:#b7c7d5}
    </style><div><b>1893</b><i>—</i><span></span></div>`);
    await page.evaluate(async () => {
      await document.fonts.load('42px Barlow');
      await document.fonts.ready;
    });
    for (const [start, year, subject] of cues) {
      assert(!/preview/i.test(subject));
      assert(!plates.length || plates.at(-1).start < start);
      const right = await page.evaluate(({ year, subject, start }) => {
        const box = document.querySelector('div');
        box.style.visibility = year ? 'visible' : 'hidden';
        // Leave the settings panel uncovered in the comparison with today's Jackson Park.
        box.style.left = start === 1934 ? '390px' : '56px';
        box.querySelector('b').textContent = year;
        box.querySelector('span').textContent = subject;
        return box.getBoundingClientRect().right;
      }, { start, year, subject });
      assert(right < 1544, subject);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const png = await page.screenshot({ omitBackground: true });
      if (year) assert(png.length > 2500, 'Missing caption ' + subject);
      plates.push({ start, png });
    }
  } finally {
    await browser.close();
  }
  if (process.env.CAPTION_PROOF) {
    for (const {start,png} of plates) fs.writeFileSync(path.join(process.env.CAPTION_PROOF, start + '.png'), png);
  }
  // Only the lower caption band changes. No time interpolation or audio processing.
  const encoder = spawn('ffmpeg', [
    '-loglevel', 'error', '-nostdin', '-n', '-i', original,
    '-f', 'image2pipe', '-framerate', '24', '-c:v', 'png', '-i', 'pipe:0',
    '-filter_complex', '[1:v]format=yuva420p,fade=in:start_frame=7:nb_frames=9:alpha=1[labels];[0:v][labels]overlay=0:760:shortest=1:format=yuv420[v]',
    '-map', '[v]', '-map', '0:a:0', '-c:a', 'copy', '-c:v', 'libx264',
    '-preset', 'slow', '-crf', '15', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-threads', '8', '-movflags', '+faststart', target
  ], { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = once(encoder, 'close');
  for (const [i, { start, png }] of plates.entries()) {
    const end = plates[i+1]?.start ?? frames;
    for (let t = start; t < end; t++) {
      if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain');
    }
  }
  encoder.stdin.end();
  assert.equal((await done)[0], 0, 'FFmpeg failed');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
