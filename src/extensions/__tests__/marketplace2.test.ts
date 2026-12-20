import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCuratedCollections,
  buildCustomWidgetExtensionFromDef,
  buildMarketplaceCatalog,
  checkHostCompatibility,
  computePersonalizedRecommendations,
  DEFAULT_MARKETPLACE_FILTERS,
  filterAndSortCatalog,
  getSearchSuggestions,
  getTrustTier,
  inspectExtensionPreflight,
  normalizeMarketplaceTab,
} from '../../components/marketplace/marketplaceModel';
import { computeReviewSummaryMap } from '../../services/marketplaceService';
import type { HydratedPublishedExtension } from '../../services/extensionStoreService';
import type { CustomWidgetDefinition } from '../../types';
import { DEFAULT_GLOBAL_SETTINGS, mergeGlobalSettings } from '../../utils/storage';
import {
  installExtensionPackage,
  listInstalledExtensions,
  resetMemoryExtensionDbForTests,
} from '../extensionDb';
import {
  buildDevProjectFromOfficialPackage,
  OFFICIAL_EXTENSION_PACKAGES,
} from '../officialCatalog';
import { YUZU_ATELIER_VERSION, YUZU_SDK_VERSION } from '../types';
import { validateExtensionProject } from '../validator';

function makePublishedPlugin(overrides?: Partial<HydratedPublishedExtension>): HydratedPublishedExtension {
  const id = overrides?.extensionId || 'plugin.test.helper';
  const version = overrides?.version || '1.2.0';
  return {
    id: overrides?.id || 'pub_plugin_1',
    extensionId: id,
    kind: 'plugin',
    name: 'cp-helper',
    displayName: 'CP Fast Helper',
    description: 'Generates fast I/O boilerplate and timing helpers.',
    longDescription: 'Long description',
    author: 'Tester',
    authorUid: 'uid_tester',
    icon: 'Workflow',
    category: 'Competitive',
    tags: ['cpp', 'fast-io', 'competitive'],
    version,
    sdkVersion: YUZU_SDK_VERSION,
    yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
    permissions: ['editor.read', 'notification.show'],
    dependencies: {},
    changelog: 'Added snippet',
    status: 'published',
    manifest: {
      id,
      name: 'cp-helper',
      displayName: 'CP Fast Helper',
      kind: 'plugin',
      version,
      sdkVersion: YUZU_SDK_VERSION,
      yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
      description: 'Generates fast I/O boilerplate and timing helpers.',
      author: 'Tester',
      icon: 'Workflow',
      category: 'Competitive',
      tags: ['cpp', 'fast-io', 'competitive'],
      entry: 'plugin.js',
      permissions: ['editor.read', 'notification.show'],
      dependencies: {},
    },
    bundleJson: '',
    likeCount: 5,
    installCount: 12,
    featured: true,
    createdAt: '2026-02-01',
    updatedAt: '2026-03-01',
    filesMap: {
      'plugin.js': {
        path: 'plugin.js',
        language: 'javascript',
        content: 'yuzu.notify("ok", "Ready");',
        updatedAt: Date.now(),
      },
    },
    ...overrides,
  };
}

test('normalizeMarketplaceTab maps legacy installed/updates/mine tabs cleanly to library', () => {
  assert.deepEqual(normalizeMarketplaceTab('installed'), {
    tab: 'library',
    librarySubTab: 'installed',
  });
  assert.deepEqual(normalizeMarketplaceTab('updates'), {
    tab: 'library',
    librarySubTab: 'updates',
  });
  assert.deepEqual(normalizeMarketplaceTab('mine'), {
    tab: 'library',
    librarySubTab: 'favorites',
  });
  assert.deepEqual(normalizeMarketplaceTab('custom-widgets'), {
    tab: 'custom-widgets',
  });
});

test('mergeGlobalSettings preserves favoriteExtensionIds and recentlyViewedStoreIds', () => {
  const merged = mergeGlobalSettings({
    favoriteExtensionIds: ['plugin.test.helper', 'plugin.test.helper'],
    recentlyViewedStoreIds: ['ext:plugin.test.helper', 'theme:yuzu-dark'],
  });
  assert.deepEqual(merged.favoriteExtensionIds, ['plugin.test.helper']);
  assert.deepEqual(merged.recentlyViewedStoreIds, ['ext:plugin.test.helper', 'theme:yuzu-dark']);
});

