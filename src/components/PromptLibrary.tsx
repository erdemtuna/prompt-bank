import { Button, Input, Text, Tooltip, makeStyles, mergeClasses } from '@fluentui/react-components';
import { ArrowClockwiseRegular, ErrorCircleRegular, FilterDismissRegular, StarFilled, StarRegular } from '@fluentui/react-icons';
import { useRef } from 'react';
import type { Prompt } from '../data/schemas';
import { useControlStyles } from './controlStyles';
import { formatCount, shortcutModifier } from './promptUi';

const useStyles = makeStyles({
  panel: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    paddingTop: '24px',
    paddingRight: '32px',
    '@media (max-width: 900px)': {
      paddingRight: 0,
      paddingTop: '24px'
    },
    '@media (min-width: 901px) and (max-width: 1100px)': {
      position: 'sticky',
      top: 'calc(var(--pb-header-height, 7rem) + 0px)',
      maxHeight: 'calc(100vh - var(--pb-header-height, 7rem))',
      overflow: 'hidden'
    },
    '@media (min-width: 1101px)': {
      height: '100%',
      minHeight: 0,
      overflow: 'hidden'
    }
  },
  controls: {
    display: 'grid',
    gap: '16px',
    flexShrink: 0
  },
  search: {
    width: '100%',
    backgroundColor: 'transparent',
    '& input': {
      fontFamily: 'var(--sw-sans)',
      fontSize: '13px',
      color: 'var(--sw-ink)'
    },
    '& input::placeholder': {
      fontFamily: 'var(--sw-sans)',
      fontSize: '12px',
      color: 'var(--sw-muted)'
    }
  },
  filters: {
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: '14px',
    rowGap: '8px',
    alignItems: 'center'
  },
  filter: {
    appearance: 'none',
    border: 'none',
    background: 'none',
    padding: '2px 0',
    cursor: 'pointer',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-muted)',
    borderBottom: '2px solid transparent',
    transitionProperty: 'color, border-color',
    transitionDuration: '120ms',
    ':hover': {
      color: 'var(--sw-ink)'
    },
    ':focus-visible': {
      outline: '2px solid var(--sw-accent)',
      outlineOffset: '3px'
    },
    '::first-letter': { textTransform: 'uppercase' },
    ':disabled': {
      cursor: 'not-allowed'
    }
  },
  filterActive: {
    color: 'var(--sw-ink)',
    borderBottom: '2px solid var(--sw-accent)'
  },
  summary: {
flexShrink: 0,
    marginLeft: '8px',
    whiteSpace: 'nowrap',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-muted)',
    fontVariantNumeric: 'tabular-nums'
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    overflow: 'auto',
    minHeight: 0,
    marginTop: '16px',
    borderTop: '1px solid var(--sw-rule)'
  },
  row: {
    appearance: 'none',
    textAlign: 'left',
    cursor: 'pointer',
    width: '100%',
    boxSizing: 'border-box',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) 36px',
    columnGap: '4px',
    alignItems: 'start',
    padding: '0 6px 0 0',
    background: 'none',
    borderTop: 'none',
    borderRight: 'none',
    borderBottom: '1px solid var(--sw-rule)',
    borderLeft: '3px solid transparent',
    fontFamily: 'var(--sw-sans)',
    color: 'var(--sw-ink)',
    transitionProperty: 'background-color, border-color',
    transitionDuration: '120ms',
    ':hover': {
      backgroundColor: 'var(--sw-fill)'
    },
    ':focus-visible': {
      outline: '2px solid var(--sw-accent)',
      outlineOffset: '-2px'
    },
    '&:focus-within [data-favorite-action]': {
      opacity: 1,
      pointerEvents: 'auto'
    },
    '@media (hover: hover)': {
      '&:hover [data-favorite-action]': {
        opacity: 1,
        pointerEvents: 'auto'
      }
    }
  },
  rowSelected: {
    backgroundColor: 'var(--sw-fill)',
    borderLeft: '3px solid var(--sw-accent)',
    '@media (hover: none)': {
      '& [data-favorite-action]': {
        opacity: 1,
        pointerEvents: 'auto'
      }
    }
  },
  selectButton: {
    appearance: 'none',
    display: 'grid',
    gridTemplateColumns: '30px minmax(0, 1fr)',
    gap: '14px',
    textAlign: 'left',
    border: 'none',
    backgroundColor: 'transparent',
    padding: '14px 4px 14px 8px',
    minWidth: 0,
    color: 'inherit',
    cursor: 'pointer',
    ':focus-visible': { outline: '2px solid var(--sw-accent)', outlineOffset: '-2px' }
  },
  star: {
minWidth: '28px',
    width: '28px',
    height: '28px',
    padding: 0,
    marginTop: '10px',
    borderRadius: '2px',
    opacity: 0,
    pointerEvents: 'none',
    color: 'var(--sw-muted)',
    '& svg': { width: '16px', height: '16px', fontSize: '16px' },
    ':hover': { color: 'var(--sw-ink)', backgroundColor: 'var(--sw-fill)' },
    ':hover:active': { color: 'var(--sw-ink)', backgroundColor: 'var(--sw-fill)' },
    ':focus-visible': { outline: '2px solid var(--sw-accent)', outlineOffset: '-2px' }
  },
  starFavorite: {
    opacity: 1,
    pointerEvents: 'auto',
    color: 'var(--sw-ink)'
  },
  failed: {
    gridColumn: '1 / -1',
    padding: '0 8px 8px 52px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    '& > span': { display: 'inline-flex', alignItems: 'center', gap: '6px' },
    color: 'var(--sw-accent-strong)'
  },
  num: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    fontWeight: 500,
    lineHeight: '20px',
    color: 'var(--sw-muted)',
    fontVariantNumeric: 'tabular-nums'
  },
  numSelected: {
color: 'var(--sw-ink)',
    fontWeight: 600
  },
  body: {
    display: 'grid',
    gap: '6px',
    minWidth: 0
  },
  title: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '15px',
    fontWeight: 600,
    lineHeight: '20px',
    letterSpacing: '-0.01em',
    color: 'var(--sw-ink)'
  },
  meta: {
display: 'inline-block',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--sw-muted)',
    '::first-letter': { textTransform: 'uppercase' }
  },
  empty: {
    display: 'grid',
    gap: '12px',
    padding: '24px 14px'
  },
  emptyText: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    color: 'var(--sw-muted)'
  },
  emptyActions: {
    display: 'flex',
    gap: '6px',
    flexWrap: 'wrap'
  }
});

