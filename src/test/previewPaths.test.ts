import * as assert from 'assert';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { runMfForPreview } from '../webviews/previewMfRunner';
import { runMfTest } from '../testing/testing';

suite('METAFONT preview source paths', () => {
  for (const name of ['Foundry Sans.mf', 'Shingle candidate.me']) {
    test('preview + quoted macro input: ' + name, function () {
      this.timeout(30000);
      const folder = mkdtempSync(path.join(os.tmpdir(), 'Macrame test '));
      try {
        const file = path.join(folder, name);
        writeFileSync(path.join(folder, 'Shared macros.me'),
          'def drawStem = draw (0,0)--(w,h); enddef;\n', 'utf8');
        writeFileSync(file, [
          'mode_setup;',
          'input "Shared macros.me";',
          'beginchar("A", 5pt#, 7pt#, 0);',
          'pickup pencircle scaled .5pt;',
          'drawStem;',
          'endchar;',
          'end'
        ].join('\n'), 'utf8');
        const commands = runMfForPreview(file, 'mode:=ljfour;', true, true, true);
        const shipouts = commands.filter((command) => command.type === 'shipout');
        assert.strictEqual(shipouts.length, 1);
        assert.strictEqual(shipouts[0]?.filePath, file);
        const native = runMfTest(file, folder);
        assert.strictEqual(native.status, 0, native.stdout?.toString() ?? native.error?.message);
        assert.match(native.stdout?.toString() ?? '', /Shared macros\.me/);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });
  }
});
