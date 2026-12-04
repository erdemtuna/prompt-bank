import { Button, FluentProvider, Text, makeStyles, mergeClasses, webLightTheme, type Theme } from '@fluentui/react-components';
import { ArrowClockwiseRegular, ArrowSyncRegular } from '@fluentui/react-icons';
import { useControlStyles } from './components/controlStyles';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { EmptyPrompts } from './components/EmptyPrompts';
import { WorkspaceTabs } from './components/WorkspaceTabs';
import { WorkspaceView } from './components/WorkspaceView';
import { FavoritesFeedback } from './components/FavoritesFeedback';
import { createFavoritesStorage } from './data/favoritesStorage';
import { useFavorites } from './hooks/useFavorites';
import { builtinPresetsRaw, builtinPromptSources, resolvePromptsForApp, type PromptSourceInput } from './data/loaders';
import {
  getAppVersion,
  isDesktop,
  listWorkspaces,
  openWorkspace,
  pickWorkspace,
  readActiveWorkspace,
  readGlobalPrompts,
  removeWorkspace,
  setActiveWorkspace,
  setWindowTitle,
  toCommandError,
  type WorkspaceSummaryDto
} from './data/desktopClient';

const SANS = "'Hanken Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const ACCENT = '#e5391c';
const ACCENT_HOVER = '#cf2f14';
const ACCENT_PRESSED = '#b32910';

const swissTheme: Theme = {
  ...webLightTheme,
  fontFamilyBase: SANS,
  fontFamilyMonospace: SANS,
  colorBrandBackground: ACCENT,
  colorBrandBackgroundHover: ACCENT_HOVER,
  colorBrandBackgroundPressed: ACCENT_PRESSED,
  colorBrandBackgroundSelected: ACCENT,
  colorCompoundBrandBackground: ACCENT,
  colorCompoundBrandBackgroundHover: ACCENT_HOVER,
  colorCompoundBrandBackgroundPressed: ACCENT_PRESSED,
  colorCompoundBrandStroke: ACCENT,
  colorCompoundBrandStrokeHover: ACCENT_HOVER,
  colorCompoundBrandStrokePressed: ACCENT_PRESSED,
  colorBrandStroke1: ACCENT,
  colorBrandStroke2: ACCENT,
  colorBrandForeground1: ACCENT,
  colorBrandForeground2: ACCENT_HOVER,
  colorNeutralForegroundOnBrand: '#ffffff',
  colorStrokeFocus2: ACCENT
};

const useStyles = makeStyles({
  app: {
    minHeight: '100vh',
    backgroundColor: 'var(--sw-paper)',
    color: 'var(--sw-ink)',
    fontFamily: 'var(--sw-sans)',
    '@media (min-width: 1101px)': {
      height: '100vh',
      minHeight: 0,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }
  },
  accentBar: { flexShrink: 0, height: '3px', backgroundColor: 'var(--sw-accent)' },
  masthead: {
    position: 'sticky',
    top: 0,
    zIndex: 20,
    flexShrink: 0,
    backgroundColor: 'var(--sw-paper)',
    borderBottom: '1px solid var(--sw-rule)'
  },
  mastheadInner: {
    boxSizing: 'border-box',
    width: '100%',
    minWidth: 0,
    maxWidth: '1360px',
    margin: '0 auto',
    padding: '12px 40px',
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: '20px',
    '@media (max-width: 900px)': { padding: '11px 20px' },
    '@media (max-width: 380px)': { padding: '10px 12px', gap: '10px' }
  },
  brand: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '16px',
    minWidth: 0,
    flex: 1
  },
  brandLockup: {
    display: 'inline-flex',
    alignItems: 'baseline',
    gap: '8px',
    flexShrink: 0
  },
  wordmark: {
    margin: 0,
    fontFamily: 'var(--sw-sans)',
    fontWeight: 800,
    fontSize: '20px',
    lineHeight: 1,
    letterSpacing: '-0.02em',
    textTransform: 'uppercase',
    color: 'var(--sw-ink)'
  },
  version: {
    flexShrink: 0,
    fontFamily: 'var(--sw-sans)',
    fontWeight: 600,
    fontSize: '11px',
    lineHeight: 1,
    color: 'var(--sw-muted)',
    fontVariantNumeric: 'tabular-nums'
  },
  tagline: {
    minWidth: 0,
    flex: 1,
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    textOverflow: 'ellipsis',
    fontFamily: 'var(--sw-sans)',
    fontWeight: 500,
    fontSize: '13px',
    color: 'var(--sw-muted)',
    '@media (max-width: 720px)': { display: 'none' }
  },
  mastheadActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '18px',
    flexShrink: 0
  },
  notice: {
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: '1360px',
    margin: '0 auto',
    padding: '10px 40px',
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    color: 'var(--sw-accent-strong)',
    '@media (max-width: 900px)': { padding: '10px 20px' }
  },
  main: {
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: '1360px',
    margin: '0 auto',
    display: 'grid',
    gridTemplateColumns: 'minmax(300px, 360px) minmax(0, 1fr)',
    alignItems: 'start',
    padding: '0 40px 40px',
    '@media (min-width: 1101px)': {
      flex: 1,
      minHeight: 0,
      alignItems: 'stretch',
      padding: '0 40px 28px',
      overflow: 'hidden'
    },
    '@media (max-width: 900px)': { gridTemplateColumns: '1fr', padding: '0 20px 40px' }
  }
});

