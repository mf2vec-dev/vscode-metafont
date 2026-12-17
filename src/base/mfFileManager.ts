import * as vscode from 'vscode';
import { MfDefaultJobDecorationProvider, MfFileCategoryDecorationProvider } from './mfFilesTreeView';
import { ProjectFileManager } from './projectFileManager';
import * as types from './types';

export async function activateMfFileManager(ctx: vscode.ExtensionContext, projectFileManager: ProjectFileManager) {
  const mfFileManager = new MfFileManager(ctx, projectFileManager);
  projectFileManager.mfFileManager = mfFileManager;
  await mfFileManager.asyncInit();
  vscode.commands.registerCommand('vscode-metafont.refresh-metafont-files-tree-data', () => mfFileManager.refreshFromFiles());
  return mfFileManager;
}

export class MfFileManager {
  defaultJobPath: string | undefined;
  mfDefaultJobDecorationProvider: MfDefaultJobDecorationProvider | undefined;
  mfFileCategoryDecorationProvider: MfFileCategoryDecorationProvider | undefined;
  static mfFileUnknownCategory: types.MfFileCategory = { label: 'unknown category', id: types.MfFileCategoryId.unknown };
  static mfFileKnownCategories: types.MfFileCategory[] = [
    { label: 'base files', id: types.MfFileCategoryId.base },
    { label: 'parameter files', id: types.MfFileCategoryId.param },
    { label: 'driver files', id: types.MfFileCategoryId.driver },
    { label: 'program files', id: types.MfFileCategoryId.program }
  ];
  static mfFileCategories: types.MfFileCategory[] = [
    ...MfFileManager.mfFileKnownCategories, 
    MfFileManager.mfFileUnknownCategory
  ];
  mfFiles: types.MfFile[] = [];
  ctx: vscode.ExtensionContext;
  refreshCallbacks: (() => void)[] = [];

  constructor(ctx: vscode.ExtensionContext, public projectFileManager: ProjectFileManager) {
    this.ctx = ctx;

    // watch created and deleted .mf files
    const watcher = vscode.workspace.createFileSystemWatcher('**/*.{mf,me}', false, true, false);
    watcher.onDidCreate(
      (uri) => {
        if (this.mfFiles.some((file) => file.uri.toString() === uri.toString())) {
          return;
        }
        this.mfFiles.push({ uri: uri, categoryIds: [types.MfFileCategoryId.unknown] });
        this.projectFileManager.updateProjectFile(); // todo required here?
        this.callRefreshCallbacks();
      },
      undefined,
      ctx.subscriptions
    );
    watcher.onDidDelete(
      (uri) => {
        const deletedMfFileIndex = this.mfFiles.findIndex((file) => file.uri.toString() === uri.toString());
        if (deletedMfFileIndex < 0) {
          return;
        }
        this.mfFiles.splice(deletedMfFileIndex, 1);
        if (this.defaultJobPath === uri.fsPath) {
          this.setDefaultJobPath(undefined, false);
        }
        this.projectFileManager.updateProjectFile();
        this.callRefreshCallbacks();
      },
      undefined,
      ctx.subscriptions
    );

    ctx.subscriptions.push(
      vscode.commands.registerCommand(
        'vscode-metafont.set-as-default-job',
        (mfFile: types.MfFile) => this.setDefaultJobPath(mfFile.uri.fsPath)
      )
    );
  
    ctx.subscriptions.push(
      vscode.commands.registerCommand(
        'vscode-metafont.get-default-job',
        () => this.defaultJobPath
      )
    );
  }
  async asyncInit() { // constructor cannot be async
    await this.refreshFromFiles();
  }

  async refreshFromFiles() {
    const uris = await vscode.workspace.findFiles('**/*.{mf,me}');
    this.mfFiles = [];
    for (const uri of uris) {
      this.mfFiles.push({ uri: uri, categoryIds: [types.MfFileCategoryId.unknown] });
    }
    this.projectFileManager.loadProjectFile();
    this.callRefreshCallbacks();
  }

  async callRefreshCallbacks() {
    
    this.refreshCallbacks.forEach((callback) => callback());
  }

  setCategoryIds(uris: vscode.Uri[], ids: types.MfFileCategoryId[]) {
    // remove unknown from ids if it is not the only category
    if (ids.length !== 1 && !ids.includes(types.MfFileCategoryId.unknown)) {
      ids = ids.filter((id) => id !== types.MfFileCategoryId.unknown);
    }
    // apply ids
    for (const uri of uris) {
      const mfFile = this.mfFiles.find((f) => uri.toString() === f.uri.toString());
      if (mfFile !== undefined) {
        mfFile.categoryIds = ids;
      }
      this.mfFileCategoryDecorationProvider?._onDidChangeFileDecorations.fire(uri);
    }
    this.projectFileManager.updateProjectFile();
  }

  sortFilesByUri(f1: types.MfFile, f2: types.MfFile) {
    if (f1.uri < f2.uri) {
      return -1;
    }
    if (f1.uri > f2.uri) {
      return 1;
    }
    return 0;
  }

  setDefaultJobPath(path: string | undefined, persist = true) {
    if (this.defaultJobPath !== undefined) {
      this.mfDefaultJobDecorationProvider?._onDidChangeFileDecorations.fire(vscode.Uri.file(this.defaultJobPath)); // remove old
    }
    this.defaultJobPath = path;
    if (this.defaultJobPath !== undefined) {
      this.mfDefaultJobDecorationProvider?._onDidChangeFileDecorations.fire(vscode.Uri.file(this.defaultJobPath)); // set new
    }
    if (persist) {
      this.projectFileManager.updateProjectFile();
    }
  }
}