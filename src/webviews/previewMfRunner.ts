import * as childProcess from 'child_process';
import { mkdtempSync, readFileSync, readdirSync, rm } from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import * as types from '../base/types';
import { parseBackdrop, BackdropDeclaration } from './glyphBackdrop';

let previewDiagnostics: vscode.OutputChannel | undefined;

function previewError(message: string) {
  previewDiagnostics ??= vscode.window.createOutputChannel('METAFONT Preview');
  previewDiagnostics.appendLine(message);
  previewDiagnostics.show(true);
}

// MF displays non-ASCII path bytes as ^^xx in its transcript.
function decodeMfFilename(name: string) {
  return name.replace(/(?:\^\^[0-9a-f]{2})+/gi, (bytes) =>
    Buffer.from(bytes.replace(/\^\^/g, ''), 'hex').toString('utf8'));
}

export function runMfForPreview(absFilePath: string, firstLine = '', logPaths = true, createPictures = true, logLigtables = false) {
  // TODO make a temp dir only once, not every time
  const jobDir = path.dirname(absFilePath);
  const workspacePath = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(absFilePath))?.uri.fsPath;
  const mfInputs = [workspacePath, process.env.MFINPUTS ?? ''].filter((value) => value !== undefined).join(path.delimiter);
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'vscode-metafont-preview-'));
  let mf2vecFirstLine = '\\';
  if (logPaths && createPictures) {
    // add logging of paths to contour and doublepath
    // todo: picture is unknown for paths
    mf2vecFirstLine += (
      'let __mfIIvec__contour__=contour;'
      + 'let __mfIIvec__doublepath__=doublepath;'
      + 'def contour expr e=hide(message"@mf2vec@contour";show e;message"@mf2vec@";)__mfIIvec__contour__ e enddef;'
      + 'def doublepath expr e=hide(message"@mf2vec@doublepath";show e;message"@mf2vec@";)__mfIIvec__doublepath__ e enddef;'
    );
  } else if (logPaths && !createPictures) {
    // deactivate addto command, only log paths
    // todo: picture is unknown
    mf2vecFirstLine += (
      'def addto expr e=enddef;'
      + 'def also expr e=enddef;'
      + 'def contour expr e=hide(message"@mf2vec@contour";show e;message"@mf2vec@";)enddef;'
      + 'def doublepath expr e=hide(message"@mf2vec@doublepath";show e;message"@mf2vec@";)enddef;'
      + 'def withweight expr e=enddef;'
      + 'def withpen expr e=enddef;'
    );
  } else if (!logPaths && !createPictures) {
    mf2vecFirstLine += (
      'def addto expr e=enddef;'
      + 'def also expr e=enddef;'
      + 'def contour expr e=enddef;'
      + 'def doublepath expr e=enddef;'
      + 'def withweight expr e=enddef;'
      + 'def withpen expr e=enddef;'
    );
  } // else !logPaths && createPictures which is default mf
  if (logLigtables) {
    mf2vecFirstLine += (
      'let __mfIIvec__orig_hide__=hide;'
      + 'def __mfIIvec__redef_colon__='
        + 'def __mfIIvec__special_colon__='
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__showing_colon__;)'
          + '__mfIIvec__orig_colon__ '
          + 'enddef;'
        + 'save if,elseif,else,for,forsuffixes,forever;'
        + 'def if='
          + '__mfIIvec__orig_if__ '
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__special_colon__;)'
        + 'enddef;'
        + 'def elseif='
          + '__mfIIvec__orig_elseif__ '
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__special_colon__;)'
        + 'enddef;'
        + 'def else='
          + '__mfIIvec__orig_else__ '
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__special_colon__;)'
        + 'enddef;'
        + 'def for='
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__special_colon__;)'
          + '__mfIIvec__orig_for__ '
        + 'enddef;'
        + 'def forsuffixes='
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__special_colon__;)'
          + '__mfIIvec__orig_forsuffixes__ '
        + 'enddef;'
        + 'def forever='
          + '__mfIIvec__orig_hide__(let: =__mfIIvec__special_colon__;)'
          + '__mfIIvec__orig_forever__ '
        + 'enddef;'
        + 'let: =__mfIIvec__showing_colon__;'
      + 'enddef;'
      + 'def ligtable text t=message"@mf2vec@ligtable";show hppp;begingroup '
        + 'save:,::,||:,kern,=:,|=:,|=:>,=:|,=:|>,|=:|,|=:|>,|=:|>>,skipto;'
        + 'def __mfIIvec__showing_colon__=;message"@mf2vec@";message"@mf2vec@:";show enddef;'
        + 'def'+  ':: '  +'=;'+'message"@mf2vec@";message"@mf2vec@::";'    +'show enddef;'
        + 'def'+'||: '   +'=' +'message"@mf2vec@";message"@mf2vec@pp:";'   +'show enddef;'
        + 'def kern'     +'=;'+'message"@mf2vec@";message"@mf2vec@kern";'  +'show enddef;'
        + 'def'+ '=: '   +'=;'+'message"@mf2vec@";message"@mf2vec@=:";'    +'show enddef;'
        + 'def'+'|=: '   +'=;'+'message"@mf2vec@";message"@mf2vec@p=:";'   +'show enddef;'
        + 'def'+'|=:> '  +'=;'+'message"@mf2vec@";message"@mf2vec@p=:g";'  +'show enddef;'
        + 'def'+ '=:| '  +'=;'+'message"@mf2vec@";message"@mf2vec@=:p";'   +'show enddef;'
        + 'def'+ '=:|> ' +'=;'+'message"@mf2vec@";message"@mf2vec@=:pg";'  +'show enddef;'
        + 'def'+'|=:| '  +'=;'+'message"@mf2vec@";message"@mf2vec@p=:p";'  +'show enddef;'
        + 'def'+'|=:|> ' +'=;'+'message"@mf2vec@";message"@mf2vec@p=:pg";' +'show enddef;'
        + 'def'+'|=:|>> '+'=;'+'message"@mf2vec@";message"@mf2vec@p=:pgg";'+'show enddef;'
        + 'def skipto=__mfIIvec__orig_hide__(message"@mf2vec@";message"@mf2vec@skipto")enddef;'
        + '__mfIIvec__redef_colon__ '
        + 'show t;endgroup;message"@mf2vec@"'
      + 'enddef;'
    );
  } else {
    mf2vecFirstLine += (
      'def ligtable text t=enddef;'
    );
  }
  mf2vecFirstLine += (
    'def special expr e=message"@mf2vec@special";show (0,0)..cycle;show e;message"@mf2vec@";enddef;'
    + 'def numspecial expr e=message"@mf2vec@numspecial";show e;message"@mf2vec@";enddef;'
    + 'def shipout expr e=message"@mf2vec@shipout";show (0,0)..cycle;show hppp,charcode,charext,charwd,charht,chardp,charic,xoffset,yoffset,designsize,e;message"@mf2vec@";enddef;'
    + 'boolean mc_previewing;mc_previewing:=true;'
    + 'def mc_preview_backdrop(expr f,im,tl,sz,o,em,a,alpha)='
      + 'message"@mf2vec@backdrop";show (0,0)..cycle;show f,im,tl,sz,o,em,a,alpha;message"@mf2vec@";enddef;'
    + 'let __mfIIvec__input__=input;'
    + 'def input='
      + 'message"@mf2vec@input";'
      + 'scantokens("message"&char34&"@mf2vec@"&char34&";")'
      + '__mfIIvec__input__ '
    + 'enddef;'
    // not needed for preview:
    + 'def charlist text t=enddef;'
    + 'def extensible text t=enddef;'
    + 'def headerbyte text t=enddef;'
    + 'def display text t=enddef;'
    + 'def openwindow text t=enddef;'
    + 'displaying:=0;'
    + firstLine
    + 'input "' + path.basename(absFilePath) + '";'
  );
  const mfArgs = [
    '-interaction=nonstopmode',
    '-halt-on-error',
    '-output-directory=' + tmpDir,
    mf2vecFirstLine
  ];
  const result = childProcess.spawnSync( // sync since log file is needed
    'mf',
    mfArgs,
    { cwd: jobDir, env: { ...process.env, MFINPUTS: mfInputs }, maxBuffer: 32 * 1024 * 1024 }
  );

  const logFileName = readdirSync(tmpDir).filter((fn) => fn.endsWith('.log'))[0];
  if (logFileName === undefined || result.status !== 0) {
    const log = logFileName === undefined ? '' : readFileSync(path.join(tmpDir, logFileName), 'utf-8');
    const output = result.stdout?.toString() ?? '';
    const lines = (log || output).split(/\r?\n/);
    const errorIndex = lines.findIndex((line) => line.startsWith('!'));
    const diagnostic = errorIndex < 0 ? lines.slice(-30) : lines.slice(Math.max(0, errorIndex - 2), errorIndex + 30);
    previewError([absFilePath, result.error?.message ?? `MF exit: ${result.status}`, ...diagnostic].join('\n'));
    rm(tmpDir, { recursive: true }, () => {});
    return [];
  }
  const logContent = readFileSync(path.join(tmpDir, logFileName), 'utf-8');

  const logMatches = [...logContent.matchAll(/@mf2vec@(input|contour|doublepath|special|numspecial|shipout|backdrop|ligtable|::?|kern|p?=:p?(?:gg?)?|skipto)\s(.*?)\n@mf2vec@/gms)];
  let commands: types.MfCommand[] = [];
  let curAbsFilePath = absFilePath;
  const inputStack = [absFilePath];
  let lastRecordEnd = 0;
  let pendingBackdrop: BackdropDeclaration | undefined;
  let backdropError: string | undefined;
  let skiptos: {[key: number]: number[]} = {};
  for (let i = 0; i < logMatches.length; i++) {
    const logMatch = logMatches[i];
    if (logMatch === undefined || logMatch[1] === undefined || logMatch[2] === undefined) {
      continue;
    }
    // MF reports file returns as closing parentheses outside the structured
    // records. Consume runs of returns/character progress markers only.
    // Ordinary macro-only and nested inputs therefore restore the caller.
    const gap = logContent.slice(lastRecordEnd, logMatch.index);
    const progress = gap.match(/^\s*(?:(?:\[\d+\]|\))\s*)*/)?.[0] ?? '';
    const returnCount = (progress.match(/\)/g) ?? []).length;
    inputStack.length = Math.max(1, inputStack.length - returnCount);
    curAbsFilePath = inputStack.at(-1)!;
    lastRecordEnd = (logMatch.index ?? 0) + logMatch[0].length;
    const cmdName = logMatch[1];
    let cmdBody = logMatch[2];
    let cmdBodyItems = cmdBody.split(/\n>> /); // split show commands // todo keep or remove >> for every item
    const pathTraceMatch = cmdBodyItems[0]?.match(/>> Path at line (\d+):\n(.*?)\n$/s);
    let line: number;
    let pathStr: string | null;
    if (pathTraceMatch && pathTraceMatch[1] &&  pathTraceMatch[2]) {
      line = parseInt(pathTraceMatch[1], 10);
      pathStr = pathTraceMatch[2].replace(/\s/g, '');
    } else {
      line = 0;
      pathStr = null;
    }
    if (cmdName === 'input') {
      const filePathMatch = cmdBody.replace(/\r?\n|\r$/g, '').match(/^\((.*)$/);
      if (filePathMatch && filePathMatch[1]) {
        curAbsFilePath = path.resolve(jobDir, decodeMfFilename(filePathMatch[1]));
        if (curAbsFilePath !== inputStack.at(-1)) {
          inputStack.push(curAbsFilePath);
        }
      }
    } else if (cmdName === 'contour' || cmdName === 'doublepath') {
      if (pathStr) {
        const mfPath = parsePathString(pathStr, line, curAbsFilePath);
        if (mfPath) {
          commands.push(mfPath);
        }
      }
    } else if (cmdName === 'special') {
      // TODO rule ?
      let cmdInfo = cmdBodyItems[1];
      cmdInfo = cmdInfo?.slice(1, cmdInfo.length-1); // slice "s off
      if (cmdInfo !== undefined && cmdInfo[0] === ' ' && cmdInfo[1] !== undefined && ['0', '1', '2', '3', '4', '5', '6', '7', '8'].includes(cmdInfo[1])) {
        let posInt = parseInt(cmdInfo[1]);
        let dot;
        if (posInt > 4) {
          posInt -= 4;
          dot = false;
        } else {
          dot = true;
        }
        let pos;
        switch (posInt) {
        case 0:
        default:
          pos = 'auto';
          break;
        case 1:
          pos = 'top';
          break;
        case 2:
          pos = 'lft';
          break;
        case 3:
          pos = 'rt';
          break;
        case 4:
          pos = 'bot';
          break;
        }
        const logMatchesIp1 = logMatches[i+1];
        const logMatchesIp2 = logMatches[i+2];
        if (
          logMatchesIp1 !== undefined
          && logMatchesIp1[1] === 'numspecial'
          && logMatchesIp1[2] !== undefined
          && logMatchesIp2 !== undefined
          && logMatchesIp2[1] === 'numspecial'
          && logMatchesIp2[2] !== undefined
        ) {
          const x = parseFloat(logMatchesIp1[2].slice(3)); // slice '>> ' off
          const y = parseFloat(logMatchesIp2[2].slice(3)); // slice '>> ' off
          let label: types.MfLabel = {
            type: 'label',
            line: line,
            filePath: curAbsFilePath,
            dot: dot,
            x: x,
            y: y,
            pos: pos,
            text: cmdInfo.slice(2) // slice space and position number off
          };
          commands.push(label);
          i += 2;
        }
      }
    } else if (cmdName === 'backdrop') {
      try {
        if (pendingBackdrop) { throw new Error('Only one backdrop per glyph is supported'); }
        pendingBackdrop = parseBackdrop(cmdBodyItems.slice(1), curAbsFilePath);
      } catch (error) {
        backdropError = curAbsFilePath + ": " + (error instanceof Error ? error.message : String(error));
      }
    } else if (cmdName === 'shipout') {
      cmdBodyItems = cmdBodyItems.slice(1); // slice first item (path with line number) off
      if (cmdBodyItems[0] === undefined || cmdBodyItems[1] === undefined || cmdBodyItems[2] === undefined || cmdBodyItems[3] === undefined || cmdBodyItems[4] === undefined || cmdBodyItems[5] === undefined || cmdBodyItems[6] === undefined || cmdBodyItems[7] === undefined || cmdBodyItems[8] === undefined || cmdBodyItems[9] === undefined || cmdBodyItems[10] === undefined) {
        continue;
      }
      const hppp = parseFloat(cmdBodyItems[0]);
      const shipout: types.MfShipout = {
        type: 'shipout',
        line: line,
        filePath: curAbsFilePath,
        charcode: parseFloat(cmdBodyItems[1]),
        charext: parseFloat(cmdBodyItems[2]),
        charwd: hppp*parseFloat(cmdBodyItems[3]),
        charht: hppp*parseFloat(cmdBodyItems[4]),
        chardp: hppp*parseFloat(cmdBodyItems[5]),
        charic: hppp*parseFloat(cmdBodyItems[6]),
        xoffset: parseFloat(cmdBodyItems[7]),
        yoffset: parseFloat(cmdBodyItems[8]),
        pixelsPerEm: hppp * parseFloat(cmdBodyItems[9]),
        picture: parsePictureString(cmdBodyItems[10], line, curAbsFilePath)
      };
      if (pendingBackdrop) { shipout.backdrop = pendingBackdrop; }
      if (backdropError) { shipout.backdropError = backdropError; }
      pendingBackdrop = undefined;
      backdropError = undefined;
      commands.push(shipout);
    } else if (cmdName === 'ligtable') {
      const kerns: types.MfLigtable['kerns'] = [];
      const ligs: types.MfLigtable['ligs'] = [];
      const tmpList: number[] = [];
      let lastCmdBody: string;
      if (cmdBodyItems[0] === undefined) {
        continue;
      }
      cmdBodyItems[0] = cmdBodyItems[0].slice(3);
      const hppp = parseInt(cmdBodyItems[0], 10);
      cmdBodyItems = cmdBodyItems.slice(1);
      for (i++; i < logMatches.length; i++) {
        const logMatch = logMatches[i];
        if (logMatch === undefined || logMatch[1] === undefined || logMatch[2] === undefined) {
          continue;
        }
        const cmdName = logMatch[1];
        lastCmdBody = cmdBodyItems.at(-1)!;
        cmdBodyItems = logMatch[2].slice(3).split(/\n>> /);
        if (cmdBodyItems[0] === undefined) {
          continue;
        }
        cmdBody = cmdBodyItems[0];
        if (cmdName === ':') {
          tmpList.push(toCharCode(lastCmdBody));
        } else if (cmdName === 'kern') {
          const kern = parseFloat(cmdBody);
          const char2 = toCharCode(lastCmdBody);
          kerns.push(
            ...tmpList.map((char1) => {
              const k: [number, number, number, number] = [char1, char2, kern, kern*hppp];
              return k;
            })
          );
        } else if (['=:', 'p=:', 'p=:g', '=:p', '=:pg', 'p=:p', 'p=:pg', 'p=:pgg'].includes(cmdName)) {
          const ligType = cmdName.replace('p', '|').replace('g', '>');
          const ligChar = toCharCode(cmdBody);
          const char2 = toCharCode(lastCmdBody);
          ligs.push(
            ...tmpList.map((char1) => {
              const l: [number, number, string, number] = [char1, char2, ligType, ligChar];
              return l;
            })
          );
        } else if (cmdName === 'skipto') {
          skiptos[parseInt(cmdBody)] = tmpList;
        } else if (cmdName === '::') {
          const savedTmpList = skiptos[parseInt(lastCmdBody)];
          if (savedTmpList !== undefined) {
            tmpList.push(...savedTmpList);
          }
        } else {
          i--; // outer loop will increase again
          break;
        }
      }
      const ligtable: types.MfLigtable = {
        type: 'ligtable',
        line: line,
        filePath: curAbsFilePath,
        kerns: kerns,
        ligs: ligs
      };
      commands.push(ligtable);
    }
  }

  // remove tmpDir with log file
  rm(tmpDir, { recursive: true }, () => {});

  return commands;
}

