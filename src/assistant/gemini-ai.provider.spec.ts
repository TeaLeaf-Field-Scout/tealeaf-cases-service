
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { ConfigService } from '@nestjs/config';

import type {
  ActiveCatalogDto,
} from '../catalog/dto/catalog-response.dto.js';

import { GeminiAiProvider } from './gemini-ai.provider.js';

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
      ],
    },
  ],
};

describe('GeminiAiProvider', () => {
  let provider: GeminiAiProvider;

  let configService: {
    get: jest.Mock<(key: string) => string | number | undefined>;
  };

  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    configService = {
      get: jest.fn<(key: string) => string | number | undefined>(),
    };

    configService.get.mockImplementation((key: string) => {
      if (key === 'geminiApiKey') return 'test-api-key';
      if (key === 'geminiModel') return 'gemini-2.5-flash';
      if (key === 'aiTimeoutMs') return 8000;

      return undefined;
    });

    provider = new GeminiAiProvider(
      configService as unknown as ConfigService,
    );
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('returns an advisory and only valid catalogue citations', async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text:
                      'Blister blight may be relevant. DIS-001 SYM-001 DIS-999.',
                  },
                ],
              },
            },
          ],
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    const result = await provider.generateAdvisory(
      'What disease could cause translucent spots?',
      activeCatalog,
    );

    expect(result.degraded).toBe(false);
    expect(result.answer).toContain('Blister blight');
    expect(result.citations).toEqual(['DIS-001', 'SYM-001']);

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    const [url, options] = (
      globalThis.fetch as jest.MockedFunction<typeof fetch>
    ).mock.calls[0]!;

    expect(String(url)).toContain(
      'gemini-2.5-flash:generateContent',
    );

    expect(options?.headers).toMatchObject({
      'x-goog-api-key': 'test-api-key',
    });
  });

  it('throws when the API key is missing', async () => {
    const fetchMock = jest.fn<typeof fetch>();

    globalThis.fetch = fetchMock;

    configService.get.mockImplementation((key: string) => {
      if (key === 'geminiApiKey') return undefined;

      return undefined;
    });

    await expect(
      provider.generateAdvisory(
        'Explain this symptom.',
        activeCatalog,
      ),
    ).rejects.toThrow('Gemini API key is not configured.');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws when Gemini returns an HTTP error', async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'Service unavailable',
        }),
        {
          status: 503,
        },
      ),
    );

    await expect(
      provider.generateAdvisory(
        'Explain this symptom.',
        activeCatalog,
      ),
    ).rejects.toThrow('Gemini API request failed.');
  });

  it('throws when Gemini returns an empty advisory', async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '   ',
                  },
                ],
              },
            },
          ],
        }),
        {
          status: 200,
        },
      ),
    );

    await expect(
      provider.generateAdvisory(
        'Explain this symptom.',
        activeCatalog,
      ),
    ).rejects.toThrow('Gemini returned an empty advisory.');
  });
});
