import { makeStyles, type GriffelStyle } from '@fluentui/react-components';

// One button language for the whole app. Every clickable control uses the
// sans face in sentence case with a 2px corner; the accent red is reserved for
// keyboard focus, the current selection, and errors.
const controlBase: GriffelStyle = {
  boxSizing: 'border-box',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  minWidth: 0,
  height: '28px',
  padding: '0 10px',
  borderRadius: '2px',
  fontFamily: 'var(--sw-sans)',
  fontSize: '13px',
  fontWeight: 500,
  lineHeight: 1,
  letterSpacing: 0,
  textTransform: 'none',
  whiteSpace: 'nowrap',
  color: 'var(--sw-ink)',
  backgroundColor: 'transparent',
  cursor: 'pointer',
  boxShadow: 'none',
  transitionProperty: 'background-color, border-color, color',
  transitionDuration: '120ms',
  '& svg': { flexShrink: 0, width: '16px', height: '16px', fontSize: '16px' },
  ':hover': { backgroundColor: 'var(--sw-fill)', color: 'var(--sw-ink)' },
  ':hover:active': { backgroundColor: 'var(--sw-fill)', color: 'var(--sw-ink)' },
  ':focus-visible': { outline: '2px solid var(--sw-accent)', outlineOffset: '2px' },
  ':disabled': { cursor: 'not-allowed', color: 'var(--sw-faint)', backgroundColor: 'transparent' },
  ':disabled:hover': { color: 'var(--sw-faint)', backgroundColor: 'transparent' }
};

export const useControlStyles = makeStyles({
  primary: {
    ...controlBase,
    height: '32px',
    padding: '0 14px',
    gap: '8px',
    fontWeight: 600,
    border: '1px solid var(--sw-ink)',
    backgroundColor: 'var(--sw-ink)',
    color: '#ffffff',
    ':hover': { backgroundColor: '#3a3833', border: '1px solid #3a3833', color: '#ffffff' },
    ':hover:active': { backgroundColor: 'var(--sw-ink)', color: '#ffffff' },
    ':disabled': {
      cursor: 'not-allowed',
      backgroundColor: 'var(--sw-fill)',
      border: '1px solid var(--sw-fill)',
      color: 'var(--sw-muted)'
    },
    ':disabled:hover': { backgroundColor: 'var(--sw-fill)', border: '1px solid var(--sw-fill)', color: 'var(--sw-muted)' }
  },
  secondary: {
    ...controlBase,
    border: '1px solid var(--sw-rule-strong)'
  },
  subtle: {
    ...controlBase,
    border: '1px solid transparent'
  },
  icon: {
    ...controlBase,
    width: '28px',
    padding: 0
  },
  iconBordered: {
    border: '1px solid var(--sw-rule-strong)'
  },
  iconPlain: {
    border: '1px solid transparent'
  },
  tall: {
    height: '32px'
  },
  tallIcon: {
    width: '32px',
    height: '32px'
  },
  busy: {
    ':disabled': { cursor: 'progress' }
  }
});

/** Small structural labels such as "Context" or "Composed prompt". */
export const labelText: GriffelStyle = {
  fontFamily: 'var(--sw-sans)',
  fontSize: '12px',
  fontWeight: 600,
  letterSpacing: 0,
  textTransform: 'none',
  color: 'var(--sw-ink)'
};

/** Muted secondary text such as categories, counts, and hints. */
export const metaText: GriffelStyle = {
  fontFamily: 'var(--sw-sans)',
  fontSize: '12px',
  fontWeight: 500,
  letterSpacing: 0,
  textTransform: 'none',
  color: 'var(--sw-muted)',
  fontVariantNumeric: 'tabular-nums'
};