test('buildMarketplaceCatalog normalizes widgets, plugins, themes, custom widgets & real reviews', () => {
  const customDef: CustomWidgetDefinition = {
    id: 'cw_notes_1',
    name: 'Contest Scratchpad',
    description: 'Notes during contest rounds',
    category: 'Utilities',
    icon: 'StickyNote',
    template: 'note',
    defaultContent: 'Check 64-bit overflow',
    defaultColSpan: 1,
    defaultRowSpan: 1,
  };

  const plugin = makePublishedPlugin();
  const reviews = computeReviewSummaryMap([
    {
      id: 'rev1',
      targetKind: 'plugin',
      targetId: plugin.extensionId,
      authorUid: 'u1',
      authorName: 'Alice',
      rating: 5,
      title: 'Great',
      comment: 'Very fast',
      status: 'visible',
      createdAt: '2026-03-01T00:00:00Z',
      updatedAt: '2026-03-01T00:00:00Z',
    },
    {
      id: 'rev2',
      targetKind: 'plugin',
      targetId: plugin.extensionId,
      authorUid: 'u2',
      authorName: 'Bob',
      rating: 3,
      title: 'Good',
      comment: 'Solid',
      status: 'visible',
      createdAt: '2026-03-02T00:00:00Z',
      updatedAt: '2026-03-02T00:00:00Z',
    },
  ]);

  const settings = mergeGlobalSettings({
    ...DEFAULT_GLOBAL_SETTINGS,
    customWidgetDefs: [customDef],
    favoriteExtensionIds: [plugin.extensionId],
  });

  const catalog = buildMarketplaceCatalog({
    settings,
    publishedExtensions: [plugin],
    installedExtensions: [
      {
        id: plugin.extensionId,
        kind: 'plugin',
        manifest: { ...plugin.manifest, version: '1.0.0' },
        files: plugin.filesMap,
        enabled: true,
        source: 'marketplace',
        installedVersion: '1.0.0',
        installedAt: 1000,
        updatedAt: 1000,
      },
    ],
    publishedThemes: [],
    extensionThemes: [],
    reviewSummaries: reviews,
  });

  const foundPlugin = catalog.find((i) => i.targetId === plugin.extensionId);
  assert.ok(foundPlugin);
  assert.equal(foundPlugin.averageRating, 4);
  assert.equal(foundPlugin.reviewCount, 2);
  assert.equal(foundPlugin.hasUpdate, true);
  assert.equal(foundPlugin.isFavorited, true);

  const foundCustom = catalog.find((i) => i.targetKind === 'custom-widget' && i.targetId === 'cw_notes_1');
  assert.ok(foundCustom);
  assert.equal(foundCustom.title, 'Contest Scratchpad');

  const themes = catalog.filter((i) => i.targetKind === 'theme');
  assert.ok(themes.length >= 3);
});

test('filterAndSortCatalog, getSearchSuggestions, Smart Discovery, and Collections work on real catalog data', () => {
  const settings = mergeGlobalSettings({
    ...DEFAULT_GLOBAL_SETTINGS,
    favoriteWidgetIds: ['test-runner-suite'],
  });
  const plugin = makePublishedPlugin();
  const catalog = buildMarketplaceCatalog({
    settings,
    publishedExtensions: [plugin],
    installedExtensions: [],
    publishedThemes: [],
    extensionThemes: [],
  });

  const suggestions = getSearchSuggestions('competitve', catalog, ['yuzu-dark']);
  assert.ok(suggestions.didYouMean.length >= 1);
  assert.deepEqual(suggestions.history, ['yuzu-dark']);

  const filtered = filterAndSortCatalog(catalog, {
    ...DEFAULT_MARKETPLACE_FILTERS,
    kind: 'plugin',
    installStatus: 'not-installed',
  });
  assert.ok(filtered.some((item) => item.targetId === plugin.extensionId));
  assert.ok(filtered.length >= 4);

  const recs = computePersonalizedRecommendations(catalog, []);
  assert.ok(recs.length >= 1);
  assert.ok(recs[0].reason.length > 0);

  const cols = buildCuratedCollections(catalog, [
    {
      id: 'col_featured',
      title: 'Featured Editorial',
      description: 'Curated set',
      tagline: 'Staff Picks',
      kind: 'mixed',
      itemRefs: [plugin.extensionId, 'builtin:code-editor'],
      status: 'published',
      sortOrder: 1,
      createdByUid: 'admin1',
      createdAt: '2026-03-01T00:00:00Z',
      updatedAt: '2026-03-01T00:00:00Z',
    },
  ]);
  assert.ok(cols.some((c) => c.id === 'col_featured' && c.items.length === 2));
});

