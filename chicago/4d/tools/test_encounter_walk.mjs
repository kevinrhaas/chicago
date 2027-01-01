#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise the built walk, including its normal action and day engines. Serve a
// fresh local mirror with tools/serve_encounters.py first. No VoxCPM needed.
// --static requires all ten lines to play with external audio, the local
// renderer and device speech unavailable. --scenes checks common replies
// on the street in each district with the same restrictions.
// --prairie checks three 1904 residents' recorded replies, replay and
// the cloth clue's level at the master output on desktop and phone.
// --visits walks the same mission with follow-ups and direct speaker
// changes from Talk on desktop and from the Pack on the phone.
// --delayed holds the linked speaker out of the interaction list on entry.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const scenes = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'];
const survey = process.argv.includes('--scenes');
const prairie = process.argv.includes('--prairie');
const handoff = process.argv.includes('--visits');
const delayed = process.argv.includes('--delayed');
const staticVoices = survey || prairie || handoff || process.argv.includes('--static');
const plate = 'The moment you set a plate down, somebody wants a different one. I like the quiet after the last dish is put away.';
const avenue = [
  // Start across from Wheeler House so Katie is close enough to join the street.
  { id: 'pa1904_young_lawrence_a_c1900_katie_lyden', anchor: 'kimball_house', lines: [
    ['work', 'f1-work-waitress-plate', 'I’m a waitress. ' + plate],
  ] },
  { id: 'pa1904_glessner_john_j_c1900_charles_nelson', anchor: 'glessner_house', lines: [
    ['story', 'm2-nelson-sweden', 'I’m Charles Nelson. I was born in Sweden about 1848.'],
    ['more', 'm2-nelson-coachman', 'I was the Glessners’ coachman for twenty-four years. I’ve come back to show you the stable.'],
    ['more', 'm2-nelson-home', 'Martha and I lived with our five children behind the house at 1800 Prairie Avenue.'],
    ['more', 'm2-i-go-over-the-harness-with-concentration-talk', 'I go over the harness with my fingers. You can feel a weak place in a strap long before you can see it.'],
    ['more', 'm2-there-is-a-stretch-of-eighteenth-concentration-talk', 'There is a stretch of Eighteenth Street where I always slow down. I like to see how a carriage gets through a doorway with inches to spare.'],
  ] },
  { id: 'pa1904_kimball_william_w_c1900_marie_annie_hoff', anchor: 'kimball_house', lines: [
    ['work', 'f2-work-cook-plate', 'I’m a cook. ' + plate],
    ['help', 'f2-this-bit-of-cloth-looks-quite-concentration-whisper', 'This bit of cloth looks quite plain until you hold it up to the light. What ran along that edge?'],
  ] },
];
const host = 'http://127.0.0.1:' + Number(process.env.ENCOUNTER_PORT ?? 4836);
const browser = await chromium.launch({ headless: true, executablePath: process.env.PW_EXECUTABLE,
  args: ['--mute-audio', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [])] });
