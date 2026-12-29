import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf-8');

describe('empty state improvements', () => {

  it('has keyboard shortcut hints in the empty state', () => {
    expect(htmlSource).toContain('Cmd+T');
    expect(htmlSource).toContain('Cmd+,');
  });
});
