// The model behind the text calls, in one place because OpenAI retires them.
// It thinks before it answers unless told not to, and only accepts a
// temperature, or tools on chat completions, when it does not
export const TEXT_MODEL = {
  model: 'gpt-6-luna',
  reasoning_effort: 'none',
} as const;
