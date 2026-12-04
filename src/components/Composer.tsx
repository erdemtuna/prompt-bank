import { Button, Input, Popover, PopoverSurface, PopoverTrigger, Select, Slider, Text, Textarea, Tooltip, makeStyles, mergeClasses } from '@fluentui/react-components';
import { ArrowResetRegular, CheckmarkRegular, CheckmarkCircleRegular, CopyRegular, DocumentCopyRegular, ErrorCircleRegular, InfoRegular } from '@fluentui/react-icons';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { composeModelLabel, composePrompt, initialOptionValues, initialVariableValues, normalizeOptionValues, planCompositionMarkers, promptModelRoleRequirements, type CompositionControlOrigin, type CompositionMarker, type OptionValues, type VariableValues } from '../data/composer';
import type { ModelPreset, ModelPresetVariant, ModelRoleRequirement, Prompt, PromptOption, PromptVariable, ValidationIssue } from '../data/schemas';
import { isDesktop, promptFilePath, toCommandError, type PromptFileReference } from '../data/desktopClient';
import { useControlStyles } from './controlStyles';
import { formatCount, shortcutModifier, shouldUseTextarea } from './promptUi';

const useStyles = makeStyles({
  panel: {
    display: 'grid',
    gap: '22px',
    containerName: 'composer-panel',
    containerType: 'inline-size',
    '@media (min-width: 1101px)': {
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      minHeight: 0,
      gap: '20px'
    }
  },
  header: {
    display: 'grid',
    gap: '10px',
    flexShrink: 0
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap'
  },
  title: {
    margin: 0,
    fontFamily: 'var(--sw-sans)',
    fontWeight: 700,
    fontSize: 'clamp(22px, 2.2vw, 30px)',
    lineHeight: 1.1,
    letterSpacing: '-0.02em',
    color: 'var(--sw-ink)'
  },
  metaRow: {
    display: 'inline-flex',
    flexWrap: 'wrap',
    gap: '14px',
    alignItems: 'center'
  },
  metaItem: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    fontWeight: 500,
    color: 'var(--sw-muted)',
    display: 'inline-block',
    '::first-letter': { textTransform: 'uppercase' }
  },
  metaDot: {
    width: '4px',
    height: '4px',
    backgroundColor: 'var(--sw-rule-strong)',
    borderRadius: '50%'
  },
  workspace: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) clamp(340px, 27vw, 380px)',
    gap: '28px',
    alignItems: 'start',
    borderTop: '1px solid var(--sw-rule)',
    paddingTop: '20px',
    '@media (min-width: 1101px)': {
      flex: 1,
      minHeight: 0,
      alignItems: 'stretch'
    },
    '@media (max-width: 1100px)': {
      gridTemplateColumns: '1fr',
      gap: '28px'
    },
    '@container (max-width: 707px)': {
      gridTemplateColumns: '1fr',
      alignItems: 'start',
      overflowX: 'hidden',
      overflowY: 'auto'
    }
  },
  previewColumn: {
    display: 'grid',
    gap: '14px',
    minWidth: 0,
    '@media (min-width: 1101px)': {
      display: 'flex',
      flexDirection: 'column',
      minHeight: 0
    },
    '@container (max-width: 707px)': {
      display: 'grid',
      minHeight: 'auto'
    }
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '8px',
    flexShrink: 0
  },
  feedbackRegion: {
    display: 'inline-flex',
    alignItems: 'center',
    minWidth: 0,
    marginLeft: '4px',
    // An empty live region must stay in the accessibility tree to announce the
    // next message, so it collapses instead of disappearing.
    ':empty': { marginLeft: '-8px' }
  },
  pathTooltip: {
    display: 'grid',
    gap: '2px'
  },
  pathTooltipTitle: {
    fontWeight: 600
  },
  pathTooltipPath: {
    overflowWrap: 'anywhere',
    color: 'var(--sw-muted)'
  },
  resetSurface: {
    display: 'grid',
    gap: '6px',
    maxWidth: '280px',
    padding: '12px 14px',
    borderRadius: '2px',
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px'
  },
  resetTitle: {
    fontWeight: 600,
    color: 'var(--sw-ink)'
  },
  resetBody: {
    color: 'var(--sw-muted)',
    lineHeight: 1.45
  },
  resetActions: {
    display: 'flex',
    gap: '8px',
    marginTop: '6px'
  },
  feedback: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
  },
  feedbackOk: {
    color: 'var(--sw-ink)'
  },
  feedbackErr: {
    color: 'var(--sw-accent-strong)'
  },
  disabledReason: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-muted)'
  },
  shortcutHint: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-muted)',
    whiteSpace: 'nowrap',
    '@media (max-width: 900px)': { display: 'none' }
  },
  previewFrame: {
    display: 'grid',
    gap: '10px',
    '@media (min-width: 1101px)': {
      flex: 1,
      minHeight: 0,
      display: 'flex',
      flexDirection: 'column'
    },
    '@container (max-width: 707px)': {
      display: 'grid',
      flex: 'initial',
      minHeight: 'auto'
    }
  },
  previewHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    flexShrink: 0
  },
  previewLabel: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    fontWeight: 600,
    color: 'var(--sw-ink)'
  },
  charCount: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-muted)',
    fontVariantNumeric: 'tabular-nums'
  },
  previewViewport: {
    position: 'relative',
    minHeight: 'clamp(260px, 46vh, 560px)',
    maxHeight: 'min(70vh, 720px)',
    overflow: 'auto',
    overflowAnchor: 'none',
    padding: '22px 24px',
    backgroundColor: 'var(--sw-panel)',
    border: '1px solid var(--sw-rule)',
    borderLeft: '2px solid var(--sw-ink)',
    color: 'var(--sw-ink)',
    fontFamily: 'var(--sw-sans)',
    fontSize: '14px',
    lineHeight: 1.65,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    userSelect: 'text',
    '@media (min-width: 1101px)': {
      flex: 1,
      minHeight: 0,
      maxHeight: 'none'
    },
    '@container (max-width: 707px)': {
      flex: 'initial',
      minHeight: 'clamp(260px, 46vh, 560px)',
      maxHeight: 'min(70vh, 720px)'
    }
  },
  previewContent: {
    position: 'relative',
    minWidth: 0,
    minHeight: '1.65em'
  },
  previewText: {
    margin: 0,
    minHeight: '100%',
    color: 'inherit',
    font: 'inherit',
    lineHeight: 'inherit',
    whiteSpace: 'inherit',
    overflowWrap: 'inherit'
  },
  markerLayer: {
    position: 'absolute',
    inset: '0 auto 0 -24px',
    width: '24px',
    overflow: 'hidden',
    pointerEvents: 'none',
    userSelect: 'none'
  },
  markerInteractionLayer: {
    position: 'absolute',
    inset: '0 auto 0 -24px',
    width: '24px',
    pointerEvents: 'none',
    userSelect: 'none'
  },
  markerHitTarget: {
    position: 'absolute',
    left: '2px',
    width: '20px',
    height: '20px',
    margin: 0,
    padding: 0,
    border: 0,
    backgroundColor: 'transparent',
    color: 'transparent',
    cursor: 'help',
    pointerEvents: 'auto',
    '&::after': {
      content: '""',
      position: 'absolute',
      top: '2px',
      left: '4px',
      width: '8px',
      height: '8px',
      border: '2px solid var(--sw-ink)',
      opacity: 0
    },
    ':focus-visible': {
      outline: 'none'
    },
    '&:focus-visible::after': {
      opacity: 1
    }
  },
  additionMarker: {
    position: 'absolute',
    left: '9px',
    width: '3px',
    minHeight: '1px',
    backgroundColor: 'var(--sw-accent)'
  },
  deletionMarker: {
    position: 'absolute',
    left: '6px',
    width: '10px',
    height: '3px',
    backgroundColor: 'var(--sw-accent)'
  },
  rail: {
    display: 'grid',
    gap: '24px',
    alignContent: 'start',
    minWidth: 0,
    containerType: 'inline-size',
    '@media (min-width: 1101px)': {
      minHeight: 0,
      overflowY: 'auto',
      overflowX: 'hidden',
      paddingRight: '4px',
      paddingBottom: '8px'
    },
    '@container (max-width: 707px)': {
      minHeight: 'auto',
      overflow: 'visible',
      paddingRight: 0,
      paddingBottom: 0
    }
  },
  section: {
    display: 'grid',
    gap: '16px'
  },
  eyebrow: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    fontWeight: 600,
    color: 'var(--sw-ink)',
    paddingBottom: '10px',
    borderBottom: '1px solid var(--sw-rule)'
  },
  optionList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '6px 16px',
    '@media (max-width: 640px)': {
      gridTemplateColumns: '1fr'
    }
  },
  checkRow: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
    minWidth: 0,
    '& > [data-help-trigger]': {
      marginTop: '6px'
    }
  },
  check: {
    display: 'inline-flex',
    alignItems: 'flex-start',
    gap: '12px',
    cursor: 'pointer',
    userSelect: 'none',
    padding: '6px 0',
    minWidth: 0,
    '& input:checked + span': {
      backgroundColor: 'var(--sw-accent)',
      border: '1.5px solid var(--sw-accent)',
      color: '#ffffff'
    },
    '& input:focus-visible + span': {
      outline: '2px solid var(--sw-accent)',
      outlineOffset: '2px'
    },
    ':hover span[data-box]': {
      border: '1.5px solid var(--sw-ink)'
    },
    '& input:disabled + span': {
      border: '1.5px solid var(--sw-rule)',
      backgroundColor: 'var(--sw-fill)',
      color: 'transparent'
    }
  },
  checkDisabled: {
    cursor: 'not-allowed',
    opacity: 0.58,
    ':hover span[data-box]': {
      border: '1.5px solid var(--sw-rule)'
    }
  },
  checkInput: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    padding: 0,
    margin: '-1px',
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    border: 0
  },
  checkBox: {
    flexShrink: 0,
    width: '18px',
    height: '18px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1.5px solid var(--sw-rule-strong)',
    backgroundColor: 'transparent',
    color: 'transparent',
    fontSize: '13px',
    transitionProperty: 'background-color, border-color, color',
    transitionDuration: '120ms',
    transitionTimingFunction: 'ease'
  },
  checkText: {
    minWidth: 0,
    fontFamily: 'var(--sw-sans)',
    fontSize: '14px',
    lineHeight: 1.3,
    color: 'var(--sw-ink)'
  },
  fields: {
    display: 'grid',
    gap: '20px'
  },
  workflowFields: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '18px',
    '@media (max-width: 640px)': {
      gridTemplateColumns: '1fr'
    },
    '@container (max-width: 350px)': {
      gridTemplateColumns: '1fr'
    },
    '@container composer-panel (max-width: 707px)': {
      gridTemplateColumns: '1fr'
    }
  },
  modelGroups: {
    display: 'grid',
    gap: 0,
    '& > [data-model-card] + [data-model-card]': {
      borderTop: '1px solid var(--sw-rule)',
      marginTop: '16px',
      paddingTop: '16px'
    }
  },
  modelCard: {
    display: 'grid',
    minWidth: 0
  },
  modelGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(178px, 1.6fr) repeat(2, minmax(73px, 1fr))',
    gridTemplateRows: 'auto auto',
    gap: '6px',
    '@media (max-width: 640px)': {
      gridTemplateColumns: '1fr',
      gridTemplateRows: 'none'
    },
    '@container (max-width: 335px)': {
      gridTemplateColumns: '1fr',
      gridTemplateRows: 'none'
    }
  },
  variantField: {
    display: 'grid',
    gridRow: '1 / span 2',
    gridTemplateRows: 'subgrid',
    rowGap: '6px',
    minWidth: 0,
    '@media (max-width: 640px)': {
      gridRow: 'auto / span 2'
    },
    '@container (max-width: 335px)': {
      gridRow: 'auto / span 2'
    }
  },
  variantLabel: {
    alignSelf: 'start',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--sw-muted)'
  },
  field: {
    display: 'grid',
    gap: '8px',
    minWidth: 0
  },
  helpLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    minWidth: 0,
    width: 'fit-content',
    maxWidth: '100%'
  },
  modelFieldLabel: {
    alignSelf: 'start',
    alignItems: 'flex-start',
    gap: '4px',
    '& > [data-help-trigger]': {
      marginTop: '1px'
    }
  },
  modelRoleLabel: {
    alignSelf: 'start',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--sw-muted)',
    display: 'inline-block',
    '::first-letter': { textTransform: 'uppercase' }
  },
  titleHelpLabel: {
    alignItems: 'baseline'
  },
  labelText: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    fontWeight: 500,
    color: 'var(--sw-ink)',
    display: 'inline-block',
    '::first-letter': { textTransform: 'uppercase' }
  },
  req: {
    color: 'var(--sw-accent-strong)',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px'
  },
  fieldError: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-accent-strong)',
    display: 'inline-block',
    '::first-letter': { textTransform: 'uppercase' }
  },
  underlineField: {
    width: '100%',
    minWidth: 0,
    maxWidth: '100%',
    boxSizing: 'border-box',
    backgroundColor: 'transparent',
    '& input': {
      minWidth: 0,
      maxWidth: '100%',
      fontFamily: 'var(--sw-sans)',
      fontSize: '14px',
      color: 'var(--sw-ink)'
    },
    '& select': {
      width: '100%',
      minWidth: 0,
      maxWidth: '100%',
      fontFamily: 'var(--sw-sans)',
      fontSize: '14px',
      color: 'var(--sw-ink)'
    }
  },
  modelSelectElement: {
    paddingLeft: '1px',
    paddingRight: '20px'
  },
  modelSelectIcon: {
    right: 0
  },
  textareaField: {
    width: '100%',
    borderRadius: 0,
    '& textarea': {
      fontFamily: 'var(--sw-sans)',
      fontSize: '14px',
      lineHeight: 1.5,
      color: 'var(--sw-ink)'
    }
  },
  sliderControl: {
    display: 'grid',
    gap: '6px'
  },
  slider: {
    width: '100%'
  },
  sliderValue: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '14px',
    color: 'var(--sw-ink)'
  },
  emptyInputs: {
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    color: 'var(--sw-muted)'
  },
  rawDetails: {
    display: 'grid',
    gap: '12px',
    borderTop: '1px solid var(--sw-rule)',
    paddingTop: '16px'
  },
  rawSummary: {
    cursor: 'pointer',
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    fontWeight: 600,
    color: 'var(--sw-muted)',
    ':hover': {
      color: 'var(--sw-ink)'
    }
  },
  rawTemplate: {
    margin: 0,
    whiteSpace: 'pre-wrap',
    overflow: 'auto',
    maxHeight: '220px',
    padding: '16px',
    backgroundColor: 'var(--sw-fill)',
    fontFamily: 'var(--sw-sans)',
    fontSize: '13px',
    lineHeight: 1.6,
    color: 'var(--sw-ink)'
  },
  infoTrigger: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '17px',
    height: '17px',
    flexShrink: 0,
    border: 'none',
    background: 'none',
    padding: 0,
    color: 'var(--sw-muted)',
    fontSize: '16px',
    cursor: 'help',
    ':hover': {
      color: 'var(--sw-accent-strong)'
    },
    ':focus-visible': {
      outline: '2px solid var(--sw-accent)',
      outlineOffset: '2px'
    }
  },
  tooltipContent: {
    maxWidth: '260px',
    padding: '8px 10px',
    border: 'none',
    borderRadius: '2px',
    backgroundColor: 'var(--sw-ink)',
    color: '#ffffff',
    fontFamily: 'var(--sw-sans)',
    fontSize: '12px',
    lineHeight: 1.45,
    whiteSpace: 'normal',
    filter: 'drop-shadow(0 4px 10px rgba(21, 20, 15, 0.2))'
  },
  visuallyHidden: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    padding: 0,
    margin: '-1px',
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    border: 0
  }
});

