import * as glob from 'glob';
import * as Mocha from 'mocha';
import * as path from 'path';

export function run(): Promise<void> {
  // Create the mocha test
  const mocha = new Mocha({
    ui: 'tdd',
    color: true,
    timeout: 10e3
  });

  const testsRoot = __dirname;

  return new Promise((c, e) => {
    try {
      for (const file of glob.globSync('**/*.test.js', { cwd: testsRoot })) {
        mocha.addFile(path.resolve(testsRoot, file));
      }
      mocha.run((failures) => {
        if (failures > 0) {
          e(new Error(`${failures} tests failed.`));
        } else {
          c();
        }
      });
    } catch (err) {
      console.error(err);
      e(err);
    }
  });
}
