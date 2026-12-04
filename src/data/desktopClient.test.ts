// @vitest-environment jsdom
import { getVersion } from '@tauri-apps/api/app';
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAppVersion,
  readFavorites,
  setFavorite,
  isDesktop,
  listWorkspaces,
  openWorkspace,
  pickWorkspace,
  promptFilePath,
  readActiveWorkspace,
  readGlobalPrompts,
  setActiveWorkspace,
  removeWorkspace,
  setWindowTitle,
  type CommandErrorDto,
  type GlobalPromptsDto,
  type OpenedWorkspaceDto,
  type PromptFileDto,
  type WorkspaceSummaryDto
} from './desktopClient';

vi.mock('@tauri-apps/api/app', () => ({ getVersion: vi.fn() }));

const getVersionMock = vi.mocked(getVersion);

afterEach(() => {
  clearMocks();
  delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  getVersionMock.mockReset();
});

describe('desktopClient', () => {
  it('invokes the narrow favorite commands and validates their snapshots', async () => {
    const reference = { source: 'builtin', workspaceId: null, promptId: 'test' } as const;
    mockIPC((cmd, args) => {
      if (cmd === 'read_favorites') return { version: 1, favorites: [] };
      if (cmd === 'set_favorite') {
        expect(args).toEqual({ reference, favorite: true });
        return { version: 1, favorites: [reference] };
      }
      throw new Error(`unexpected command ${cmd}`);
    });
    expect((await readFavorites()).favorites).toEqual([]);
    expect((await setFavorite({ reference, favorite: true })).favorites).toEqual([reference]);
  });

  it('resolves prompt file paths and persists the active workspace through narrow commands', async () => {
    const reference = { source: 'folder', workspaceId: 'ws1', relativePath: 'review/a.md' } as const;
    let active: string | null = null;
    mockIPC((cmd, args) => {
      if (cmd === 'prompt_file_path') {
        expect(args).toEqual({ reference });
        return 'C:\\code\\.prompt-bank\\review\\a.md';
      }
      if (cmd === 'set_active_workspace') {
        active = (args as { id: string | null }).id;
        return null;
      }
      if (cmd === 'read_active_workspace') return active;
      throw new Error(`unexpected command ${cmd}`);
    });
    expect(await promptFilePath(reference)).toBe('C:\\code\\.prompt-bank\\review\\a.md');
    expect(await readActiveWorkspace()).toBeNull();
    await setActiveWorkspace('ws1');
    expect(await readActiveWorkspace()).toBe('ws1');
    await setActiveWorkspace(null);
    expect(await readActiveWorkspace()).toBeNull();
  });

  it('rejects an empty native path instead of copying nothing', async () => {
    mockIPC(() => '');
    await expect(promptFilePath({ source: 'global', workspaceId: null, relativePath: 'a.md' })).rejects.toMatchObject({ kind: 'invalid_path' });
  });

  it('does not accept malformed native favorites as an empty success', async () => {
    mockIPC(() => null);
    await expect(readFavorites()).rejects.toMatchObject({ kind: 'invalid_favorite' });
  });

  it('reports desktop only when the Tauri internals are present', () => {
    expect(isDesktop()).toBe(false);
    mockIPC(() => undefined);
    expect(isDesktop()).toBe(true);
  });

  it('does not request the app version outside desktop mode', async () => {
    getVersionMock.mockResolvedValue('9.8.7');

    await expect(getAppVersion()).resolves.toBeNull();
    expect(getVersionMock).not.toHaveBeenCalled();
  });

  it('returns the normalized desktop app version', async () => {
    mockIPC(() => undefined);
    getVersionMock.mockResolvedValue(' 9.8.7 ');

    await expect(getAppVersion()).resolves.toBe('9.8.7');
    expect(getVersionMock).toHaveBeenCalledOnce();
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['whitespace', '   '],
    ['number', 51],
    ['object', {}],
    ['array', ['9.8.7']]
  ])('omits an invalid desktop app version response: %s', async (_label, value) => {
    mockIPC(() => undefined);
    getVersionMock.mockResolvedValue(value as string);

    await expect(getAppVersion()).resolves.toBeNull();
  });

  it('omits the desktop app version when lookup rejects', async () => {
    mockIPC(() => undefined);
    getVersionMock.mockRejectedValue(new Error('version unavailable'));

    await expect(getAppVersion()).resolves.toBeNull();
  });

  it('maps global prompts into a global source input', async () => {
    mockIPC((cmd) => {
      if (cmd === 'read_global_prompts') {
        return { files: [{ relativePath: 'review/a.md', contents: 'A' }] };
      }
      throw new Error(`unexpected command ${cmd}`);
    });

    const input = await readGlobalPrompts();
    expect(input.source).toBe('global');
    expect(input.sourceLabel).toBe('Global');
    expect(input.files).toEqual({ 'review/a.md': 'A' });
  });

  it('maps an opened workspace into a folder source keyed by workspace id', async () => {
    mockIPC((cmd, args) => {
      if (cmd === 'open_workspace') {
        expect(args).toEqual({ id: 'ws1' });
        return { workspaceId: 'ws1', label: 'proj', files: [{ relativePath: 'x.md', contents: 'X' }] };
      }
      throw new Error(`unexpected command ${cmd}`);
    });

    const opened = await openWorkspace('ws1');
    expect(opened.workspaceId).toBe('ws1');
    expect(opened.label).toBe('proj');
    expect(opened.source).toEqual({
      source: 'folder',
      sourceLabel: 'Folder',
      instanceId: 'ws1',
      files: { 'x.md': 'X' }
    });
  });

  it('returns null when the folder picker is cancelled', async () => {
    mockIPC((cmd) => (cmd === 'pick_workspace' ? null : undefined));
    expect(await pickWorkspace()).toBeNull();
  });

  it('passes the id when removing a workspace and returns the updated list', async () => {
    mockIPC((cmd, args) => {
      if (cmd === 'remove_workspace') {
        expect(args).toEqual({ id: 'ws2' });
        return [{ id: 'ws1', label: 'a', displayPath: '/a', lastOpened: null }];
      }
      throw new Error(`unexpected command ${cmd}`);
    });

    const list = await removeWorkspace('ws2');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('ws1');
  });

  it('rejects when a command errors', async () => {
    mockIPC(() => {
      throw { kind: 'symlink', message: 'A symlink was found.' };
    });
    await expect(listWorkspaces()).rejects.toBeDefined();
  });

  it('invokes set_window_title with the title', async () => {
    const spy = vi.fn();
    mockIPC((cmd, args) => {
      spy(cmd, args);
      return undefined;
    });

    await setWindowTitle('Prompt Bank: proj');
    expect(spy).toHaveBeenCalledWith('set_window_title', { title: 'Prompt Bank: proj' });
  });
});