const TEXT_SCROLL_DEBOUNCE_MS = 300;
export const FEEDBACK_TIMEOUT_MS = 2500;

type Feedback = {
  kind: 'success' | 'error';
  message: string;
  /** A copy confirmation describes the clipboard, so it clears when the text changes. */
  copied?: boolean;
};

type Props = {
  prompt?: Prompt;
  presets: ModelPreset[];
  issues: ValidationIssue[];
  /** The folder workspace that owns a folder prompt, used to resolve its file path. */
  workspaceId?: string | null;
};

type ModelSelection = {
  id: string;
  source: 'none' | 'user' | 'required-default';
};

type MarkerGeometry = {
  kind: CompositionMarker['kind'];
  top: number;
  height: number;
  order: number;
  origins: string[];
  primaryOrigin?: string;
};

type PreviewActionToken = {
  id: number;
  origin: string;
};

type MarkerInteraction = {
  kind: MarkerGeometry['kind'] | 'change';
  top: number;
  height: number;
  order: number;
  origins: string[];
  primaryOrigin?: string;
};

function planMarkerInteractions(geometry: MarkerGeometry[]): MarkerInteraction[] {
  const interactions: MarkerInteraction[] = [];
  const candidates = geometry
    .map((marker) => {
      const height = Math.max(20, marker.height);
      return {
        ...marker,
        top: Math.max(0, marker.top + (marker.height - height) / 2),
        height
      };
    })
    .sort((left, right) => left.top - right.top || left.order - right.order);
  for (const marker of candidates) {
    const previous = interactions.at(-1);
    if (previous && marker.top <= previous.top + previous.height) {
      const bottom = Math.max(previous.top + previous.height, marker.top + marker.height);
      previous.top = Math.min(previous.top, marker.top);
      previous.height = bottom - previous.top;
      previous.kind = previous.kind === marker.kind ? previous.kind : 'change';
      previous.order = Math.min(previous.order, marker.order);
      previous.origins = [...new Set([...previous.origins, ...marker.origins])];
      if (marker.primaryOrigin && previous.origins.includes(marker.primaryOrigin)) {
        previous.primaryOrigin = marker.primaryOrigin;
      }
      continue;
    }
    interactions.push({
      kind: marker.kind,
      top: marker.top,
      height: marker.height,
      order: marker.order,
      origins: [...marker.origins],
      primaryOrigin: marker.primaryOrigin
    });
  }
  return interactions;
}

function controlOriginKey(origin: CompositionControlOrigin): string {
  return origin.kind === 'variable'
    ? `variable:${origin.name}`
    : origin.kind === 'option'
      ? `option:${origin.id}`
      : `model:${origin.role}`;
}

type MarkerBacktrace = {
  primary: string;
  related?: string;
  accessibleName: string;
};

function conciseMarkerValue(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (!normalized) return 'empty';
  return normalized.length <= 72 ? normalized : `${normalized.slice(0, 69)}...`;
}