test('checkHostCompatibility and inspectExtensionPreflight detect incompatibilities and missing dependencies', () => {
  const incompat = checkHostCompatibility('^3.0.0', '2.0.0');
  assert.equal(incompat.compatible, false);
  assert.equal(incompat.reasons.length, 2);

  const settings = mergeGlobalSettings(DEFAULT_GLOBAL_SETTINGS);
  const depPlugin = makePublishedPlugin({
    extensionId: 'plugin.needs.dep',
    yuzuVersion: '^9.0.0',
    dependencies: { 'plugin.missing.core': '^1.0.0' },
    manifest: {
      ...makePublishedPlugin().manifest,
      id: 'plugin.needs.dep',
      yuzuVersion: '^9.0.0',
      dependencies: { 'plugin.missing.core': '^1.0.0' },
    },
  });
  const catalog = buildMarketplaceCatalog({
    settings,
    publishedExtensions: [depPlugin],
    installedExtensions: [],
    publishedThemes: [],
    extensionThemes: [],
  });

  const item = catalog.find((i) => i.targetId === 'plugin.needs.dep')!;
  const report = inspectExtensionPreflight(item, []);
  assert.equal(report.compatible, false);
  assert.equal(report.canInstall, false);
  assert.equal(report.missingDependencies.length, 1);
  assert.equal(report.missingDependencies[0].id, 'plugin.missing.core');
});

test('buildCustomWidgetExtensionFromDef creates a valid extension package installable into extensionDb', async () => {
  resetMemoryExtensionDbForTests();
  const def: CustomWidgetDefinition = {
    id: 'cw_check_1',
    name: 'DP Checklist',
    description: 'Dynamic programming checklist',
    category: 'Utilities',
    icon: 'CheckSquare',
    template: 'checklist',
    defaultContent: '[x] Define state\n[ ] Verify base cases',
    defaultColSpan: 1,
    defaultRowSpan: 1,
  };

  const built = buildCustomWidgetExtensionFromDef(def);
  const installed = await installExtensionPackage({
    manifest: built.manifest,
    files: built.files,
    visualWidget: built.visualWidget,
    source: 'local-dev',
  });

  assert.equal(installed.kind, 'widget');
  assert.equal(installed.manifest.displayName, 'DP Checklist');
  const all = await listInstalledExtensions();
  assert.ok(all.some((e) => e.id === built.manifest.id));
});

test('all OFFICIAL_EXTENSION_PACKAGES pass validation, install into extensionDb, and appear in catalog as official', async () => {
  resetMemoryExtensionDbForTests();
  assert.equal(OFFICIAL_EXTENSION_PACKAGES.length, 6);

  const widgets = OFFICIAL_EXTENSION_PACKAGES.filter((p) => p.kind === 'widget');
  const plugins = OFFICIAL_EXTENSION_PACKAGES.filter((p) => p.kind === 'plugin');
  assert.equal(widgets.length, 3);
  assert.equal(plugins.length, 3);

  for (const pkg of OFFICIAL_EXTENSION_PACKAGES) {
    const project = buildDevProjectFromOfficialPackage(pkg, { displayName: 'Tester', uid: 'uid_test' });
    const report = validateExtensionProject(project, new Map());
    const blockingIssues = report.issues.filter(
      (i) => i.severity === 'error' || i.severity === 'critical'
    );
    assert.deepEqual(
      blockingIssues,
      [],
      `Expected no blocking validation issues for ${pkg.extensionId}, got: ${JSON.stringify(blockingIssues)}`
    );
    assert.equal(report.canInstall, true, `Expected ${pkg.extensionId} to be installable`);

    const installed = await installExtensionPackage({
      manifest: pkg.manifest,
      files: pkg.files,
      visualWidget: pkg.visualWidget,
      pluginWorkflow: pkg.pluginWorkflow,
      source: 'marketplace',
    });
    assert.equal(installed.id, pkg.extensionId);
    assert.equal(installed.kind, pkg.kind);
  }

  const allInstalled = await listInstalledExtensions();
  assert.equal(allInstalled.length, OFFICIAL_EXTENSION_PACKAGES.length);

  const catalog = buildMarketplaceCatalog({
    settings: mergeGlobalSettings(DEFAULT_GLOBAL_SETTINGS),
    publishedExtensions: [],
    installedExtensions: [],
    publishedThemes: [],
    extensionThemes: [],
  });

  for (const pkg of OFFICIAL_EXTENSION_PACKAGES) {
    const found = catalog.find((i) => i.targetId === pkg.extensionId);
    assert.ok(found, `Expected ${pkg.extensionId} in marketplace catalog`);
    assert.equal(found.isOfficial, true);
    assert.equal(found.trustTier, 'official');
    assert.ok(found.officialPackage);
  }
});

