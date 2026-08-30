import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { envSchema } from './env.schema';

function keysFromEnvExample(path: string): Set<string> {
  const content = readFileSync(path, 'utf8');
  const keys = new Set<string>();
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = /^([A-Z0-9_]+)=/.exec(trimmed);
    if (match?.[1]) {
      keys.add(match[1]);
    }
  }
  return keys;
}

describe('.env.example / env schema parity', () => {
  it('lists exactly the keys the API env schema validates', () => {
    const exampleKeys = keysFromEnvExample(resolve(__dirname, '../../../../.env.example'));
    const schemaKeys = new Set(Object.keys(envSchema.shape));
    expect([...exampleKeys].sort()).toEqual([...schemaKeys].sort());
  });
});
