import { existsSync } from 'fs';
import * as path from 'path';

// Load apps/api/.env before anything reads process.env (Node >= 20.12 built-in loader).
const file = path.resolve(__dirname, '..', '.env');
if (existsSync(file)) process.loadEnvFile(file);
