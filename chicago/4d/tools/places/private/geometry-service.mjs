import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function geometryService({ db, root, python, worker, reserve, release, body, failure }) {
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS geometry_reviews(
      place TEXT PRIMARY KEY REFERENCES places(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL DEFAULT 0, stage TEXT NOT NULL DEFAULT 'idle', attempt TEXT,
      proposal TEXT, plan TEXT, receipt TEXT);
    CREATE TABLE IF NOT EXISTS geometry_models(
      place TEXT REFERENCES places(id) ON DELETE CASCADE, name TEXT, glb BLOB NOT NULL, PRIMARY KEY(place,name));
    UPDATE geometry_reviews SET stage='interrupted' WHERE stage IN ('proposing','applying');`);
  let active;
  const one = (sql, ...params) => db.prepare(sql).get(...params);
  const change = (sql, ...params) => db.prepare(sql).run(...params);
  function status(id) {
    const r = one('SELECT * FROM geometry_reviews WHERE place=?', id);
    return {
      revision: r?.revision ?? 0,
      stage: r?.stage ?? 'idle',
      proposal: JSON.parse(r?.proposal ?? null),
      plan: JSON.parse(r?.plan ?? null),
      receipt: JSON.parse(r?.receipt ?? null),
    };
  }
  function validate(plan, current) {
    if (
      !current.proposal ||
      plan?.source !== current.proposal.source ||
      plan.schema !== 1 ||
      plan.approved !== true
    )
      throw failure(409, 'Review and approve the current scan before applying.');
    if (!Array.isArray(plan.objects) || !plan.objects.length || plan.objects.length > 24)
      throw failure(400, 'Choose between one and 24 pieces.');
    const available = new Set(current.proposal.candidates.flatMap((c) => c.faces));
    const names = new Set();
    for (const obj of plan.objects) {
      if (
        !obj ||
        typeof obj.id !== 'string' ||
        !/^piece-[a-z0-9-]{1,56}$/.test(obj.id) ||
        names.has(obj.id) ||
        typeof obj.label !== 'string' ||
        !obj.label.trim() ||
        obj.label.length > 80 ||
        typeof obj.hideInTidied !== 'boolean' ||
        !Array.isArray(obj.faces) ||
        !obj.faces.length ||
        obj.faces.length > 12000 ||
        !obj.faces.every((i) => Number.isInteger(i) && available.delete(i))
      )
        throw failure(400, 'Name every piece and choose distinct, unprotected source faces.');
      names.add(obj.id);
    }
  }
  async function run(task, plan, grant) {
    const { id, attempt } = task;
    let dir, timer;
    try {
      dir = await mkdtemp(path.join(root, 'job-'));
      const src = one('SELECT model,meta,digest FROM places WHERE id=?', id);
      const { credit, license } = JSON.parse(src.meta);
      await writeFile(path.join(dir, 'source.glb'), src.model);
      await writeFile(
        path.join(dir, 'metadata.json'),
        JSON.stringify({ credit, license, archiveSha256: src.digest }),
      );
      if (plan) await writeFile(path.join(dir, 'plan.json'), JSON.stringify(plan));
      if (task.cancelled) throw Error();
      const child = spawn(python, ['-B', worker, '--separate'], {
        cwd: dir,
        detached: true,
        stdio: 'ignore',
        env: {
          PATH: process.env.PATH,
          HOME: dir,
          TMPDIR: dir,
          LANG: 'C.UTF-8',
          OMP_NUM_THREADS: '1',
          OPENBLAS_NUM_THREADS: '1',
        },
      });
      task.stop = () => {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {}
      };
      timer = setTimeout(task.stop, 120000);
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', resolve);
      });
      if (code !== 0 || task.cancelled) throw Error();
      const text = (name) => readFile(path.join(dir, name), 'utf8');
      const receipt = plan ? await text('receipt.json') : null;
      const proposal = plan ? null : await text('proposal.json');
      const assets = [];
      if (plan)
        for (const name of ['shell', ...plan.objects.map((p) => p.id)])
          assets.push([name, await readFile(path.join(dir, name + '.glb'))]);
      if (!(await grant()) || task.cancelled) throw Error();
      db.exec('BEGIN IMMEDIATE');
      try {
        if (plan) {
          change('DELETE FROM geometry_models WHERE place=?', id);
          for (const [name, bytes] of assets)
            change('INSERT INTO geometry_models VALUES(?,?,?)', id, name, bytes);
          change(
            "UPDATE geometry_reviews SET revision=revision+1,stage='ready',plan=?,receipt=? WHERE place=? AND attempt=?",
            JSON.stringify(plan),
            receipt,
            id,
            attempt,
          );
          change("UPDATE places SET state='saved',saved_at=? WHERE id=?", Date.now(), id);
        } else
          change(
            "UPDATE geometry_reviews SET stage='ready',proposal=? WHERE place=? AND attempt=?",
            proposal,
            id,
            attempt,
          );
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } catch {
      change(
        'UPDATE geometry_reviews SET stage=? WHERE place=? AND attempt=?',
        task.cancelled ? 'cancelled' : 'failed',
        id,
        attempt,
      );
    } finally {
      clearTimeout(timer);
      try {
        if (dir) await rm(dir, { recursive: true, force: true });
      } finally {
        active = null;
        release();
      }
    }
  }
  return {
    activeFor: (id) => active?.id === id,
    async handle(req, send, owner, id, action, grant) {
      const p = one(
        'SELECT state,source_archive IS NOT NULL AS retained FROM places WHERE owner=? AND id=?',
        owner,
        id,
      );
      if (!p) throw failure(404, 'Place unavailable.');
      if (!['ready', 'saved'].includes(p.state)) throw failure(409, 'The original preview is not ready.');
      if (req.method === 'GET' && !action)
        return send(200, { ...status(id), originalArchiveRetained: !!p.retained });
      if (req.method === 'GET' && /^(shell|piece-[a-z0-9-]{1,56})$/.test(action)) {
        const asset = one('SELECT glb FROM geometry_models WHERE place=? AND name=?', id, action);
        if (!asset) throw failure(404, 'Approved model unavailable.');
        return send(200, Buffer.from(asset.glb));
      }
      if (req.method === 'DELETE' && action === 'job') {
        if (active?.id !== id) throw failure(409, 'There is no active geometry job.');
        active.cancelled = true;
        active.stop?.();
        return send(202, { stage: 'cancelling' });
      }
      if (req.method !== 'POST' || !['propose', 'apply'].includes(action))
        throw failure(404, 'Unknown review action.');
      let request;
      try {
        request = JSON.parse(await body(req, 180000));
      } catch {
        throw failure(400, 'Send a bounded JSON review plan.');
      }
      const current = status(id);
      if (request?.revision !== current.revision)
        throw failure(409, 'The review changed. Reload it before applying.');
      if (action === 'propose' && current.proposal) return send(200, current);
      const plan = action === 'apply' ? request.plan : null;
      if (action === 'apply') validate(plan, current);
      if (!reserve()) throw failure(429, 'The private CPU worker is busy.');
      const task = { id, attempt: randomUUID(), cancelled: false };
      try {
        const stage = plan ? 'applying' : 'proposing';
        change(
          'INSERT INTO geometry_reviews(place,attempt,stage) VALUES(?,?,?) ON CONFLICT(place) DO UPDATE SET attempt=excluded.attempt,stage=excluded.stage',
          id,
          task.attempt,
          stage,
        );
        active = task;
        void run(task, plan, grant).catch(() => console.error('Private geometry cleanup failed.'));
        return send(202, { stage, revision: current.revision });
      } catch (error) {
        active = null;
        release();
        throw error;
      }
    },
  };
}
