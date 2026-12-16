// A light code theme in the site's own palette (paper, ink, free green, warm accents).
export const stillfreeTheme = {
  name: 'stillfree-light',
  type: 'light',
  colors: { 'editor.background': '#fffefb', 'editor.foreground': '#23211d' },
  tokenColors: [
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: '#8a857b', fontStyle: 'italic' } },
    { scope: ['string', 'string.quoted', 'punctuation.definition.string'], settings: { foreground: '#1f6f54' } },
    { scope: ['keyword', 'storage', 'keyword.control', 'keyword.operator.new'], settings: { foreground: '#8a4b0f' } },
    { scope: ['entity.name.function', 'support.function', 'meta.function-call'], settings: { foreground: '#2b4a7a' } },
    { scope: ['constant.numeric', 'constant.language', 'constant.other.option'], settings: { foreground: '#9a3412' } },
    { scope: ['variable.other', 'variable.parameter', 'meta.definition.variable'], settings: { foreground: '#23211d' } },
    { scope: ['variable.other.normal', 'punctuation.definition.variable', 'variable.other.readwrite.shell'], settings: { foreground: '#6d3fa0' } },
    { scope: ['entity.name.command', 'support.function.builtin'], settings: { foreground: '#2b4a7a', fontStyle: 'bold' } },
  ],
};
export const LANG_NAME: Record<string, string> = { bash: 'Shell', python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript' };