try {
  const visits = survey ? scenes.map(scene => [scene, 1280])
    : prairie ? [1280, 390].flatMap(width => avenue.map(person => ['1904', width, person])) : [['1835', 1280], ['1835', 390]];
  for (const [scene, width, resident] of visits) {
    const phone = width === 390;
    const ctx = await browser.newContext({ viewport: { width, height: phone ? 780 : 800 },
      hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(30000);
    const takes = [];
    if (staticVoices) {
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/encounter-speech') errors.push('Attempted local synthesis');
        if (url.pathname === '/encounter-speech' || (url.origin !== host
          && (route.request().resourceType() === 'media' || /\.(?:mp3|wav|ogg|m4a)$|\/narration\//i.test(url.pathname)))) return route.abort();
        return route.continue();
      });
      page.on('response', r => {
        if (r.ok() && r.url().includes('/encounter-voices/') && r.url().endsWith('.mp3')) takes.push(r.url());
      });
    }
    await page.addInitScript(({ staticVoices, prairie }) => {
      if (staticVoices) Object.defineProperty(window, 'speechSynthesis', { value: undefined });
      // The three Prairie Avenue residents are all outside at half past two.
      localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', quality: 1,
        timeOfDay: prairie ? '14:30' : undefined,
        soundMaster: 0, soundEffects: 0, soundMusic: 0, soundAmbience: 0, soundNarration: .9 }));
      localStorage.setItem('chicago4d.entered', '1');
      window.eventsSeen = [];
      window.addEventListener('chicago4d:encounter', e => eventsSeen.push(e.detail));
    }, { staticVoices, prairie });
    const meeting = survey ? '' : resident ? '&anchor=' + resident.anchor + '&meet=' + resident.id : '&anchor=sauganash&meet=fullerton_alexander';
    await page.goto(host + '/walk/?year=' + scene + '&seed=1279' + meeting,
      { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready && __chicago4d.welcome?.state === 'welcome',
      null, { timeout: 150000 });
    await page.evaluate(async delayed => {
      const { interactions, welcome } = __chicago4d;
      const list = delayed && Object.getOwnPropertyDescriptor(interactions, 'list');
      if (delayed) Object.defineProperty(interactions, 'list', {
        configurable: true,
        get() { return list.get.call(this).filter(t => t.personId !== 'fullerton_alexander'); },
      });
      try {
        welcome.enter('spawn');
        document.getElementById('control-help-gotit')?.click();
        if (delayed) {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          if (eventsSeen.length) throw Error('Met a resident before their interaction was available');
        }
      } finally {
        if (delayed) Object.defineProperty(interactions, 'list', list);
      }
    }, delayed && !survey && !resident);
    const dialog = page.locator('dialog.encounter[open]');
    async function listen() {
      if (!staticVoices) return;
      await page.waitForFunction(() => ['Stop voice', 'Try voice again', 'Get natural voices', 'Hear again'].includes(document.querySelector('.ec-audio')?.innerText));
      assert.equal(await dialog.locator('.ec-audio').innerText(), 'Stop voice', await dialog.locator('.ec-words').innerText());
      const { peak, rms } = await page.evaluate(master => new Promise(resolve => {
        const start = performance.now();
        const { speech, nodes } = __chicago4d.sound;
        const { ctx } = speech, bus = master ? nodes.master : speech.bus;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 4096;
        const pcm = new Float32Array(analyser.fftSize);
        bus.connect(analyser);
        let peak = 0, energy = 0, count = 0;
        function measure() {
          analyser.getFloatTimeDomainData(pcm);
          for (const sample of pcm) {
            peak = Math.max(peak, Math.abs(sample));
            energy += sample * sample;
          }
          count += pcm.length;
          if (performance.now() - start < 30000 && document.querySelector('.ec-audio')?.innerText === 'Stop voice') requestAnimationFrame(measure);
          else { bus.disconnect(analyser); resolve({ peak, rms: Math.sqrt(energy / count) }); }
        }
        measure();
      }), !!resident);
      assert.ok(peak > .0001, 'No audio output for ' + await dialog.locator('.ec-words').innerText());
      assert.equal(await dialog.locator('.ec-audio').innerText(), 'Hear again');
      console.log('Heard', width, await dialog.locator('.ec-words').innerText(), { peak, rms });
      return rms;
    }
    const choose = async id => {
      await dialog.locator('[data-choice="' + id + '"]').click();
      return listen();
    };
    const ask = async text => {
      await dialog.locator('input').fill(text);
      await dialog.locator('.ec-send').click();
      return listen();
    };
    const leave = async () => {
      await dialog.locator('.ec-close').click();
      await page.waitForFunction(() => !document.querySelector('dialog.encounter') && __chicago4d.camera.zoom === 1);
    };
    const visit = async id => {
      await page.evaluate(() => __chicago4d.nearbyMenu.open());
      await page.waitForFunction(id => __chicago4d.nearbyMenu.page?.rows().some(x => x.actor?.personId === id), id);
      await page.evaluate(id => {
        const menu = __chicago4d.nearbyMenu;
        menu.choose(menu.page.rows().find(x => x.actor?.personId === id));
      }, id);
      await page.locator('#nearby-panel .nearby-name').filter({ hasText: /^Talk$/ }).first().click();
      await dialog.waitFor();
      assert.equal(await page.evaluate(() => eventsSeen.at(-1).personId), id);
      await listen();
    };
    if (survey) {
      // Walk up to an actual street actor. In a fairground there may be no
      // resident nearby, so include the animated stand-ins in the crowd.
      await page.waitForFunction(() => __chicago4d.welcome.state === 'world');
      await page.waitForFunction(() => {
        const a = __chicago4d;
        const { e, n } = a.walker.state;
        const people = a.interactions.list.filter(t => t.kind === 'person' && t.at && t.actor?.body && !t.actor.indoors);
        if (!people.length) {
          const group = a.crowd?.group.getObjectByName('crowd-walkers');
          for (const root of group?.children ?? []) {
            const actor = root.children.find(box => box.userData?.actor)?.userData.actor;
            if (actor?.body && actor.extraId && !actor.disposed) people.push({ at: [actor.e, actor.n] });
          }
        }
        const dist = t => Math.hypot(t.at[0] - e, t.at[1] - n);
        const point = people.sort((x, y) => dist(x) - dist(y))[0]?.at;
        if (!point) return false;
        a.walker.teleport({ local_e: point[0], local_n: point[1] + 2.45, yaw_deg: 180, pitch_deg: -5 });
        a.step();
        return true;
      });
      await page.evaluate(() => __chicago4d.nearbyMenu.open());
      const row = await page.waitForFunction(() => {
        const rows = __chicago4d.nearbyMenu.page?.rows();
        return rows?.find(r => r.id?.startsWith('p:') && (r.actor?.personId || r.actor?.extraId))?.id;
      });
      await page.evaluate(id => {
        const menu = __chicago4d.nearbyMenu;
        menu.choose(menu.page.rows().find(r => r.id === id));
      }, row);
      await page.locator('#nearby-panel .nearby-name').filter({ hasText: /^Talk$/ }).first().click();
      await dialog.waitFor();
      await dialog.locator('.ec-audio').click();
      await listen();
      for (const question of ['Can you whisper?', 'Shout!', 'Yell!', 'How are you feeling?', 'Thank you']) await ask(question);
      const replies = await page.evaluate(() => eventsSeen.map(e => [e.scene, e.intent]));
      assert.deepEqual(replies, ['greet', 'whisper', 'shout', 'yell', 'chat', 'thanks'].map(id => [scene, id]));
      assert.deepEqual(errors, []);
      console.log('PASS', scene, 'greeting, whisper, shout, yell, mood and thanks');
      await ctx.close();
      continue;
    }
    await dialog.waitFor({ timeout: 120000 });
    const speaker = resident?.id ?? 'fullerton_alexander';
    assert.equal(await page.evaluate(() => eventsSeen[0].personId), speaker);
    if (staticVoices) {
      await dialog.locator('.ec-audio').click();
      await listen();
    }
    if (resident) {
      for (const [intent, file, words] of resident.lines) {
        const check = async rms => {
          assert.equal(await dialog.locator('.ec-words').innerText(), words);
          assert.equal(takes.at(-1), host + '/walk/encounter-voices/' + file + '.mp3');
          if (intent === 'help') {
            assert.equal(await dialog.getAttribute('data-delivery'), 'whisper');
            // The original clue measured around 0.0024 RMS with these levels.
            assert.ok(rms > .004, 'Cloth whisper too quiet at master: ' + rms);
          }
        };
        const rms = intent === 'work' ? await ask('What do you do?') : await choose(intent);
        await check(rms);
        if (intent === 'story' || intent === 'help') {
          await dialog.getByText('Hear again', { exact: true }).click();
          await check(await listen());
        }
      }
      assert.deepEqual(await page.evaluate(() => eventsSeen.map(e => e.intent)), ['greet', ...resident.lines.map(([intent]) => intent)]);
      assert.deepEqual(errors, []);
      console.log('PASS 1904 static replies', width, speaker);
      await ctx.close();
      continue;
    }
    await choose('story');
    const words = await dialog.locator('.ec-words').innerText();
    assert.match(words, /1833/);
    assert.doesNotMatch(words, /England|English|professional practice/);
    await choose('help');
    await choose('collect');
    assert.match(await dialog.innerText(), /Folded paper/);
    assert.equal(await page.evaluate(() => document.querySelector('dialog').ownerDocument.documentElement.scrollWidth <= innerWidth), true);
    const changeSpeaker = async (id, root) => {
      await root.locator('[data-speaker="' + id + '"]').click();
      await page.waitForFunction(id => eventsSeen.at(-1)?.personId === id && eventsSeen.at(-1).intent === 'greet', id);
      await listen();
      await page.locator('.ec-speaker').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.ec-speaker-name').textContent(), await dialog.locator('h2').textContent());
      assert.equal(await dialog.locator('.ec-audio').evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.left + 8, r.top + 8));
      }), true);
    };
    if (handoff) {
      await ask('What was the clue again?');
      assert.equal(await dialog.getAttribute('data-delivery'), 'whisper');
      await ask('What should I do next?');
      await dialog.locator('.ev-visit > button').click();
      assert.equal(await dialog.locator('[data-speaker="fullerton_alexander"]').count(), 0);
      await changeSpeaker('rc_sheldon_orrin', dialog);
    } else {
      await leave();
      await visit('rc_sheldon_orrin');
    }
    await dialog.locator('.ec-exchange').first().click();
    await listen();
    if (handoff) {
      const reading = await dialog.locator('.ec-words').innerText();
      await ask('What did you say?');
      assert.equal(await dialog.locator('.ec-words').innerText(), reading);
      assert.deepEqual(await page.evaluate(() => eventsSeen.at(-1).effects), []);
      if (phone) {
        await leave();
        await page.evaluate(() => __chicago4d.navigator.select('pack', { focus: true }));
        await changeSpeaker(speaker, page.locator('.pk-list'));
      } else await changeSpeaker(speaker, dialog);
    } else {
      await leave();
      await visit(speaker);
    }
    await dialog.locator('.ec-exchange').first().click();
    await listen();
    assert(await page.evaluate(() => __chicago4d.logbook.awards().some(a => a.id === 'token:1835:fullerton_alexander')));
    await ask('Where are the Forks?');
    assert.equal(await page.evaluate(() => __chicago4d.guide.active), true);
    await ask('Would you carry this box for me?');
    await dialog.getByText('Yes · Carry goods').click();
    const result = await page.evaluate(() => {
      const a = __chicago4d;
      const actor = a.humans.get('fullerton_alexander');
      return { intents: eventsSeen.map(x => x.intent), accepted: a.days.people.some(p => p.actor === actor && p.override?.visitorRequested),
        done: a.interactions.list.find(t => t.actor === actor && t.kind === 'person')?.last?.label };
    });
    assert.deepEqual(result.intents, ['greet', 'story', 'help', 'collect', ...(handoff ? ['inspect', 'purpose'] : []),
      'greet', 'witness', ...(handoff ? ['reading'] : []), 'greet', 'returned', 'guide', 'request', 'order']);
    assert.deepEqual([result.done, result.accepted], ['Carry goods', true]);
    await page.evaluate(() => __chicago4d.navigator.select('pack', { focus: true }));
    assert.match(await page.locator('.pk-list').innerText(), /Word brought back from Orrin Sheldon/);
    assert.deepEqual(errors, []);
    assert.equal(await page.locator('.ec-speaker').count(), 0);
    assert.match(await page.locator('.pk-visits summary').innerText(), /People met · 2/);
    if (staticVoices) assert.equal(new Set(takes).size, handoff ? 11 : 10);
    console.log('PASS 1835,', width, 'px, first meeting through exchange, directions, accepted job and Pack');
    await ctx.close();
  }
} finally { await browser.close(); }
