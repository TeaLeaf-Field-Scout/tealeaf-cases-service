
import { describe, expect, it } from '@jest/globals';

import type { ActiveCatalogDto } from '../catalog/dto/catalog-response.dto.js';
import { buildDeterministicFallback } from './deterministic-fallback.util.js';

const activeCatalog: ActiveCatalogDto = {
  activeVersion: {
    versionNumber: 2,
    status: 'published',
    releaseNotes: null,
    publishedBy: 'test-user',
    publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  },
  diseases: [
    {
      diseaseId: 'DIS-001',
      name: 'Blister blight',
      pathogen: 'Exobasidium vexans',
      category: 'Fungal',
      status: 'active',
      catalogVersion: 2,
      summary: 'A fungal disease affecting tea leaves.',
      symptoms: [
        {
          symptomId: 'SYM-001',
          name: 'Translucent spots',
          plantPart: 'Leaf',
          description: 'Small translucent spots on young leaves.',
          progressionStage: 'Early',
        },
        {
          symptomId: 'SYM-002',
          name: 'Blisters',
          plantPart: 'Leaf',
          description: 'Raised blister-like lesions.',
          progressionStage: 'Advanced',
        },
      ],
    },
    {
      diseaseId: 'DIS-002',
      name: 'Grey blight',
      pathogen: 'Pestalotiopsis species',
      category: 'Fungal',
      status: 'active',
      catalogVersion: 2,
      summary: 'A fungal disease affecting tea foliage.',
      symptoms: [
        {
          symptomId: 'SYM-003',
          name: 'Grey lesions',
          plantPart: 'Leaf',
          description: 'Grey necrotic lesions on leaves.',
          progressionStage: 'Advanced',
        },
      ],
    },
  ],
};

describe('buildDeterministicFallback', () => {
  it('matches symptoms and returns disease and symptom citations', () => {
    const result = buildDeterministicFallback(
      'I can see small translucent spots on young leaves',
      activeCatalog,
    );

    expect(result.degraded).toBe(true);
    expect(result.answer).toContain('Blister blight');
    expect(result.citations).toContain('DIS-001');
    expect(result.citations).toContain('SYM-001');
  });

  it('returns a safe catalogue overview for a general prompt', () => {
    const result = buildDeterministicFallback(
      'Can you help me understand tea diseases?',
      activeCatalog,
    );

    expect(result.degraded).toBe(true);
    expect(result.answer).toContain('active disease catalogue');
    expect(result.answer).toContain('version 2');
    expect(result.citations).toEqual(['DIS-001', 'DIS-002']);
  });

  it('does not recommend a disease when no catalogue terms match', () => {
    const result = buildDeterministicFallback(
      'The weather is sunny today',
      activeCatalog,
    );

    expect(result.degraded).toBe(true);
    expect(result.answer).toContain(
      'I could not identify a specific disease',
    );
    expect(result.citations).toEqual(['DIS-001', 'DIS-002']);
  });
});