export function parsePathString(pathStr: string, line: number, curFilePath: string): types.MfPathData | undefined {
  pathStr = pathStr.replace(/\s/g, '');
  const pathMatch = pathStr.match(/\((-?[\d\.]+),(-?[\d\.]+)\)((?:\.\.controls\(.*?\)and\(.*?\)\.\.\(.*?\))+)(?:..controls\((-?[-\d\.]+),(-?[-\d\.]+)\)and\((-?[\d\.]+),(-?[\d\.]+)\)\.\.cycle)?/);
  if (pathMatch && pathMatch[1] && pathMatch[2]) {
    const moveTo: [number, number] = [parseFloat(pathMatch[1]), parseFloat(pathMatch[2])];
    const bezierCurveTosStr = pathMatch[3];
    if (bezierCurveTosStr === undefined) {
      return;
    }
    let cycle: {cp1: [number, number]; cp2: [number, number]} | undefined;
    if (pathMatch[4] && pathMatch[5] && pathMatch[6] && pathMatch[7]) {
      cycle = {
        cp1: [parseFloat(pathMatch[4]), parseFloat(pathMatch[5])],
        cp2: [parseFloat(pathMatch[6]), parseFloat(pathMatch[7])]
      };
    } else {
      cycle = undefined;
    }
    let bezierCurveTos: types.BezierCurveTo[] = [];
    const cubicTosMatches = bezierCurveTosStr.matchAll(/\.\.controls\(([-\d\.]+),([-\d\.]+)\)and\(([-\d\.]+),([-\d\.]+)\)\.\.\(([-\d\.]+),([-\d\.]+)\)/g);
    for (const bezierCurveTosMatch of cubicTosMatches) {
      if (bezierCurveTosMatch[1] === undefined || bezierCurveTosMatch[2] === undefined || bezierCurveTosMatch[3] === undefined || bezierCurveTosMatch[4] === undefined || bezierCurveTosMatch[5] === undefined || bezierCurveTosMatch[6] === undefined) {
        continue;
      }
      bezierCurveTos.push({
        cp1: [parseFloat(bezierCurveTosMatch[1]), parseFloat(bezierCurveTosMatch[2])],
        cp2: [parseFloat(bezierCurveTosMatch[3]), parseFloat(bezierCurveTosMatch[4])],
        end: [parseFloat(bezierCurveTosMatch[5]), parseFloat(bezierCurveTosMatch[6])]
      });
    }
    let mfPath: types.MfPathData = {
      type: 'path',
      line: line,
      filePath: curFilePath,
      moveTo: moveTo,
      bezierCurveTos: bezierCurveTos,
      cycle: cycle
    };
    return mfPath;
  }
}

