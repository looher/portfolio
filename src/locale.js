import { Converter } from 'opencc-js/t2cn';

let simplify;
export function localized(value, lang) {
  if (value?.[lang]) return value[lang];
  if (lang === 'zhHans' && value?.zh) {
    simplify ??= Converter({ from: 'tw', to: 'cn' });
    return simplify(value.zh);
  }
  return value?.en || value?.zh || value?.zhHans || '';
}