describe('DTO shapes match the Rust core golden test', () => {
  it('serializes each DTO exactly like src-tauri/crates/prompt-bank-core/tests/dto.rs', () => {
    const promptFile: PromptFileDto = { relativePath: 'review/foo.md', contents: 'body' };
    expect(JSON.stringify(promptFile)).toBe('{"relativePath":"review/foo.md","contents":"body"}');

    const global: GlobalPromptsDto = { files: [{ relativePath: 'a.md', contents: 'x' }] };
    expect(JSON.stringify(global)).toBe('{"files":[{"relativePath":"a.md","contents":"x"}]}');

    const opened: OpenedWorkspaceDto = { workspaceId: 'ws1', label: 'proj', files: [] };
    expect(JSON.stringify(opened)).toBe('{"workspaceId":"ws1","label":"proj","files":[]}');

    const summary: WorkspaceSummaryDto = { id: 'ws1', label: 'proj', displayPath: '/home/u/proj', lastOpened: '123' };
    expect(JSON.stringify(summary)).toBe('{"id":"ws1","label":"proj","displayPath":"/home/u/proj","lastOpened":"123"}');

    const error: CommandErrorDto = { kind: 'symlink', message: 'A symlink was found where it is not allowed.' };
    expect(JSON.stringify(error)).toBe('{"kind":"symlink","message":"A symlink was found where it is not allowed."}');
  });
});