export function parsePictureString(pictureStr: string, line: number, curFilePath: string): types.MfPicture | undefined {
  pictureStr = pictureStr.replaceAll('\n ', ' ');
  const rowStrings = pictureStr.split('\n');
  let picEdges: types.MfPicture['edges'] = {};
  for (const rowStr of rowStrings) {
    const rowMatch = rowStr.match(/row (-?\d+): (.*)$/);
    if (rowMatch && rowMatch[1] && rowMatch[2]) {
      const rowNum = parseInt(rowMatch[1]);
      const rowEdgesStr = rowMatch[2];
      const rowEdgeMatches = rowEdgesStr.matchAll(/(-?\d+)(\++|-+)/g);
      let rowEdges: types.MfPicture['edges']['row'] = {};
      for (const edgeMatch of rowEdgeMatches) {
        if (edgeMatch[1] === undefined || edgeMatch[2] === undefined) {
          continue;
        }
        const colNum = parseInt(edgeMatch[1]);
        const edgesStr = edgeMatch[2];
        const edges = edgesStr.length * (edgesStr[0] === '-' ? -1 : 1);
        if (rowEdges[colNum] !== undefined) {
          rowEdges[colNum] += edges;
        } else {
          rowEdges[colNum] = edges;
        }
      }
      picEdges[rowNum] = rowEdges;
    }
  }
  const mfPicture: types.MfPicture = {
    type: 'picture',
    line: line,
    filePath: curFilePath,
    edges: picEdges
  };
  return mfPicture;
}

function toCharCode(charOrCode: string) {
  if (charOrCode[0] === '"') {
    // charOrCode is char
    const char = charOrCode.slice(1, -1); // remove "s
    return char.charCodeAt(0);
  }
  return parseInt(charOrCode, 10);
}
