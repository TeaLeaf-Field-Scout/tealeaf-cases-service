import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { CaptureClientService } from './capture-client.service.js';

describe('CaptureClientService', () => {
  const originalFetch = global.fetch;

  const mockConfig = {
    get: jest.fn<(key: string) => unknown>(),
  };

  async function buildService() {
    const module = await Test.createTestingModule({
      providers: [
        CaptureClientService,
        { provide: ConfigService, useValue: mockConfig },
      ],
    }).compile();

    return module.get(CaptureClientService);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockConfig.get.mockImplementation((key: string) => {
      if (key === 'captureApiUrl') return 'http://127.0.0.1:3002';
      if (key === 'captureTimeoutMs') return 5000;
      return undefined;
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns available evidence when Capture responds with 200 and valid payload', async () => {
    const payload = {
      revisions: [
        {
          revisionId: 'OBSR-014-1',
          revisionNumber: 1,
          appliedAt: '2026-12-26T08:00:00Z',
        },
      ],
      imageIds: ['IMG-014-1'],
    };

    global.fetch = jest.fn<typeof fetch>().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => payload,
    } as Response);

    const service = await buildService();
    const result = await service.getObservationEvidence('OBS-014');

    expect(result).toEqual({
      availability: 'available',
      revisions: payload.revisions,
      imageIds: payload.imageIds,
    });
  });

  it('returns missing when Capture responds with 404', async () => {
    global.fetch = jest.fn<typeof fetch>().mockResolvedValue({
      status: 404,
      ok: false,
    } as Response);

    const service = await buildService();
    const result = await service.getObservationEvidence('OBS-999');

    expect(result).toEqual({
      availability: 'missing',
      revisions: [],
      imageIds: [],
    });
  });

  it('returns quarantined when Capture responds with 403 or 451', async () => {
    global.fetch = jest.fn<typeof fetch>().mockResolvedValue({
      status: 403,
      ok: false,
    } as Response);

    const service = await buildService();
    const result = await service.getObservationEvidence('OBS-014');

    expect(result).toEqual({
      availability: 'quarantined',
      revisions: [],
      imageIds: [],
    });
  });

  it('returns temporarily_unavailable when Capture API URL is not configured', async () => {
    mockConfig.get.mockReturnValue(undefined);

    const service = await buildService();
    const result = await service.getObservationEvidence('OBS-014');

    expect(result).toEqual({
      availability: 'temporarily_unavailable',
      revisions: [],
      imageIds: [],
    });
  });

  it('returns temporarily_unavailable on network failure or invalid payload', async () => {
    global.fetch = jest
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('Connection refused'));

    const service = await buildService();
    const result = await service.getObservationEvidence('OBS-014');

    expect(result).toEqual({
      availability: 'temporarily_unavailable',
      revisions: [],
      imageIds: [],
    });
  });
});