test('getTrustTier and buildMarketplaceCatalog block admin-badge spoofing via authorHandle', () => {
  const adminUids = new Set(['uid_verified_admin']);

  // Handle alone never grants verified-admin
  assert.equal(
    getTrustTier({ authorUid: 'uid_attacker', adminUids, isValidated: true }),
    'validated'
  );
  assert.equal(
    getTrustTier({ authorUid: undefined, adminUids, isValidated: true }),
    'validated'
  );
  assert.equal(
    getTrustTier({ authorUid: 'uid_verified_admin', adminUids, isValidated: true }),
    'verified-admin'
  );

  const spoofedPublished = makePublishedPlugin({
    id: 'pub_spoof_1',
    extensionId: 'plugin.attacker.spoof',
    author: 'Fake Admin',
    authorUid: 'uid_attacker',
    authorHandle: 'nqb',
    manifest: {
      ...makePublishedPlugin().manifest,
      id: 'plugin.attacker.spoof',
      authorHandle: 'nqb',
      authorUid: 'uid_attacker',
    },
  });

  const genuineAdminPublished = makePublishedPlugin({
    id: 'pub_admin_1',
    extensionId: 'plugin.admin.legit',
    author: 'Real Admin',
    authorUid: 'uid_verified_admin',
    authorHandle: 'custom_handle',
    manifest: {
      ...makePublishedPlugin().manifest,
      id: 'plugin.admin.legit',
      authorHandle: 'custom_handle',
      authorUid: 'uid_verified_admin',
    },
  });

  const catalog = buildMarketplaceCatalog({
    settings: mergeGlobalSettings(DEFAULT_GLOBAL_SETTINGS),
    publishedExtensions: [spoofedPublished, genuineAdminPublished],
    installedExtensions: [
      {
        id: 'plugin.local.spoof',
        kind: 'plugin',
        manifest: {
          ...makePublishedPlugin().manifest,
          id: 'plugin.local.spoof',
          authorHandle: '@NQB',
          authorUid: 'uid_attacker',
        },
        files: makePublishedPlugin().filesMap,
        enabled: true,
        source: 'zip-import',
        installedVersion: '1.0.0',
        installedAt: 1000,
        updatedAt: 1000,
        authorHandle: 'nqb',
        authorUid: 'uid_attacker',
      },
    ],
    publishedThemes: [],
    extensionThemes: [],
    adminUids,
  });

  const spoofPubItem = catalog.find((i) => i.targetId === 'plugin.attacker.spoof');
  assert.ok(spoofPubItem);
  assert.notEqual(spoofPubItem.trustTier, 'verified-admin');
  assert.equal(spoofPubItem.trustTier, 'validated');

  const spoofLocalItem = catalog.find((i) => i.targetId === 'plugin.local.spoof');
  assert.ok(spoofLocalItem);
  assert.notEqual(spoofLocalItem.trustTier, 'verified-admin');
  assert.equal(spoofLocalItem.trustTier, 'validated');

  const realAdminItem = catalog.find((i) => i.targetId === 'plugin.admin.legit');
  assert.ok(realAdminItem);
  assert.equal(realAdminItem.trustTier, 'verified-admin');
});