type LoadState = 'loading' | 'ready' | 'error';

type Tab = {
  id: string;
  kind: 'library' | 'folder';
  label: string;
  folderSource?: PromptSourceInput;
  state: LoadState;
  error?: string;
  selectedKey?: string;
  loadSeq?: number;
};

const builtinSource = builtinPromptSources();
const presetsRaw = builtinPresetsRaw();
const LIBRARY_TAB: Tab = { id: 'library', kind: 'library', label: 'Library', state: 'ready' };

export default function App() {
  const styles = useStyles();
  const controls = useControlStyles();
  const desktop = isDesktop();
  const favoritesStorage = useMemo(createFavoritesStorage, [desktop]);
  const favorites = useFavorites(favoritesStorage);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [globalSource, setGlobalSource] = useState<PromptSourceInput | null>(null);
  const [tabs, setTabs] = useState<Tab[]>([LIBRARY_TAB]);
  const [activeTabId, setActiveTabId] = useState<string>('library');
  const [recents, setRecents] = useState<WorkspaceSummaryDto[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [activeRestored, setActiveRestored] = useState(false);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');

  const loadSeqRef = useRef(0);
  const headerRef = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    const node = headerRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setHeaderHeight(entry.target.getBoundingClientRect().height));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!desktop) return;
    let cancelled = false;
    getAppVersion().then((version) => {
      if (!cancelled) setAppVersion(version);
    });
    return () => {
      cancelled = true;
    };
  }, [desktop]);

  useEffect(() => {
    if (!desktop) return;
    let cancelled = false;
    readGlobalPrompts()
      .then((source) => {
        if (!cancelled) setGlobalSource(source);
      })
      .catch((error) => {
        if (!cancelled) setNotice(`Global prompts could not load: ${toCommandError(error).message}`);
      });
    // Restore the folder tab that was active when the app last closed. The
    // active tab is only persisted after this read settles, so the initial
    // Library tab can never overwrite the remembered value.
    Promise.all([listWorkspaces().catch(() => [] as WorkspaceSummaryDto[]), readActiveWorkspace().catch(() => null)])
      .then(([list, activeId]) => {
        if (cancelled) return;
        setRecents(list);
        if (!activeId) return;
        const label = list.find((entry) => entry.id === activeId)?.label ?? 'workspace';
        setTabs((prev) => (prev.some((tab) => tab.id === activeId) ? prev : [...prev, { id: activeId, kind: 'folder', label, state: 'loading' }]));
        setActiveTabId((prev) => (prev === 'library' ? activeId : prev));
        loadFolderInto(activeId).then((result) => {
          if (cancelled || result.ok) return;
          setTabs((prev) => prev.filter((tab) => tab.id !== activeId));
          setActiveTabId((prev) => (prev === activeId ? 'library' : prev));
          setNotice(`Your last folder, ${label}, could not be reopened: ${result.error}`);
          setActiveWorkspace(null).catch(() => {});
        });
      })
      .finally(() => {
        if (!cancelled) setActiveRestored(true);
      });
    return () => {
      cancelled = true;
    };
  }, [desktop]);

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const activeTabKind = activeTab.kind;

  useEffect(() => {
    if (!desktop || !activeRestored) return;
    setActiveWorkspace(activeTabKind === 'folder' ? activeTabId : null).catch(() => {});
  }, [desktop, activeRestored, activeTabId, activeTabKind]);

  // Ctrl/Cmd+K jumps to the index search from anywhere, including from inside a
  // composer field, so filtering never requires reaching for the mouse.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      const input = document.getElementById('pb-search') as HTMLInputElement | null;
      input?.focus();
      input?.select();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!desktop) return;
    const title = activeTab.kind === 'library' ? 'Prompt Bank' : `Prompt Bank: ${activeTab.label}`;
    setWindowTitle(title).catch(() => {});
  }, [desktop, activeTab.id, activeTab.kind, activeTab.label]);

  const data = useMemo(() => {
    // A folder tab is scoped to its own prompts only. Built in and global prompts
    // are the shared defaults and live in the Library tab, so a folder workspace
    // never mixes them in, and with a single source it shows no source sub-tabs.
    if (activeTab.kind === 'folder') {
      return resolvePromptsForApp(activeTab.folderSource ? [activeTab.folderSource] : [], presetsRaw);
    }
    const sources = [builtinSource];
    if (globalSource) sources.push(globalSource);
    return resolvePromptsForApp(sources, presetsRaw);
  }, [globalSource, activeTab.id, activeTab.kind, activeTab.folderSource]);

  const folderPending = activeTab.kind === 'folder' && !activeTab.folderSource;

  function setSelectedKey(key: string) {
    setTabs((prev) => prev.map((tab) => (tab.id === activeTabId ? { ...tab, selectedKey: key } : tab)));
  }

  function refreshRecents() {
    listWorkspaces()
      .then(setRecents)
      .catch(() => {});
  }

  function loadFolderInto(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;
    setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, state: 'loading', loadSeq: seq, error: undefined } : tab)));
    return openWorkspace(id)
      .then((result) => {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === id && tab.loadSeq === seq
              ? { ...tab, state: 'ready', label: result.label, folderSource: result.source }
              : tab
          )
        );
        return { ok: true } as const;
      })
      .catch((error) => {
        const message = toCommandError(error).message;
        setTabs((prev) => prev.map((tab) => (tab.id === id && tab.loadSeq === seq ? { ...tab, state: 'error', error: message } : tab)));
        return { ok: false, error: message } as const;
      });
  }

  // Prompts are files on disk, so an edit made outside the app has to be picked
  // up without a restart. Built in prompts are bundled and cannot change, so a
  // refresh re-reads the global set and the folder behind the active tab.
  function refreshPrompts() {
    if (!desktop || refreshing) return;
    setRefreshing(true);
    setNotice(null);
    const work: Promise<unknown>[] = [
      favorites.reload(),
      readGlobalPrompts()
        .then((source) => setGlobalSource(source))
        .catch((error) => setNotice(`Global prompts could not reload: ${toCommandError(error).message}`))
    ];
    if (activeTab.kind === 'folder') work.push(loadFolderInto(activeTab.id));
    Promise.all(work).finally(() => setRefreshing(false));
  }

  function openRecent(id: string) {
    if (tabs.some((tab) => tab.id === id)) {
      setActiveTabId(id);
      return;
    }
    const recent = recents.find((entry) => entry.id === id);
    setTabs((prev) => [...prev, { id, kind: 'folder', label: recent?.label ?? 'workspace', state: 'loading' }]);
    setActiveTabId(id);
    loadFolderInto(id);
  }

  function openFolder() {
    setNotice(null);
    pickWorkspace()
      .then((result) => {
        if (!result) return;
        // Bump the sequence so any in-flight open_workspace for this id cannot
        // later turn this freshly picked, ready tab into an error.
        const seq = loadSeqRef.current + 1;
        loadSeqRef.current = seq;
        setTabs((prev) => {
          if (prev.some((tab) => tab.id === result.workspaceId)) {
            return prev.map((tab) =>
              tab.id === result.workspaceId
                ? { ...tab, state: 'ready', label: result.label, folderSource: result.source, error: undefined, loadSeq: seq }
                : tab
            );
          }
          return [...prev, { id: result.workspaceId, kind: 'folder', label: result.label, folderSource: result.source, state: 'ready', loadSeq: seq }];
        });
        setActiveTabId(result.workspaceId);
        refreshRecents();
      })
      .catch((error) => setNotice(`That folder could not be opened: ${toCommandError(error).message}`));
  }

  function forgetRecent(id: string) {
    removeWorkspace(id)
      .then(setRecents)
      .catch((error) => setNotice(`That folder could not be forgotten: ${toCommandError(error).message}`));
  }

  function closeTab(id: string) {
    const index = tabs.findIndex((tab) => tab.id === id);
    const next = tabs.filter((tab) => tab.id !== id);
    setTabs(next);
    if (activeTabId === id) {
      const fallback = next[Math.max(0, index - 1)] ?? next[0];
      setActiveTabId(fallback?.id ?? 'library');
    }
  }

  return (
    <FluentProvider theme={swissTheme}>
      <div className={styles.app}>
        <div className={styles.accentBar} />
      <header className={styles.masthead} ref={headerRef}>
        <div className={styles.mastheadInner}>
          <div className={styles.brand}>
            <span className={styles.brandLockup}>
              <h1 className={styles.wordmark}>Prompt&nbsp;Bank</h1>
              {appVersion ? (
                <span className={styles.version} aria-label={`Version ${appVersion}`}>
                  v{appVersion}
                </span>
              ) : null}
            </span>
            <span className={styles.tagline}>Compose reusable prompts from Markdown</span>
          </div>
          <span className={styles.mastheadActions}>
            {desktop ? (
              <Button
                size="small"
                appearance="transparent"
                className={mergeClasses(controls.secondary, controls.busy)}
                icon={<ArrowSyncRegular />}
                onClick={refreshPrompts}
                disabled={refreshing}
                title="Re-read prompt files from disk"
              >
                {refreshing ? 'Refreshing' : 'Refresh'}
              </Button>
            ) : null}
          </span>
        </div>
        {desktop ? (
          <WorkspaceTabs
            tabs={tabs.map((tab) => ({ id: tab.id, label: tab.label, closable: tab.kind === 'folder', busy: tab.state === 'loading' }))}
            activeTabId={activeTabId}
            recents={recents}
            onSelectTab={setActiveTabId}
            onCloseTab={closeTab}
            onOpenFolder={openFolder}
            onOpenRecent={openRecent}
            onForgetRecent={forgetRecent}
          />
        ) : null}
        {notice ? (
          <div className={styles.notice} role="status">
            <span>{notice}</span>
          </div>
        ) : null}
        {activeTab.state === 'error' ? (
          <div className={styles.notice} role="alert">
            <span>This folder could not be read: {activeTab.error}</span>
            <Button size="small" appearance="transparent" className={controls.subtle} icon={<ArrowClockwiseRegular />} onClick={() => loadFolderInto(activeTab.id)}>
              Retry
            </Button>
          </div>
        ) : activeTab.state === 'loading' ? (
          <div className={styles.notice} role="status">
            <span>Loading {activeTab.label} prompts…</span>
          </div>
        ) : null}
      </header>

      <main
        className={styles.main}
        aria-label={desktop ? `${activeTab.label} workspace` : undefined}
        style={headerHeight ? ({ ['--pb-header-height']: `${headerHeight}px` } as CSSProperties) : undefined}
      >
        {folderPending ? (
          activeTab.state === 'loading' ? <Text>Loading prompts…</Text> : null
        ) : data.prompts.length === 0 ? (
          <EmptyPrompts scope={activeTab.kind === 'folder' ? 'folder' : 'library'} folderLabel={activeTab.label} />
        ) : (
          <WorkspaceView
            data={data}
            search={search}
            category={category}
            sourceFilter={sourceFilter}
            selectedPromptKey={activeTab.selectedKey}
            workspaceId={activeTab.kind === 'folder' ? activeTab.id : null}
            workspaceLabel={activeTab.label}
            favorites={favorites}
            favoritesOnly={favoritesOnly}
            onFavoritesChange={setFavoritesOnly}
            onSearchChange={setSearch}
            onCategoryChange={setCategory}
            onSourceChange={setSourceFilter}
            onSelectPrompt={setSelectedKey}
          />
        )}
      </main>
      <FavoritesFeedback failures={favorites.failures} onRetry={favorites.retry} onDismiss={favorites.dismiss} />
      </div>
    </FluentProvider>
  );
}