export type FavoriteRowState = { favorite: boolean; unsaved: boolean; pending: boolean };

type Props = {
  prompts: Prompt[];
  categories: string[];
  selectedPromptKey?: string;
  search: string;
  category: string;
  sourceFilter: string;
  sourceOptions: { value: string; label: string }[];
  showSourceFilter: boolean;
  totalPromptCount: number;
  selectedPromptHidden: boolean;
  favoritesOnly: boolean;
  favoritesLoading: boolean;
  favoriteState: (prompt: Prompt) => FavoriteRowState;
  onFavoritesChange: (value: boolean) => void;
  onToggleFavorite: (prompt: Prompt, origin: HTMLButtonElement) => void;
  onRetryFavorite: (prompt: Prompt) => void;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onSourceChange: (value: string) => void;
  onSelectPrompt: (promptKey: string) => void;
  onClearFilters: () => void;
  onShowSelectedPrompt: () => void;
};

export function PromptLibrary({
  prompts,
  categories,
  selectedPromptKey,
  search,
  category,
  sourceFilter,
  sourceOptions,
  showSourceFilter,
  totalPromptCount,
  selectedPromptHidden,
  favoritesOnly,
  favoritesLoading,
  favoriteState,
  onFavoritesChange,
  onToggleFavorite,
  onRetryFavorite,
  onSearchChange,
  onCategoryChange,
  onSourceChange,
  onSelectPrompt,
  onClearFilters,
  onShowSelectedPrompt
}: Props) {
  const styles = useStyles();
  const controls = useControlStyles();
  const selectionRefs = useRef(new Map<string, HTMLButtonElement>());
  const favoriteFilterRef = useRef<HTMLButtonElement>(null);
  const filtersAreActive = Boolean(search.trim()) || category !== 'all' || sourceFilter !== 'all' || favoritesOnly;
  const resultSummary = filtersAreActive
    ? `${prompts.length} / ${totalPromptCount} match`
    : formatCount(totalPromptCount, 'prompt');

  return (
    <section className={styles.panel} aria-label="Prompt library">
      <div className={styles.controls}>
        <Input
          appearance="underline"
          id="pb-search"
          className={styles.search}
          aria-label="Search prompts"
          placeholder={`Search  ·  ${shortcutModifier}+K`}
          value={search}
          onChange={(_, data) => onSearchChange(data.value)}
          contentAfter={
            <Text className={styles.summary} role="status" aria-live="polite" aria-atomic="true">
              {resultSummary}
              {selectedPromptHidden ? ' · selection hidden' : ''}
            </Text>
          }
        />
        {showSourceFilter ? (
          <div className={styles.filters} role="group" aria-label="Filter by source">
            {sourceOptions.map((option) => {
              const isActive = sourceFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={isActive ? `${styles.filter} ${styles.filterActive}` : styles.filter}
                  aria-pressed={isActive}
                  onClick={() => onSourceChange(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className={styles.filters} role="group" aria-label="Filter prompts">
          <button
            type="button"
            className={mergeClasses(styles.filter, !favoritesOnly && category === 'all' && styles.filterActive)}
            aria-pressed={!favoritesOnly && category === 'all'}
            onClick={() => onCategoryChange('all')}
          >
            All
          </button>
          <button
            ref={favoriteFilterRef}
            type="button"
            className={mergeClasses(styles.filter, favoritesOnly && styles.filterActive)}
            aria-pressed={favoritesOnly}
            disabled={favoritesLoading}
            onClick={() => onFavoritesChange(true)}
          >
            Favorites
          </button>
          {categories.map((item) => {
            const isActive = !favoritesOnly && category === item;
            return (
              <button
                key={item}
                type="button"
                className={isActive ? `${styles.filter} ${styles.filterActive}` : styles.filter}
                aria-pressed={isActive}
                onClick={() => onCategoryChange(item)}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.list}>
        {prompts.length === 0 ? (
          <div className={styles.empty}>
            <Text className={styles.emptyText}>No prompts match the current filters.</Text>
            <div className={styles.emptyActions}>
              <Button size="small" appearance="transparent" className={controls.secondary} icon={<FilterDismissRegular />} onClick={onClearFilters}>
                Clear filters
              </Button>
              {selectedPromptHidden ? (
                <Button size="small" appearance="transparent" className={controls.subtle} onClick={onShowSelectedPrompt}>
                  Show selected
                </Button>
              ) : null}
            </div>
          </div>
        ) : prompts.map((prompt, index) => {
          const isSelected = prompt.key === selectedPromptKey;
          const number = String(index + 1).padStart(2, '0');
          const metaParts = showSourceFilter ? [prompt.sourceLabel, prompt.category] : [prompt.category];
          const favorite = favoriteState(prompt);
          const starLabel = `${favorite.favorite ? 'Remove' : 'Add'} ${prompt.title} ${favorite.favorite ? 'from' : 'to'} favorites (${prompt.sourceLabel})`;
          if (prompt.kind === 'command') metaParts.push('command');

          return (
            <div
              key={prompt.key}
              className={isSelected ? `${styles.row} ${styles.rowSelected}` : styles.row}
            >
              <button
                ref={(element) => {
                  if (element) selectionRefs.current.set(prompt.key, element);
                  else selectionRefs.current.delete(prompt.key);
                }}
                type="button"
                className={styles.selectButton}
                data-prompt-select
                aria-pressed={isSelected}
                aria-current={isSelected ? 'true' : undefined}
                aria-label={`${prompt.title}${showSourceFilter ? `, ${prompt.sourceLabel}` : ''}${isSelected ? ', selected' : ''}`}
                onClick={() => onSelectPrompt(prompt.key)}
              >
                <span className={isSelected ? `${styles.num} ${styles.numSelected}` : styles.num}>{number}</span>
                <span className={styles.body}>
                  <span className={styles.title}>{prompt.title}</span>
                  <span className={styles.meta}>{metaParts.join(' · ')}</span>
                </span>
              </button>
              <Tooltip content={favorite.unsaved ? `${starLabel}. Not saved.` : starLabel} relationship="description">
                <Button
                  className={mergeClasses(styles.star, favorite.favorite && styles.starFavorite)}
                  data-favorite-action
                  appearance="subtle"
                  icon={favorite.favorite ? <StarFilled /> : <StarRegular />}
                  aria-label={starLabel}
                  aria-pressed={favorite.favorite}
                  aria-busy={favorite.pending}
                  disabled={favoritesLoading}
                  onClick={(event) => {
                    if (favoritesOnly && favorite.favorite && document.activeElement === event.currentTarget) {
                      const neighbor = prompts[index + 1] ?? prompts[index - 1];
                      if (neighbor) selectionRefs.current.get(neighbor.key)?.focus();
                      else favoriteFilterRef.current?.focus();
                    }
                    onToggleFavorite(prompt, event.currentTarget);
                  }}
                />
              </Tooltip>
              {favorite.unsaved ? (
                <div className={styles.failed}>
                  <span><ErrorCircleRegular aria-hidden="true" />Not saved</span>
                  <Button appearance="transparent" size="small" className={controls.subtle} icon={<ArrowClockwiseRegular />} onClick={() => onRetryFavorite(prompt)}>
                    Retry
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
