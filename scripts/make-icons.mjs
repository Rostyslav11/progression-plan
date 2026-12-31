// Redraws the icons in public/ from assets/icon.svg. Usage: npm run icons
import { makeIcons } from './lib/icon.mjs';

await makeIcons('assets/icon.svg', 'public');