function markerOriginDescription(
  prompt: Prompt,
  origin: string,
  values: VariableValues,
  optionValues: OptionValues,
  modelLabels: { model?: string; rubberDuckModel?: string }
): { kind: string; label: string; value: string } {
  if (!origin) return { kind: 'prompt', label: 'Prompt composition', value: 'changed' };
  const [kind, id] = origin.split(':', 2);
  if (kind === 'variable') {
    const variable = prompt.variables.find((candidate) => candidate.name === id);
    const value = values[id] ?? '';
    return {
      kind,
      label: variable?.label ?? id,
      value: variable?.choices?.find((choice) => choice.id === value)?.label
        ?? conciseMarkerValue(value)
    };
  }
  if (kind === 'option') {
    return {
      kind,
      label: prompt.options.find((option) => option.id === id)?.label ?? id,
      value: optionValues[id] ? 'enabled' : 'disabled'
    };
  }
  if (kind === 'model') {
    return {
      kind,
      label: prompt.modelRoles?.[id as 'model' | 'rubberDuckModel']?.label
        ?? (id === 'model' ? 'General model' : 'Alternative model'),
      value: modelLabels[id as 'model' | 'rubberDuckModel'] ?? 'No explicit model'
    };
  }
  return { kind, label: id, value: 'changed' };
}

function markerBacktrace(
  prompt: Prompt,
  marker: MarkerInteraction,
  values: VariableValues,
  optionValues: OptionValues,
  modelLabels: { model?: string; rubberDuckModel?: string }
): MarkerBacktrace {
  const primaryOrigin = marker.primaryOrigin && marker.origins.includes(marker.primaryOrigin)
    ? marker.primaryOrigin
    : marker.origins.find((origin) => origin.startsWith('option:'))
      ?? marker.origins.find((origin) => origin.startsWith('variable:'))
      ?? marker.origins[0];
  const primary = markerOriginDescription(
    prompt,
    primaryOrigin ?? '',
    values,
    optionValues,
    modelLabels
  );
  const verb = primary.kind === 'option'
    ? marker.kind === 'addition' ? 'Added' : marker.kind === 'deletion' ? 'Removed' : 'Changed'
    : 'Changed';
  const primaryLine = `${verb} by ${primary.label}: ${primary.value}`;
  const relatedDescriptions = marker.origins
    .filter((origin) => origin !== primaryOrigin)
    .map((origin) => markerOriginDescription(prompt, origin, values, optionValues, modelLabels))
    .map((origin) => `${origin.label}: ${origin.value}`);
  const related = relatedDescriptions.length > 0
    ? `Also affected by ${relatedDescriptions.join(', ')}`
    : undefined;
  return {
    primary: primaryLine,
    related,
    accessibleName: `${
      marker.kind === 'addition'
        ? 'Addition marker.'
        : marker.kind === 'deletion'
          ? 'Deletion marker.'
          : 'Addition and deletion marker.'
    } ${related ? `${primaryLine}. ${related}` : primaryLine}`
  };
}

function textBoundary(
  element: HTMLSpanElement,
  edge: 'start' | 'end',
  trimWhitespace = false,
  startOffset = 0,
  endOffset?: number
): { node: Text; offset: number } | undefined {
  const node = element.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE || node.textContent?.length === 0) return undefined;
  const text = node as Text;
  const start = Math.max(0, Math.min(startOffset, text.data.length));
  const end = Math.max(start, Math.min(endOffset ?? text.data.length, text.data.length));
  if (start === end) return undefined;
  const value = text.data.slice(start, end);
  if (edge === 'start') {
    const offset = value.search(/\S/);
    if (offset < 0 && trimWhitespace) return undefined;
    return { node: text, offset: start + (offset >= 0 ? offset : 0) };
  }
  const match = /\S(?=\s*$)/.exec(value);
  if (!match && trimWhitespace) return undefined;
  return { node: text, offset: start + (match?.index ?? value.length - 1) };
}

function rangeRectangles(
  start: { node: Text; offset: number },
  end: { node: Text; offset: number }
): DOMRect[] {
  try {
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, Math.min(end.node.data.length, end.offset + 1));
    return Array.from(range.getClientRects()).filter((rect) =>
      Number.isFinite(rect.top)
      && Number.isFinite(rect.bottom)
      && rect.height > 0
    );
  } catch {
    return [];
  }
}

function mergeVerticalRectangles(
  rectangles: Array<{ top: number; bottom: number }>,
  maximumGap = 0.5
): Array<{ top: number; height: number }> {
  const ordered = rectangles
    .filter((rect) => Number.isFinite(rect.top) && Number.isFinite(rect.bottom) && rect.bottom > rect.top)
    .sort((left, right) => left.top - right.top);
  const merged: Array<{ top: number; bottom: number }> = [];
  for (const rectangle of ordered) {
    const previous = merged.at(-1);
    if (previous && rectangle.top <= previous.bottom + maximumGap) {
      previous.bottom = Math.max(previous.bottom, rectangle.bottom);
    } else {
      merged.push({ ...rectangle });
    }
  }
  return merged.map(({ top, bottom }) => ({ top, height: bottom - top }));
}

function defaultVariantId(variants: ModelPresetVariant[] | undefined, defaultId: string | undefined): string {
  return defaultId ?? variants?.[0]?.id ?? '';
}

function initialModelLabel(
  presets: ModelPreset[],
  defaultModelId: string,
  requirement: ModelRoleRequirement
): string | undefined {
  if (requirement !== 'required') return undefined;
  const preset = presets.find((candidate) => candidate.id === defaultModelId);
  return composeModelLabel(
    preset,
    defaultVariantId(preset?.contexts, preset?.defaultContextId),
    defaultVariantId(preset?.reasoning, preset?.defaultReasoningId)
  );
}

function variantOptionText(variant: ModelPresetVariant, kind: 'context' | 'reasoning'): string {
  const label = variant.label.trim();
  // The group already names the axis, so drop a trailing "context" or "reasoning"
  // from the option text. The full label is still what gets copied.
  const trimmed = label.toLowerCase().endsWith(` ${kind}`) ? label.slice(0, -(kind.length + 1)).trim() : label;
  if (trimmed) return trimmed;
  return variant.id.charAt(0).toUpperCase() + variant.id.slice(1);
}

function variantSelection(variants: ModelPresetVariant[] | undefined, defaultId: string | undefined, current: string): string {
  if (!variants || variants.length === 0) return '';
  if (variants.some((variant) => variant.id === current)) return current;
  return defaultId ?? variants[0].id;
}

type ComposerState = {
  values: VariableValues;
  optionValues: OptionValues;
  modelSelection: ModelSelection;
  rubberDuckModelSelection: ModelSelection;
  modelContextId: string;
  modelReasoningId: string;
  rubberDuckContextId: string;
  rubberDuckReasoningId: string;
};

// The state a prompt starts in. Selecting a prompt and the reset action both
// apply it, so the two paths can never drift apart.
function initialComposerState(prompt: Prompt, presets: ModelPreset[]): ComposerState {
  const defaultModelId = prompt.defaultModelId && presets.some((preset) => preset.id === prompt.defaultModelId) ? prompt.defaultModelId : presets[0]?.id ?? '';
  const values = initialVariableValues(prompt.variables);
  const requirements = promptModelRoleRequirements(prompt);
  const modelPreset = requirements.model === 'required' ? presets.find((preset) => preset.id === defaultModelId) : undefined;
  const rubberDuckPreset = requirements.rubberDuckModel === 'required' ? presets.find((preset) => preset.id === defaultModelId) : undefined;
  return {
    values,
    optionValues: normalizeOptionValues(prompt, values, initialOptionValues(prompt.options)),
    modelSelection: initialModelSelection(requirements.model, defaultModelId),
    rubberDuckModelSelection: initialModelSelection(requirements.rubberDuckModel, defaultModelId),
    modelContextId: modelPreset ? defaultVariantId(modelPreset.contexts, modelPreset.defaultContextId) : '',
    modelReasoningId: modelPreset ? defaultVariantId(modelPreset.reasoning, modelPreset.defaultReasoningId) : '',
    rubberDuckContextId: rubberDuckPreset ? defaultVariantId(rubberDuckPreset.contexts, rubberDuckPreset.defaultContextId) : '',
    rubberDuckReasoningId: rubberDuckPreset ? defaultVariantId(rubberDuckPreset.reasoning, rubberDuckPreset.defaultReasoningId) : ''
  };
}

