import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS, findActiveNavItemId } from './admin-nav.model';

describe('findActiveNavItemId', () => {
  it('marks only Missions on the missions page, not Stars', () => {
    expect(findActiveNavItemId('/admin/stars/missions', ADMIN_NAV_ITEMS)).toBe('missions');
  });

  it('marks Stars on the stars page itself', () => {
    expect(findActiveNavItemId('/admin/stars', ADMIN_NAV_ITEMS)).toBe('stars');
  });

  it('marks only Membership codes on the codes page, not Memberships', () => {
    expect(findActiveNavItemId('/admin/memberships/codes', ADMIN_NAV_ITEMS)).toBe('membership-codes');
  });

  it('keeps a parent item marked on its own sub-pages and with a query string', () => {
    expect(findActiveNavItemId('/admin/products/new', ADMIN_NAV_ITEMS)).toBe('products');
    expect(findActiveNavItemId('/admin/stars?tab=rules', ADMIN_NAV_ITEMS)).toBe('stars');
  });

  it('does not treat a longer route name as a match', () => {
    expect(findActiveNavItemId('/admin/starsx', ADMIN_NAV_ITEMS)).toBeNull();
  });
});

describe('ADMIN_NAV_GROUPS membership group', () => {
  it('holds all membership, ELITE Business, loyalty and stars items', () => {
    const group = ADMIN_NAV_GROUPS.find((g) => g.id === 'membership');
    expect(group?.itemIds).toEqual([
      'memberships',
      'membership-codes',
      'business',
      'loyalty',
      'stars',
      'missions',
      'rewards',
      'cosmetics',
    ]);
  });

  it('puts each item in at most one group', () => {
    const ids = ADMIN_NAV_GROUPS.flatMap((g) => g.itemIds);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
