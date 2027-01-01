export const modes = { serif: 'var(--serif)', sans: 'var(--sans)', mono: 'var(--mono)' };

export function validColor(value) {
  return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value) ? value : undefined;
}

export function cssNumber(value, min, max) {
  if (value === '' || value == null || !Number.isFinite(Number(value))) return undefined;
  return Math.min(max, Math.max(min, Number(value)));
}


export function siteVariables(theme) {
  const entries = ['paper', 'ink', 'muted', 'line', 'accent', 'panel'].map((name) => [`--${name}`, validColor(theme[name])]);
  const width = cssNumber(theme.maxWidth, 860, 1960);
  return {
    ...Object.fromEntries(entries),
    '--heading': theme.heading === 'serif' ? 'var(--han-serif)' : modes[theme.heading], '--body': modes[theme.body],
    '--work-heading': theme.heading === 'serif' ? 'var(--work-serif)' : modes[theme.heading],
    '--max-width': width && `${width}px`,
    '--image-radius': `${cssNumber(theme.imageRadius,0,40) ?? 8}px`,
  };
}

export function elementProps(key, data) {
  const item = data.elements?.[key] ?? {};
  const measure = (name, unit, min, max) => {
    const n = cssNumber(item[name], min, max);
    return n === undefined ? undefined : `${n}${unit}`;
  };
  return {
    'data-edit-key': key,
    'data-hidden-element': item.hidden ? 'true' : undefined,
    style: {
      '--el-font': modes[item.font], '--el-size': measure('size', 'px', 8, 170),
      '--el-size-tablet': measure('tabletSize', 'px', 8, 130),
      '--el-x-tablet': measure('tabletX', 'px', -120, 120), '--el-y-tablet': measure('tabletY', 'px', -120, 120),
      '--el-size-mobile': measure('mobileSize', 'px', 8, 110),
      '--el-color': validColor(item.color), '--el-bg': validColor(item.background),
      '--el-x': measure('x', 'px', -220, 220), '--el-y': measure('y', 'px', -140, 140),
      '--el-x-mobile': measure('mobileX', 'px', -80, 80), '--el-y-mobile': measure('mobileY', 'px', -80, 80),
      '--el-width': measure('width', '%', 15, 100), '--el-gap': measure('gap', 'px', 0, 140),
      '--el-align': ['left', 'center', 'right'].includes(item.align) ? item.align : undefined,
    },
  };
}
