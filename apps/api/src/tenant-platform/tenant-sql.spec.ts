import { describe, expect, it } from 'vitest';
import { tenantSql } from './tenant-sql';

describe('tenantSql', () => {
  it('devuelve el schema entre comillas dobles', () => {
    expect(tenantSql('tenant_0123456789ab').sql).toBe('"tenant_0123456789ab"');
  });

  it.each(['public', 'tenant_x"; DROP SCHEMA public; --', 'Tenant_0123456789ab'])(
    'rechaza "%s"',
    (name) => {
      expect(() => tenantSql(name)).toThrow();
    },
  );
});
