import { config } from '../src/config.js';

// Tests must never call the real OpenAI API, even if a key is present in the parent environment.
config.openaiKey = '';
config.enableAi = true;
