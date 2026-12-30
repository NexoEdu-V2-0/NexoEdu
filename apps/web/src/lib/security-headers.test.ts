import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Lo que `default-src` no cubre y hay que escribir aparte (HU-64, H3). */
const REQUIRED = ["base-uri 'self'", "form-action 'self'", "object-src 'none'"];

describe('CSP de la web', () => {
  const vercel = readFileSync('vercel.json', 'utf8');
  const nginx = readFileSync('nginx/default.conf.template', 'utf8');
  // vercel.json la trae una vez; nginx la repite en el server y en /assets/.
  const policies = [vercel, nginx].flatMap((file) =>
    [...file.matchAll(/"(default-src [^"]+)"/g)].map((match) => match[1] ?? ''),
  );

  it('está en los dos despliegues', () => {
    expect(policies).toHaveLength(3);
  });

  it('limita base-uri, form-action y object-src', () => {
    for (const policy of policies) {
      for (const directive of REQUIRED) expect(policy).toContain(directive);
    }
  });
});
