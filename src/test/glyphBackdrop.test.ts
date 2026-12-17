import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { loadGlyphBackdrop, parseBackdrop } from '../webviews/glyphBackdrop';

suite('Glyph backdrop', () => {
  test('uses evaluated MF geometry, preserves original SVG and confines paths', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mf backdrop '));
    try {
      const source = path.join(root, 'Foundry Sans.me');
      const file = 'Reference A.svg';
      const original = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><rect width="210" height="297"/></svg>';
      fs.writeFileSync(path.join(root, file), original);
      const items = ['"' + file + '"', '(210,297)', '(33.5,69)', '(105,109.2)',
        '(50.825,153)', '105', '13.5', '0.45'];
      const d = parseBackdrop(items, source);
      assert.deepStrictEqual(d.origin, [50.825,153]);
      assert.strictEqual(d.angle, 13.5);
      const b = loadGlyphBackdrop(d, 105, root, 2, 3)!;
      assert.strictEqual(b.scale, 1);
      assert.strictEqual(b.xoffset, 2);
      assert.strictEqual(b.yoffset, 3);
      assert.strictEqual(b.uri, 'data:image/svg+xml;base64,' + Buffer.from(original).toString('base64'));
      assert.deepStrictEqual(b.cropSize, [105,109.2]);
      assert.strictEqual(loadGlyphBackdrop(d, 210, root)!.scale, 2);
      assert.throws(() => loadGlyphBackdrop({...d, cropSize: [300,300]}, 105, root), /geometry/);
      assert.throws(() => loadGlyphBackdrop(d, undefined, root), /geometry/);
      fs.mkdirSync(path.join(root, 'face'));
      const outside = {...d, source: path.join(root, 'face', 'face.mf'), file: '../' + file};
      assert.throws(() => loadGlyphBackdrop(outside, 105, path.dirname(outside.source)), /inside the workspace/);
      assert.strictEqual(loadGlyphBackdrop(outside, 105, root)!.scale, 1);
      assert.throws(() => loadGlyphBackdrop({...d, file: 'missing.svg'}, 105, root),
        (error: Error) => error.message.startsWith(source + ': ') && error.message.includes('missing.svg'));
      assert.strictEqual(fs.readFileSync(path.join(root,file),'utf8'),original);
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });
});
