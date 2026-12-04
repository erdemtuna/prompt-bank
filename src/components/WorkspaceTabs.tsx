import {
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuButton,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tab,
  TabList,
  makeStyles,
  mergeClasses
} from '@fluentui/react-components';
import { ChevronDownRegular, DismissRegular, FolderOpenRegular, HistoryRegular } from '@fluentui/react-icons';
import { Fragment } from 'react';
import type { WorkspaceSummaryDto } from '../data/desktopClient';
import { useControlStyles } from './controlStyles';

export type TabDescriptor = { id: string; label: string; closable: boolean; busy: boolean };

type Props = {
  tabs: TabDescriptor[];
  activeTabId: string;
  recents: WorkspaceSummaryDto[];
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onOpenFolder: () => void;
  onOpenRecent: (id: string) => void;
  onForgetRecent: (id: string) => void;
};

const useStyles = makeStyles({
  bar: {
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: '1360px',
    margin: '0 auto',
    padding: '0 40px 8px',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    overflowX: 'auto',
    '@media (max-width: 900px)': { padding: '0 20px 8px' }
  },
  tabs: { flexShrink: 0 },
  spacer: { flex: 1, minWidth: '8px' },
  actions: { display: 'flex', gap: '6px', flexShrink: 0, alignItems: 'center' },
  divider: { width: '1px', height: '18px', margin: '0 4px', backgroundColor: 'var(--sw-rule-strong)' },
  menuButton: { '& .fui-MenuButton__menuIcon, & .fui-MenuButton__menuIcon svg': { width: '12px', height: '12px', fontSize: '12px' } }
});

export function WorkspaceTabs({
  tabs,
  activeTabId,
  recents,
  onSelectTab,
  onCloseTab,
  onOpenFolder,
  onOpenRecent,
  onForgetRecent
}: Props) {
  const styles = useStyles();
  const controls = useControlStyles();
  const activeTab = tabs.find((tab) => tab.id === activeTabId);

  return (
    <div className={styles.bar}>
      <TabList
        className={styles.tabs}
        selectedValue={activeTabId}
        onTabSelect={(_event, data) => onSelectTab(data.value as string)}
        aria-label="Open workspaces"
      >
        {tabs.map((tab) => (
          <Tab key={tab.id} value={tab.id}>
            {tab.busy ? `${tab.label} …` : tab.label}
          </Tab>
        ))}
      </TabList>

      <span className={styles.spacer} />

      <div className={styles.actions}>
        <Button size="small" appearance="transparent" className={controls.secondary} icon={<FolderOpenRegular />} onClick={onOpenFolder}>
          Open folder
        </Button>
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <MenuButton
              size="small"
              appearance="transparent"
              className={mergeClasses(controls.subtle, styles.menuButton)}
              icon={<HistoryRegular />}
              menuIcon={<ChevronDownRegular />}
            >
              Recent folders
            </MenuButton>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              {recents.length === 0 ? (
                <MenuItem disabled>No recent folders</MenuItem>
              ) : (
                recents.map((recent, index) => (
                  <Fragment key={recent.id}>
                    {index > 0 ? <MenuDivider /> : null}
                    <MenuItem onClick={() => onOpenRecent(recent.id)}>Open {recent.label}</MenuItem>
                    <MenuItem onClick={() => onForgetRecent(recent.id)}>Forget {recent.label}</MenuItem>
                  </Fragment>
                ))
              )}
            </MenuList>
          </MenuPopover>
        </Menu>
        {activeTab?.closable ? (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <Button
              size="small"
              appearance="transparent"
              className={controls.subtle}
              icon={<DismissRegular />}
              aria-label={`Close ${activeTab.label}`}
              onClick={() => onCloseTab(activeTab.id)}
            >
              Close folder
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
