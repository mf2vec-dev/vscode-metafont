import * as fs from 'fs';
import * as path from 'path';

type Pair = [number, number];
export type BackdropDeclaration = {
  file: string;
  source: string;
  imageSize: Pair;
  cropOrigin: Pair;
  cropSize: Pair;
  origin: Pair;
  imageUnitsPerEm: number;
  angle: number;
  opacity: number;
};
export type GlyphBackdrop = BackdropDeclaration & {
  uri: string;
  scale: number;
  xoffset: number;
  yoffset: number;
};

const imageTypes: {[extension: string]: string} = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml'
};

// Input is MF's evaluated show output, not a second source-language parser.
export function parseBackdrop(items: string[], source: string): BackdropDeclaration {
  const pair = (s: string | undefined): Pair => {
    const m = /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(s || '');
    if (!m) { throw new Error('Expected a backdrop coordinate pair'); }
    return [Number(m[1]), Number(m[2])];
  };
  const quoted = items[0]?.replace(/\r?\n/g, '');
  if (items.length !== 8 || !quoted?.startsWith('"') || !quoted.endsWith('"')) {
    throw new Error('Invalid MF backdrop record');
  }
  const file = quoted.slice(1, -1).replace(/(?:\^\^[0-9a-f]{2})+/gi, bytes =>
    Buffer.from(bytes.replace(/\^\^/g, ''), 'hex').toString('utf8'));
  return {
    file, source, imageSize: pair(items[1]), cropOrigin: pair(items[2]),
    cropSize: pair(items[3]), origin: pair(items[4]),
    imageUnitsPerEm: Number(items[5]), angle: Number(items[6]), opacity: Number(items[7])
  };
}

export function loadGlyphBackdrop(d: BackdropDeclaration, pixelsPerEm: number | undefined,
  workspace?: string, xoffset = 0, yoffset = 0): GlyphBackdrop {
  try {
    return loadBackdrop(d, pixelsPerEm, workspace, xoffset, yoffset);
  } catch (error) {
    throw new Error(d.source + ": " + (error instanceof Error ? error.message : String(error)));
  }
}

function loadBackdrop(d: BackdropDeclaration, pixelsPerEm: number | undefined,
  workspace: string | undefined, xoffset: number, yoffset: number): GlyphBackdrop {
  const {file, source, imageSize, cropOrigin, cropSize, origin, imageUnitsPerEm, angle, opacity} = d;
  if (!file || path.isAbsolute(file) || /^[a-zA-Z]:/.test(file)) {
    throw new Error('Backdrop requires a relative image path');
  }
  if (![...imageSize, ...cropOrigin, ...cropSize, ...origin, imageUnitsPerEm, angle, opacity,
    xoffset, yoffset].every(Number.isFinite) ||
    imageSize.some(v => v <= 0) || cropSize.some(v => v <= 0) ||
    cropOrigin.some(v => v < 0) ||
    cropOrigin[0] + cropSize[0] > imageSize[0] + 0.001 ||
    cropOrigin[1] + cropSize[1] > imageSize[1] + 0.001 ||
    imageUnitsPerEm <= 0 || opacity < 0 || opacity > 1 ||
    pixelsPerEm === undefined || !Number.isFinite(pixelsPerEm) || pixelsPerEm <= 0) {
    throw new Error('Invalid backdrop geometry, crop, opacity or MF design size');
  }
  const root = fs.realpathSync(workspace || path.dirname(source));
  let resolved: string;
  try {
    resolved = fs.realpathSync(path.resolve(path.dirname(source), file));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error("Backdrop image not found: " + file);
    }
    throw error;
  }
  const relative = path.relative(root, resolved);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Backdrop image must be inside the workspace');
  }
  const mime = imageTypes[path.extname(resolved).toLowerCase()];
  if (!mime) { throw new Error('Backdrop requires PNG, JPEG, WebP or SVG'); }
  const stat = fs.statSync(resolved);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) {
    throw new Error('Backdrop image must be a regular file of at most 8 MiB');
  }
  // SVG is loaded as an image, not injected as markup. Browser image mode
  // disables SVG scripting and external resource references.
  const uri = 'data:' + mime + ';base64,' + fs.readFileSync(resolved).toString('base64');
  return {...d, uri, scale: pixelsPerEm / imageUnitsPerEm, xoffset, yoffset};
}
