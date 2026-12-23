/**
 * Shared attributes preventing browsers and Android WebView from showing
 * historical autofill / form-history popups on text and search fields.
 */
export const NO_AUTOFILL_TEXT_PROPS = {
  autoComplete: 'off',
  'aria-autocomplete': 'none' as const,
  autoCorrect: 'off' as const,
  autoCapitalize: 'none' as const,
  spellCheck: false,
  'data-lpignore': 'true',
  'data-form-type': 'other',
};