function sortedEntries(record: Record<string, unknown>): [string, unknown][] {
  return Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function composerStateKey(state: ComposerState): string {
  return JSON.stringify([
    sortedEntries(state.values),
    sortedEntries(state.optionValues),
    state.modelSelection.id,
    state.rubberDuckModelSelection.id,
    state.modelSelection.id ? state.modelContextId : '',
    state.modelSelection.id ? state.modelReasoningId : '',
    state.rubberDuckModelSelection.id ? state.rubberDuckContextId : '',
    state.rubberDuckModelSelection.id ? state.rubberDuckReasoningId : ''
  ]);
}

function initialModelSelection(requirement: ModelRoleRequirement, defaultModelId: string): ModelSelection {
  return requirement === 'required'
    ? { id: defaultModelId, source: 'required-default' }
    : { id: '', source: 'none' };
}

function reconcileModelSelection(
  selection: ModelSelection,
  requirement: ModelRoleRequirement,
  defaultModelId: string
): ModelSelection {
  if (requirement === 'required') {
    return selection.id
      ? selection
      : { id: defaultModelId, source: 'required-default' };
  }
  if (requirement === 'optional' && selection.source === 'required-default') {
    return { id: '', source: 'none' };
  }
  return selection;
}

function modelRoleDescription(description: string, requirement: ModelRoleRequirement): string {
  return requirement === 'optional'
    ? `${description} Select No explicit model to leave model choice to Copilot CLI and emit no model descriptor.`
    : description;
}

type ModelGroupProps = {
  styles: ComposerStyles;
  roleLabel: string;
  roleDescription: string;
  presets: ModelPreset[];
  presetId: string;
  preset: ModelPreset | undefined;
  contextId: string;
  reasoningId: string;
  allowOmission: boolean;
  placeholder: string;
  onPresetChange: (value: string) => void;
  onContextChange: (value: string) => void;
  onReasoningChange: (value: string) => void;
};

function ModelGroup({
  styles,
  roleLabel,
  roleDescription,
  presets,
  presetId,
  preset,
  contextId,
  reasoningId,
  allowOmission,
  placeholder,
  onPresetChange,
  onContextChange,
  onReasoningChange
}: ModelGroupProps) {
  const roleLabelId = useId();
  const roleDescriptionId = useId();
  const contexts = preset?.contexts ?? [];
  const reasoning = preset?.reasoning ?? [];

  return (
    <div
      className={styles.modelCard}
      data-model-card
      role="group"
      aria-labelledby={roleLabelId}
      aria-describedby={roleDescription ? roleDescriptionId : undefined}
    >
      {roleDescription ? <span id={roleDescriptionId} className={styles.visuallyHidden}>{roleDescription}</span> : null}
      <div className={styles.modelGrid}>
        <div className={styles.variantField} data-model-field="model">
          <HelpLabel
            styles={styles}
            className={styles.modelFieldLabel}
            helpText={roleDescription}
            triggerLabel={`About ${roleLabel}`}
          >
            <span id={roleLabelId} className={styles.modelRoleLabel}>{roleLabel}</span>
          </HelpLabel>
          <Select
            appearance="underline"
            className={styles.underlineField}
            select={{ className: styles.modelSelectElement }}
            icon={{ className: styles.modelSelectIcon }}
            aria-labelledby={roleLabelId}
            value={presetId}
            disabled={presets.length === 0}
            onChange={(_, data) => onPresetChange(data.value)}
          >
            {allowOmission ? <option value="">No explicit model</option> : presetId ? null : <option value="">{placeholder}</option>}
            {presets.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </Select>
        </div>
        {contexts.length > 0 ? (
          <div className={styles.variantField} data-model-field="context">
            <span className={styles.variantLabel}>Context</span>
            <Select
              appearance="underline"
              className={styles.underlineField}
              select={{ className: styles.modelSelectElement }}
              icon={{ className: styles.modelSelectIcon }}
              aria-label={`${roleLabel} context`}
              value={contextId}
              onChange={(_, data) => onContextChange(data.value)}
            >
              {contexts.map((variant) => (
                <option key={variant.id} value={variant.id}>{variantOptionText(variant, 'context')}</option>
              ))}
            </Select>
          </div>
        ) : null}
        {reasoning.length > 0 ? (
          <div className={styles.variantField} data-model-field="reasoning">
            <span className={styles.variantLabel}>Reasoning</span>
            <Select
              appearance="underline"
              className={styles.underlineField}
              select={{ className: styles.modelSelectElement }}
              icon={{ className: styles.modelSelectIcon }}
              aria-label={`${roleLabel} reasoning`}
              value={reasoningId}
              onChange={(_, data) => onReasoningChange(data.value)}
            >
              {reasoning.map((variant) => (
                <option key={variant.id} value={variant.id}>{variantOptionText(variant, 'reasoning')}</option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function formatChoiceList(labels: string[]): string {
  if (labels.length < 2) return labels[0] ?? '';
  if (labels.length === 2) return labels.join(' or ');
  return `${labels.slice(0, -1).join(', ')}, or ${labels.at(-1)}`;
}

function availabilityExplanation(prompt: Prompt, option: PromptOption): string {
  const requirements = Object.entries(option.enabledWhen ?? {}).map(([name, choiceIds]) => {
    const variable = prompt.variables.find((candidate) => candidate.name === name);
    const labels = choiceIds.map((id) => variable?.choices?.find((choice) => choice.id === id)?.label ?? id);
    return `${variable?.label ?? name} is ${formatChoiceList(labels)}`;
  });
  return requirements.length > 0
    ? `Available when ${requirements.join(' and ')}.`
    : 'Unavailable for the current workflow selections.';
}

function OptionControl({
  prompt,
  option,
  checked,
  disabled,
  styles,
  onChange
}: {
  prompt: Prompt;
  option: PromptOption;
  checked: boolean;
  disabled: boolean;
  styles: ComposerStyles;
  onChange: (checked: boolean) => void;
}) {
  const reasonId = useId();
  const reason = disabled ? availabilityExplanation(prompt, option) : undefined;
  const helpText = [option.description, reason].filter(Boolean).join(' ');

  return (
    <div className={styles.checkRow} data-option-control={option.id}>
      <label className={`${styles.check} ${disabled ? styles.checkDisabled : ''}`}>
        <input
          type="checkbox"
          className={styles.checkInput}
          checked={checked}
          disabled={disabled}
          aria-describedby={reason ? reasonId : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className={styles.checkBox} data-box aria-hidden="true"><CheckmarkRegular /></span>
        <span className={styles.checkText}>{option.label}</span>
      </label>
      {helpText ? <HelpTooltip text={helpText} triggerLabel={`About ${option.label}`} styles={styles} /> : null}
      {reason ? <span id={reasonId} className={styles.visuallyHidden}>{reason}</span> : null}
    </div>
  );
}

export function Composer({ prompt, presets, issues, workspaceId }: Props) {
  const styles = useStyles();
  const controls = useControlStyles();
  const desktop = isDesktop();
  const resetTitleId = useId();
  const resetBodyId = useId();
  const [modelSelection, setModelSelection] = useState<ModelSelection>({ id: '', source: 'none' });
  const [rubberDuckModelSelection, setRubberDuckModelSelection] = useState<ModelSelection>({ id: '', source: 'none' });
  const [modelContextId, setModelContextId] = useState<string>('');
  const [modelReasoningId, setModelReasoningId] = useState<string>('');
  const [rubberDuckContextId, setRubberDuckContextId] = useState<string>('');
  const [rubberDuckReasoningId, setRubberDuckReasoningId] = useState<string>('');
  const [values, setValues] = useState<VariableValues>({});
  const [optionValues, setOptionValues] = useState<OptionValues>({});
  const [feedback, setFeedbackState] = useState<Feedback | undefined>();
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [resetOpen, setResetOpen] = useState(false);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const resetCancelRef = useRef<HTMLButtonElement>(null);

  // Resetting discards input, so the confirmation opens on the safe choice.
  // The surface's own focus handling runs first; this settles focus after it.
  useEffect(() => {
    if (!resetOpen) return;
    const timer = setTimeout(() => resetCancelRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [resetOpen]);
  const [markerGeometry, setMarkerGeometry] = useState<MarkerGeometry[]>([]);
  const [typingScrollRequest, setTypingScrollRequest] = useState(0);
  const markerInteractions = useMemo(() => planMarkerInteractions(markerGeometry), [markerGeometry]);
  const markerDescriptionId = useId();
  const previewViewportRef = useRef<HTMLDivElement>(null);
  const previewContentRef = useRef<HTMLDivElement>(null);
  const previewTextRef = useRef<HTMLPreElement>(null);
  const segmentRefs = useRef(new Map<string, HTMLSpanElement>());
  const measurementFrameRef = useRef<number | undefined>(undefined);
  const animationFrameRef = useRef<number | undefined>(undefined);
  const latestActionRef = useRef<PreviewActionToken | undefined>(undefined);
  const latestInitiatingOriginRef = useRef<string | undefined>(undefined);
  const actionSequenceRef = useRef(0);
  const typingScrollTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const clearFeedback = useCallback(() => {
    if (feedbackTimerRef.current !== undefined) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = undefined;
    setFeedbackState(undefined);
  }, []);

  // Success messages confirm a moment, so they clear themselves; errors carry a
  // reason the user has to act on and stay until the next action.
  const showFeedback = useCallback((next: Feedback) => {
    if (feedbackTimerRef.current !== undefined) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = undefined;
    setFeedbackState(next);
    if (next.kind === 'success') {
      feedbackTimerRef.current = setTimeout(() => {
        feedbackTimerRef.current = undefined;
        setFeedbackState(undefined);
      }, FEEDBACK_TIMEOUT_MS);
    }
  }, []);

  useEffect(() => () => {
    if (feedbackTimerRef.current !== undefined) clearTimeout(feedbackTimerRef.current);
  }, []);

  const applyState = useCallback((state: ComposerState) => {
    setValues(state.values);
    setOptionValues(state.optionValues);
    setModelSelection(state.modelSelection);
    setRubberDuckModelSelection(state.rubberDuckModelSelection);
    setModelContextId(state.modelContextId);
    setModelReasoningId(state.modelReasoningId);
    setRubberDuckContextId(state.rubberDuckContextId);
    setRubberDuckReasoningId(state.rubberDuckReasoningId);
  }, []);

  const cancelPreviewAnimation = useCallback(() => {
    if (animationFrameRef.current !== undefined && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(animationFrameRef.current);
    }
    animationFrameRef.current = undefined;
  }, []);

  const cancelTypingScroll = useCallback(() => {
    if (typingScrollTimerRef.current !== undefined) {
      clearTimeout(typingScrollTimerRef.current);
    }
    typingScrollTimerRef.current = undefined;
  }, []);

  const cancelAutomaticScroll = useCallback(() => {
    cancelTypingScroll();
    latestActionRef.current = undefined;
    cancelPreviewAnimation();
  }, [cancelPreviewAnimation, cancelTypingScroll]);

  const registerPreviewAction = useCallback((origin: string, targetScroll = true) => {
    cancelPreviewAnimation();
    cancelTypingScroll();
    latestInitiatingOriginRef.current = origin;
    if (!targetScroll) {
      latestActionRef.current = undefined;
      typingScrollTimerRef.current = setTimeout(() => {
        typingScrollTimerRef.current = undefined;
        actionSequenceRef.current += 1;
        latestActionRef.current = { id: actionSequenceRef.current, origin };
        setTypingScrollRequest((current) => current + 1);
      }, TEXT_SCROLL_DEBOUNCE_MS);
      return;
    }
    actionSequenceRef.current += 1;
    latestActionRef.current = { id: actionSequenceRef.current, origin };
  }, [cancelPreviewAnimation, cancelTypingScroll]);

  // Reset when the selected prompt's definition changes, using a stable signature
  // over its key and content. This is stable across a data recompute (a global
  // load or tab switch re-parses the same file to a new object with the same
  // signature, so input is preserved), but changes when the file content itself
  // changes (for example re-picking the same folder after edits), so defaults
  // refresh. The presets signature ignores array identity for the same reason.
  const presetSignature = presets.map((preset) => `${preset.id}:${preset.contexts.map((v) => v.id).join(',')}:${preset.reasoning.map((v) => v.id).join(',')}`).join('|');
  const promptSignature = prompt
    ? [prompt.key, prompt.template, JSON.stringify(prompt.variables), JSON.stringify(prompt.options), JSON.stringify(prompt.modelRoles), prompt.defaultModelId ?? ''].join('\u0000')
    : '';

  useEffect(() => {
    if (!prompt) {
      setValues({});
      setOptionValues({});
      setModelSelection({ id: '', source: 'none' });
      setRubberDuckModelSelection({ id: '', source: 'none' });
      latestActionRef.current = undefined;
      latestInitiatingOriginRef.current = undefined;
      setMarkerGeometry([]);
      cancelTypingScroll();
      cancelPreviewAnimation();
      return;
    }
    applyState(initialComposerState(prompt, presets));
    clearFeedback();
    latestActionRef.current = undefined;
    latestInitiatingOriginRef.current = undefined;
    setMarkerGeometry([]);
    cancelTypingScroll();
    cancelPreviewAnimation();
  }, [applyState, cancelPreviewAnimation, cancelTypingScroll, clearFeedback, promptSignature, presetSignature]);

  const initialState = useMemo(
    () => (prompt ? initialComposerState(prompt, presets) : undefined),
    [promptSignature, presetSignature]
  );
  const currentState: ComposerState = {
    values,
    optionValues,
    modelSelection,
    rubberDuckModelSelection,
    modelContextId,
    modelReasoningId,
    rubberDuckContextId,
    rubberDuckReasoningId
  };
  const atInitialState = !initialState || composerStateKey(currentState) === composerStateKey(initialState);

  const selectedPreset = useMemo(() => presets.find((preset) => preset.id === modelSelection.id), [modelSelection.id, presets]);
  const selectedRubberDuckPreset = useMemo(() => presets.find((preset) => preset.id === rubberDuckModelSelection.id), [rubberDuckModelSelection.id, presets]);
  const defaultModelId = prompt?.defaultModelId && presets.some((preset) => preset.id === prompt.defaultModelId)
    ? prompt.defaultModelId
    : presets[0]?.id ?? '';

  // Keep each model's context and reasoning selection valid for the preset that
  // is actually selected. Presets may offer different variants, so a stale id is
  // replaced by that preset's default rather than left dangling.
  useEffect(() => {
    setModelContextId((current) => variantSelection(selectedPreset?.contexts, selectedPreset?.defaultContextId, current));
    setModelReasoningId((current) => variantSelection(selectedPreset?.reasoning, selectedPreset?.defaultReasoningId, current));
  }, [selectedPreset]);

  useEffect(() => {
    setRubberDuckContextId((current) => variantSelection(selectedRubberDuckPreset?.contexts, selectedRubberDuckPreset?.defaultContextId, current));
    setRubberDuckReasoningId((current) => variantSelection(selectedRubberDuckPreset?.reasoning, selectedRubberDuckPreset?.defaultReasoningId, current));
  }, [selectedRubberDuckPreset]);

  const modelLabel = useMemo(
    () => composeModelLabel(selectedPreset, modelContextId, modelReasoningId),
    [selectedPreset, modelContextId, modelReasoningId]
  );
  const rubberDuckLabel = useMemo(
    () => composeModelLabel(selectedRubberDuckPreset, rubberDuckContextId, rubberDuckReasoningId),
    [selectedRubberDuckPreset, rubberDuckContextId, rubberDuckReasoningId]
  );
  const composition = useMemo(
    () => prompt ? composePrompt(prompt, values, { model: modelLabel, rubberDuckModel: rubberDuckLabel }, { validationIssues: issues, optionValues, trace: true }) : undefined,
    [issues, optionValues, prompt, modelLabel, rubberDuckLabel, values]
  );
  const baselineComposition = useMemo(() => {
    if (!prompt) return undefined;
    const initialValues = initialVariableValues(prompt.variables);
    const initialOptions = normalizeOptionValues(prompt, initialValues, initialOptionValues(prompt.options));
    const requirements = promptModelRoleRequirements(prompt);
    const initialDefaultModelId = prompt.defaultModelId && presets.some((preset) => preset.id === prompt.defaultModelId)
      ? prompt.defaultModelId
      : presets[0]?.id ?? '';
    return composePrompt(
      prompt,
      initialValues,
      {
        model: initialModelLabel(presets, initialDefaultModelId, requirements.model),
        rubberDuckModel: initialModelLabel(presets, initialDefaultModelId, requirements.rubberDuckModel)
      },
      { validationIssues: issues, optionValues: initialOptions, trace: true }
    );
  }, [issues, presetSignature, promptSignature]);
  const markerPlan = useMemo(
    () => planCompositionMarkers(baselineComposition?.trace, composition?.trace),
    [baselineComposition, composition]
  );
  const currentSegments = composition?.trace?.status === 'available'
    ? composition.trace.segments
    : undefined;
  const segmentRefKeysById = useMemo(() => {
    const keys = new Map<string, string[]>();
    for (const [index, segment] of (currentSegments ?? []).entries()) {
      const key = `${segment.id}:${index}`;
      keys.set(segment.id, [...(keys.get(segment.id) ?? []), key]);
    }
    return keys;
  }, [currentSegments]);
  const visibleVariables = useMemo(() => {
    if (!prompt) return [];
    if (!composition) return prompt.variables;
    const activeVariableNames = new Set(composition.activeVariableNames);
    return prompt.variables.filter((variable) => {
      const state = composition.applicability.variables[variable.name];
      return Boolean(state?.visible && (!state.enabled || activeVariableNames.has(variable.name)));
    });
  }, [composition, prompt]);
  const workflowVariables = useMemo(
    () => visibleVariables.filter((variable) => variable.control === 'select' || variable.control === 'slider'),
    [visibleVariables]
  );
  const contextVariables = useMemo(
    () => visibleVariables.filter((variable) => variable.control !== 'select' && variable.control !== 'slider'),
    [visibleVariables]
  );
  const visibleOptions = useMemo(() => {
    if (!prompt) return [];
    if (!composition) return prompt.options;
    return prompt.options.filter((option) => composition.applicability.options[option.id]?.visible);
  }, [composition, prompt]);
  const usesModel = composition?.usesModelPlaceholder;
  const usesRubberDuck = composition?.usesRubberDuckModelPlaceholder;
  const modelRequirement = composition?.modelRoleRequirements.model ?? 'inactive';
  const rubberDuckModelRequirement = composition?.modelRoleRequirements.rubberDuckModel ?? 'inactive';

  const measureMarkers = useCallback((): MarkerGeometry[] => {
    if (markerPlan.status !== 'available') return [];
    const content = previewContentRef.current;
    if (!content || typeof document.createRange !== 'function') return [];
    const contentRect = content.getBoundingClientRect();
    if (!Number.isFinite(contentRect.top)) return [];
    const contentHeight = Math.max(content.scrollHeight, contentRect.height);
    const renderedLineHeight = previewTextRef.current
      ? Number.parseFloat(getComputedStyle(previewTextRef.current).lineHeight)
      : Number.NaN;
    const wrappedLineGap = Number.isFinite(renderedLineHeight)
      ? Math.max(0.5, renderedLineHeight * 0.45)
      : 0.5;
    const geometry: MarkerGeometry[] = [];
    const elementsForIds = (ids: string[]) => ids.flatMap((id) =>
      (segmentRefKeysById.get(id) ?? [])
        .map((key) => segmentRefs.current.get(key))
        .filter((element): element is HTMLSpanElement => Boolean(element))
    );

    for (const marker of markerPlan.markers) {
      const origins = marker.origins.map(controlOriginKey);
      const primaryOrigin = latestInitiatingOriginRef.current
        && origins.includes(latestInitiatingOriginRef.current)
        ? latestInitiatingOriginRef.current
        : undefined;
      if (marker.kind === 'addition') {
        const ranges = marker.currentRanges
          .map((range) => ({
            range,
            element: elementsForIds([range.currentSegmentId])[0]
          }))
          .filter((entry): entry is typeof entry & { element: HTMLSpanElement } => Boolean(entry.element));
        const start = ranges
          .map(({ element, range }) =>
            textBoundary(element, 'start', true, range.startOffset, range.endOffset)
            ?? textBoundary(element, 'start', false, range.startOffset, range.endOffset)
          )
          .find((boundary) => boundary !== undefined);
        const end = [...ranges]
          .reverse()
          .map(({ element, range }) =>
            textBoundary(element, 'end', true, range.startOffset, range.endOffset)
            ?? textBoundary(element, 'end', false, range.startOffset, range.endOffset)
          )
          .find((boundary) => boundary !== undefined);
        if (!start || !end) continue;
        const rectangles = rangeRectangles(start, end).map((rect) => ({
          top: rect.top - contentRect.top,
          bottom: rect.bottom - contentRect.top
        }));
        for (const rectangle of mergeVerticalRectangles(rectangles, wrappedLineGap)) {
          geometry.push({
            kind: 'addition',
            top: rectangle.top,
            height: rectangle.height,
            order: marker.order,
            origins,
            primaryOrigin
          });
        }
        continue;
      }

      if (marker.anchor.kind === 'content-start') {
        geometry.push({
          kind: 'deletion',
          top: 0,
          height: 3,
          order: marker.order,
          origins,
          primaryOrigin
        });
        continue;
      }

      let boundary: { node: Text; offset: number } | undefined;
      let afterBoundary = false;
      const element = elementsForIds([marker.anchor.currentSegmentId])[0];
      const text = element?.textContent ?? '';
      const length = text.length;
      const offset = Math.max(0, Math.min(marker.anchor.offset, length));
      afterBoundary = offset > 0 && (offset === length || /\s/.test(text[offset]));
      boundary = element
        ? afterBoundary
          ? textBoundary(element, 'end', false, offset - 1, offset)
          : textBoundary(element, 'start', false, offset, Math.min(length, offset + 1))
        : undefined;
      if (!boundary) continue;
      const rectangle = rangeRectangles(boundary, boundary)[0];
      if (!rectangle) continue;
      const rawTop = afterBoundary
        ? rectangle.bottom - contentRect.top - 3
        : rectangle.top - contentRect.top;
      geometry.push({
        kind: 'deletion',
        top: Math.max(0, Math.min(rawTop, Math.max(0, contentHeight - 3))),
        height: 3,
        order: marker.order,
        origins,
        primaryOrigin
      });
    }

    const additions = geometry.filter((marker) => marker.kind === 'addition');
    const deletions = geometry
      .filter((marker) => marker.kind === 'deletion')
      .sort((left, right) => left.top - right.top || left.order - right.order);
    const mergedDeletions: MarkerGeometry[] = [];
    for (const deletion of deletions) {
      const previous = mergedDeletions.at(-1);
      if (previous && Math.abs(previous.top - deletion.top) <= 0.5) {
        previous.order = Math.min(previous.order, deletion.order);
        previous.origins = [...new Set([...previous.origins, ...deletion.origins])];
        if (
          latestInitiatingOriginRef.current
          && previous.origins.includes(latestInitiatingOriginRef.current)
        ) {
          previous.primaryOrigin = latestInitiatingOriginRef.current;
        }
      } else {
        mergedDeletions.push({ ...deletion });
      }
    }
    return [...additions, ...mergedDeletions].sort((left, right) =>
      left.order - right.order || left.top - right.top
    );
  }, [currentSegments, markerPlan, segmentRefKeysById]);

  const scheduleMarkerMeasurement = useCallback(() => {
    if (typeof window.requestAnimationFrame !== 'function') {
      setMarkerGeometry([]);
      return;
    }
    if (measurementFrameRef.current !== undefined && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(measurementFrameRef.current);
    }
    measurementFrameRef.current = window.requestAnimationFrame(() => {
      measurementFrameRef.current = undefined;
      setMarkerGeometry(measureMarkers());
    });
  }, [measureMarkers]);

  useEffect(() => {
    let active = true;
    const viewport = previewViewportRef.current;
    const text = previewTextRef.current;
    scheduleMarkerMeasurement();

    const Observer = typeof ResizeObserver === 'function' ? ResizeObserver : undefined;
    const observer = Observer
      ? new Observer(() => {
          if (active) scheduleMarkerMeasurement();
        })
      : undefined;
    if (observer && viewport) observer.observe(viewport);
    if (observer && text) observer.observe(text);

    const fonts = document.fonts;
    if (fonts?.ready) {
      void fonts.ready.then(() => {
        if (active) scheduleMarkerMeasurement();
      }).catch(() => undefined);
    }

    return () => {
      active = false;
      observer?.disconnect();
      if (measurementFrameRef.current !== undefined && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(measurementFrameRef.current);
      }
      measurementFrameRef.current = undefined;
    };
  }, [promptSignature, scheduleMarkerMeasurement]);

  useEffect(() => {
    if (typingScrollRequest > 0) scheduleMarkerMeasurement();
  }, [scheduleMarkerMeasurement, typingScrollRequest]);

  useEffect(() => {
    const token = latestActionRef.current;
    if (!token) return;
    latestActionRef.current = undefined;
    const viewport = previewViewportRef.current;
    const content = previewContentRef.current;
    if (!viewport || !content) return;

    const targetMarker = markerGeometry
      .filter((marker) => marker.origins.includes(token.origin))
      .sort((left, right) => left.top - right.top || left.order - right.order)[0];
    if (!targetMarker) return;

    const markerTop = content.offsetTop + targetMarker.top;
    const markerBottom = markerTop + targetMarker.height;
    const margin = Math.min(72, Math.max(28, viewport.clientHeight * 0.18));
    const bandTop = viewport.scrollTop + margin;
    const bandBottom = viewport.scrollTop + viewport.clientHeight - margin;
    if (markerTop >= bandTop && markerBottom <= bandBottom) return;

    const maximum = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const target = Math.max(
      0,
      Math.min(maximum, markerTop + targetMarker.height / 2 - viewport.clientHeight / 2)
    );
    if (Math.abs(target - viewport.scrollTop) < 0.5) return;

    let reducedMotion = false;
    try {
      reducedMotion = typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      reducedMotion = false;
    }
    if (reducedMotion || typeof window.requestAnimationFrame !== 'function') {
      viewport.scrollTop = target;
      return;
    }

    cancelPreviewAnimation();
    const start = viewport.scrollTop;
    let startedAt: number | undefined;
    const step = (timestamp: number) => {
      if (startedAt === undefined) startedAt = timestamp;
      const progress = Math.min(1, Math.max(0, (timestamp - startedAt) / 220));
      const eased = 1 - (1 - progress) ** 3;
      viewport.scrollTop = start + (target - start) * eased;
      if (progress < 1) {
        animationFrameRef.current = window.requestAnimationFrame(step);
      } else {
        viewport.scrollTop = target;
        animationFrameRef.current = undefined;
      }
    };
    animationFrameRef.current = window.requestAnimationFrame(step);
  }, [cancelPreviewAnimation, markerGeometry]);

  useEffect(() => () => {
    cancelTypingScroll();
    cancelPreviewAnimation();
    if (measurementFrameRef.current !== undefined && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(measurementFrameRef.current);
    }
  }, [cancelPreviewAnimation, cancelTypingScroll]);

  function updateVariable(name: string, nextValue: string) {
    if (!prompt) return;
    const variable = prompt.variables.find((candidate) => candidate.name === name);
    registerPreviewAction(
      `variable:${name}`,
      variable?.control === 'select' || variable?.control === 'slider'
    );
    const nextValues = { ...values, [name]: nextValue };
    setValues(nextValues);
    setOptionValues((current) => normalizeOptionValues(prompt, nextValues, current));
  }

  const isCommand = prompt?.kind === 'command';

  // Copying is also bound to Ctrl/Cmd+Enter, so the handler lives in a callback
  // above the early return where the keyboard effect can reach it.
  const copyComposedPrompt = useCallback(async () => {
    if (!composition?.canCopy) {
      showFeedback({ kind: 'error', message: composition?.disabledReasons[0] ?? `Copy is disabled for this ${isCommand ? 'command' : 'prompt'}.` });
      return;
    }
    try {
      await navigator.clipboard.writeText(composition.text);
      showFeedback({ kind: 'success', message: isCommand ? 'Command copied' : 'Prompt copied', copied: true });
    } catch {
      showFeedback({ kind: 'error', message: `Could not copy. Select and copy the text from the ${isCommand ? 'command' : 'prompt'} preview.` });
    }
  }, [composition, isCommand, showFeedback]);

  // A copy confirmation describes what is on the clipboard, so it stops being
  // true as soon as the composed text changes.
  const composedText = composition?.text;
  useEffect(() => {
    setFeedbackState((current) => (current?.copied ? undefined : current));
  }, [composedText]);

  const fileReference: PromptFileReference | undefined = desktop && prompt && prompt.source !== 'builtin' && (prompt.source === 'global' || workspaceId)
    ? { source: prompt.source, workspaceId: prompt.source === 'folder' ? workspaceId ?? null : null, relativePath: prompt.path }
    : undefined;
  const fileReferenceKey = fileReference ? JSON.stringify(fileReference) : '';
  const [resolvedPath, setResolvedPath] = useState<{ key: string; path: string } | undefined>();

  const resolvePath = useCallback(async (): Promise<string | undefined> => {
    if (!fileReference) return undefined;
    if (resolvedPath?.key === fileReferenceKey) return resolvedPath.path;
    const path = await promptFilePath(fileReference);
    setResolvedPath({ key: fileReferenceKey, path });
    return path;
  }, [fileReferenceKey, resolvedPath]);

  const copyFilePath = useCallback(async () => {
    let path: string | undefined;
    try {
      path = await resolvePath();
    } catch (error) {
      showFeedback({ kind: 'error', message: `Could not find the file: ${toCommandError(error).message}` });
      return;
    }
    if (!path) return;
    try {
      await navigator.clipboard.writeText(path);
      showFeedback({ kind: 'success', message: 'Path copied' });
    } catch {
      showFeedback({ kind: 'error', message: 'Could not copy the file path.' });
    }
  }, [resolvePath, showFeedback]);

  const resetToDefaults = useCallback(() => {
    if (!prompt) return;
    applyState(initialComposerState(prompt, presets));
    latestActionRef.current = undefined;
    latestInitiatingOriginRef.current = undefined;
    cancelTypingScroll();
    cancelPreviewAnimation();
    setResetOpen(false);
    showFeedback({ kind: 'success', message: 'Reset to defaults' });
  }, [applyState, cancelPreviewAnimation, cancelTypingScroll, presets, prompt, showFeedback]);

  // Ctrl/Cmd+Enter copies from anywhere in the composer, including from inside a
  // variable field, so filling the last input and copying needs no mouse.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      void copyComposedPrompt();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [copyComposedPrompt]);

  useEffect(() => {
    setModelSelection((current) => reconcileModelSelection(current, modelRequirement, defaultModelId));
  }, [defaultModelId, modelRequirement]);

  useEffect(() => {
    setRubberDuckModelSelection((current) => reconcileModelSelection(current, rubberDuckModelRequirement, defaultModelId));
  }, [defaultModelId, rubberDuckModelRequirement]);

  if (!prompt) {
    return <Text className={styles.emptyInputs}>Select a prompt to compose it.</Text>;
  }

  const copyDisabled = !composition?.canCopy;
  const previewText = composition?.text ?? '';
  const charCount = previewText.length;
  const copyLabel = isCommand ? 'Copy command' : 'Copy prompt';
  const previewLabel = isCommand ? 'Composed command' : 'Composed prompt';
  const rawTemplateLabel = isCommand ? 'Raw command template' : 'Raw template';

  const metaItems = [prompt.category];
  if (isCommand) metaItems.push('command');
  metaItems.push(visibleVariables.length > 0 ? formatCount(visibleVariables.length, 'input') : 'no inputs');


  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <HelpLabel
            styles={styles}
            className={styles.titleHelpLabel}
            helpText={prompt.description}
            triggerLabel="About this prompt"
          >
            <h2 className={styles.title}>{prompt.title}</h2>
          </HelpLabel>
          <span className={styles.metaRow}>
            {metaItems.map((item, index) => (
              <span key={item} style={{ display: 'inline-flex', alignItems: 'center', gap: '14px' }}>
                {index > 0 ? <span className={styles.metaDot} aria-hidden="true" /> : null}
                <span className={styles.metaItem}>{item}</span>
              </span>
            ))}
          </span>
        </div>
      </div>

      <div className={styles.workspace}>
        <div className={styles.previewColumn}>
          <div className={styles.actions}>
            <Button
              appearance="transparent"
              className={controls.primary}
              icon={<CopyRegular />}
              disabled={copyDisabled}
              onClick={copyComposedPrompt}
            >
              {copyLabel}
            </Button>
            {fileReference ? (
              <Tooltip
                relationship="description"
                withArrow
                onVisibleChange={(_, data) => {
                  if (data.visible) void resolvePath().catch(() => undefined);
                }}
                content={
                  <span className={styles.pathTooltip}>
                    <span className={styles.pathTooltipTitle}>Copy file path</span>
                    {resolvedPath?.key === fileReferenceKey ? <span className={styles.pathTooltipPath}>{resolvedPath.path}</span> : null}
                  </span>
                }
              >
                <Button
                  appearance="transparent"
                  className={mergeClasses(controls.icon, controls.iconBordered, controls.tallIcon)}
                  icon={<DocumentCopyRegular />}
                  aria-label="Copy file path"
                  onClick={copyFilePath}
                />
              </Tooltip>
            ) : null}
            <Popover
              open={resetOpen}
              onOpenChange={(_, data) => setResetOpen(data.open)}
              positioning="below-start"
              withArrow
              trapFocus
            >
              <PopoverTrigger disableButtonEnhancement>
                <Tooltip content="Reset to defaults" relationship="label" withArrow>
                  <Button
                    ref={resetButtonRef}
                    appearance="transparent"
                    className={mergeClasses(controls.icon, controls.iconBordered, controls.tallIcon)}
                    icon={<ArrowResetRegular />}
                    disabledFocusable={atInitialState}
                    aria-haspopup="dialog"
                  />
                </Tooltip>
              </PopoverTrigger>
              <PopoverSurface className={styles.resetSurface} aria-labelledby={resetTitleId} aria-describedby={resetBodyId}>
                <span id={resetTitleId} className={styles.resetTitle}>Reset this {isCommand ? 'command' : 'prompt'}?</span>
                <span id={resetBodyId} className={styles.resetBody}>Inputs, focus areas, and model choices return to their defaults.</span>
                <span className={styles.resetActions}>
                  <Button appearance="transparent" className={controls.primary} size="small" onClick={resetToDefaults}>
                    Reset
                  </Button>
                  <Button ref={resetCancelRef} appearance="transparent" className={controls.secondary} size="small" onClick={() => setResetOpen(false)}>
                    Cancel
                  </Button>
                </span>
              </PopoverSurface>
            </Popover>
            <span role="status" aria-live="polite" className={styles.feedbackRegion}>
              {feedback ? (
                <span className={`${styles.feedback} ${feedback.kind === 'success' ? styles.feedbackOk : styles.feedbackErr}`}>
                  {feedback.kind === 'success' ? <CheckmarkCircleRegular /> : <ErrorCircleRegular />}
                  {feedback.message}
                </span>
              ) : null}
            </span>
            {feedback || copyDisabled ? null : (
              <span className={styles.shortcutHint}>{shortcutModifier} + Enter</span>
            )}
          </div>
          {composition && composition.disabledReasons.length > 0 ? (
            <Text className={styles.disabledReason}>Copy disabled — {composition.disabledReasons.join(' ')}</Text>
          ) : null}

          <section className={styles.previewFrame} aria-label={previewLabel}>
            <div className={styles.previewHeader} data-preview-header>
              <span className={styles.previewLabel}>{previewLabel}</span>
              {charCount > 0 ? <span className={styles.charCount}>{formatCount(charCount, 'char')}</span> : null}
            </div>
            <span id={markerDescriptionId} className={styles.visuallyHidden}>
              Vertical gutter bars mean additions from the initial prompt; horizontal gutter ticks mean deletions. Hover or focus a marker to trace it to its source control.
            </span>
            <div
              ref={previewViewportRef}
              className={styles.previewViewport}
              tabIndex={0}
              aria-describedby={markerDescriptionId}
              data-preview-surface
              onWheel={cancelAutomaticScroll}
              onTouchStart={cancelAutomaticScroll}
              onPointerDown={cancelAutomaticScroll}
              onKeyDown={(event) => {
                if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
                  cancelAutomaticScroll();
                }
              }}
            >
              <div ref={previewContentRef} className={styles.previewContent} data-preview-content>
                <pre ref={previewTextRef} className={styles.previewText} data-preview-text>
                  {currentSegments
                    ? currentSegments.map((segment, index) => {
                        const refKey = `${segment.id}:${index}`;
                        return (
                          <span
                            key={refKey}
                            ref={(element) => {
                              if (element) segmentRefs.current.set(refKey, element);
                              else segmentRefs.current.delete(refKey);
                            }}
                            data-segment-id={segment.id}
                          >
                            {segment.text}
                          </span>
                        );
                      })
                    : previewText}
                </pre>
                <div className={styles.markerLayer} aria-hidden="true" data-marker-layer>
                  {markerGeometry.map((marker, index) => (
                    <span
                      key={`${marker.kind}:${marker.order}:${index}`}
                      className={marker.kind === 'addition' ? styles.additionMarker : styles.deletionMarker}
                      data-composition-marker
                      data-marker-kind={marker.kind}
                      data-marker-order={marker.order}
                      style={{ top: `${marker.top}px`, height: `${marker.height}px` }}
                    />
                  ))}
                </div>
                <div className={styles.markerInteractionLayer} data-marker-interaction-layer>
                  {markerInteractions.map((marker, index) => {
                    const backtrace = markerBacktrace(
                      prompt,
                      marker,
                      values,
                      composition?.effectiveOptionValues ?? {},
                      { model: modelLabel, rubberDuckModel: rubberDuckLabel }
                    );
                    return (
                      <Tooltip
                        key={`${marker.kind}:${marker.order}:${index}`}
                        content={{
                          children: (
                            <span>
                              <span>{backtrace.primary}</span>
                              {backtrace.related ? <><br /><span>{backtrace.related}</span></> : null}
                            </span>
                          ),
                          className: styles.tooltipContent
                        }}
                        relationship="description"
                        positioning={{ position: 'above', align: 'center', offset: 8 }}
                        withArrow
                      >
                        <button
                          type="button"
                          className={styles.markerHitTarget}
                          aria-label={backtrace.accessibleName}
                          data-marker-hit-target
                          data-marker-kind={marker.kind}
                          data-marker-order={marker.order}
                          style={{ top: `${marker.top}px`, height: `${marker.height}px` }}
                        />
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside className={styles.rail} aria-label="Prompt inputs">
          {workflowVariables.length > 0 ? (
            <section className={styles.section} aria-label="Workflow">
              <span className={styles.eyebrow}>Workflow</span>
              <div className={styles.workflowFields}>
                {workflowVariables.map((variable) => (
                  <Field
                    key={variable.name}
                    variable={variable}
                    value={values[variable.name] ?? ''}
                    invalid={Boolean(composition?.missingRequired.includes(variable.name))}
                    disabled={!composition?.applicability.variables[variable.name]?.enabled}
                    styles={styles}
                    onChange={(next) => updateVariable(variable.name, next)}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {visibleOptions.length > 0 ? (
            <section className={styles.section} aria-label="Focus areas">
              <span className={styles.eyebrow}>Focus areas</span>
              <div className={styles.optionList}>
                {visibleOptions.map((option) => {
                  const optionState = composition?.applicability.options[option.id];
                  return (
                    <OptionControl
                      key={option.id}
                      prompt={prompt}
                      option={option}
                      checked={Boolean(composition?.effectiveOptionValues[option.id])}
                      disabled={!optionState?.enabled}
                      styles={styles}
                      onChange={(checked) => {
                        registerPreviewAction(`option:${option.id}`);
                        setOptionValues((current) => ({ ...current, [option.id]: checked }));
                      }}
                    />
                  );
                })}
              </div>
            </section>
          ) : null}

          {usesModel || usesRubberDuck ? (
            <section className={styles.section} aria-label="Model guidance">
              <span className={styles.eyebrow}>Model guidance</span>
              <div className={styles.modelGroups}>
                {usesModel ? (
                  <ModelGroup
                    styles={styles}
                    roleLabel={prompt.modelRoles?.model?.label ?? 'General model'}
                    roleDescription={modelRoleDescription(
                      prompt.modelRoles?.model?.description ?? 'Used by the primary model placeholder in this prompt.',
                      modelRequirement
                    )}
                    presets={presets}
                    presetId={modelSelection.id}
                    preset={selectedPreset}
                    contextId={modelContextId}
                    reasoningId={modelReasoningId}
                    allowOmission={modelRequirement === 'optional'}
                    placeholder="Select a model preset"
                    onPresetChange={(id) => {
                      registerPreviewAction('model:model');
                      setModelSelection({ id, source: 'user' });
                    }}
                    onContextChange={(id) => {
                      registerPreviewAction('model:model');
                      setModelContextId(id);
                    }}
                    onReasoningChange={(id) => {
                      registerPreviewAction('model:model');
                      setModelReasoningId(id);
                    }}
                  />
                ) : null}
                {usesRubberDuck ? (
                  <ModelGroup
                    styles={styles}
                    roleLabel={prompt.modelRoles?.rubberDuckModel?.label ?? 'Alternative model'}
                    roleDescription={modelRoleDescription(
                      prompt.modelRoles?.rubberDuckModel?.description ?? 'Used by the alternative model placeholder in this prompt.',
                      rubberDuckModelRequirement
                    )}
                    presets={presets}
                    presetId={rubberDuckModelSelection.id}
                    preset={selectedRubberDuckPreset}
                    contextId={rubberDuckContextId}
                    reasoningId={rubberDuckReasoningId}
                    allowOmission={rubberDuckModelRequirement === 'optional'}
                    placeholder="Select an alternative model preset"
                    onPresetChange={(id) => {
                      registerPreviewAction('model:rubberDuckModel');
                      setRubberDuckModelSelection({ id, source: 'user' });
                    }}
                    onContextChange={(id) => {
                      registerPreviewAction('model:rubberDuckModel');
                      setRubberDuckContextId(id);
                    }}
                    onReasoningChange={(id) => {
                      registerPreviewAction('model:rubberDuckModel');
                      setRubberDuckReasoningId(id);
                    }}
                  />
                ) : null}
              </div>
            </section>
          ) : null}

          {contextVariables.length > 0 ? (
            <section className={styles.section} aria-label="Context">
              <span className={styles.eyebrow}>Context</span>
              <div className={styles.fields}>
                {contextVariables.map((variable) => (
                  <Field
                    key={variable.name}
                    variable={variable}
                    value={values[variable.name] ?? ''}
                    invalid={Boolean(composition?.missingRequired.includes(variable.name))}
                    disabled={!composition?.applicability.variables[variable.name]?.enabled}
                    styles={styles}
                    onChange={(next) => updateVariable(variable.name, next)}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <details className={styles.rawDetails}>
            <summary className={styles.rawSummary}>{rawTemplateLabel}</summary>
            <pre className={styles.rawTemplate}>{prompt.template}</pre>
          </details>
        </aside>
      </div>
    </div>
  );
}

type ComposerStyles = ReturnType<typeof useStyles>;

function Field({
  variable,
  value,
  invalid,
  disabled,
  styles,
  onChange
}: {
  variable: PromptVariable;
  value: string;
  invalid: boolean;
  disabled: boolean;
  styles: ComposerStyles;
  onChange: (value: string) => void;
}) {
  const errorId = useId();
  const choices = variable.choices ?? [];
  return (
    <div className={styles.field}>
      <HelpLabel
        styles={styles}
        helpText={variable.description}
        triggerLabel={`About ${variable.label}`}
      >
        <span className={styles.labelText}>{variable.label}</span>
        {variable.required ? <span className={styles.req} aria-hidden="true">*</span> : null}
      </HelpLabel>
      {variable.control === 'select' ? (
        <Select
          appearance="underline"
          className={styles.underlineField}
          value={value}
          aria-label={variable.label}
          aria-required={variable.required}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          disabled={disabled}
          onChange={(_, data) => onChange(data.value)}
        >
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>{choice.label}</option>
          ))}
        </Select>
      ) : variable.control === 'slider' ? (
        <DiscreteSlider
          label={variable.label}
          value={value}
          choices={choices}
          invalid={invalid}
          disabled={disabled}
          describedBy={invalid ? errorId : undefined}
          styles={styles}
          onChange={onChange}
        />
      ) : shouldUseTextarea(variable) ? (
        <Textarea
          className={styles.textareaField}
          resize="vertical"
          value={value}
          aria-label={variable.label}
          aria-required={variable.required}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          disabled={disabled}
          onChange={(_, data) => onChange(data.value)}
        />
      ) : (
        <Input
          appearance="underline"
          className={styles.underlineField}
          value={value}
          aria-label={variable.label}
          aria-required={variable.required}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          disabled={disabled}
          onChange={(_, data) => onChange(data.value)}
        />
      )}
      {invalid ? <span id={errorId} role="alert" className={styles.fieldError}>{variable.label} is required</span> : null}
    </div>
  );
}

function DiscreteSlider({
  label,
  value,
  choices,
  invalid,
  disabled,
  describedBy,
  styles,
  onChange
}: {
  label: string;
  value: string;
  choices: Array<{ id: string; label: string }>;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
  styles: ComposerStyles;
  onChange: (value: string) => void;
}) {
  const selectedIndex = Math.max(0, choices.findIndex((choice) => choice.id === value));
  const selected = choices[selectedIndex];

  return (
    <div className={styles.sliderControl}>
      <Slider
        className={styles.slider}
        min={0}
        max={Math.max(0, choices.length - 1)}
        step={1}
        value={selectedIndex}
        aria-label={label}
        aria-valuetext={selected?.label ?? ''}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled || choices.length < 2}
        onChange={(_, data) => {
          const choice = choices[data.value];
          if (choice) {
            onChange(choice.id);
          }
        }}
      />
      <span className={styles.sliderValue}>{selected?.label ?? ''}</span>
    </div>
  );
}

function HelpLabel({
  children,
  helpText,
  triggerLabel,
  styles,
  className
}: {
  children: ReactNode;
  helpText?: string;
  triggerLabel: string;
  styles: ComposerStyles;
  className?: string;
}) {
  return (
    <div className={`${styles.helpLabel} ${className ?? ''}`}>
      {children}
      {helpText ? <HelpTooltip text={helpText} triggerLabel={triggerLabel} styles={styles} /> : null}
    </div>
  );
}

function HelpTooltip({ text, triggerLabel, styles }: { text: string; triggerLabel: string; styles: ComposerStyles }) {
  return (
    <Tooltip
      content={{ children: text, className: styles.tooltipContent }}
      relationship="description"
      positioning={{ position: 'above', align: 'center', offset: 8 }}
      withArrow
    >
      <button type="button" className={styles.infoTrigger} aria-label={triggerLabel} data-help-trigger>
        <InfoRegular aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
