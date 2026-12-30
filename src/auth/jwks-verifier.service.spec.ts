
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { ConfigService } from '@nestjs/config';

import {
  generateKeyPairSync,
  sign,
  type KeyObject,
} from 'node:crypto';

import {
  JwksVerifierService,
  type SessionRevocationHook,
} from './jwks-verifier.service.js';

function createRsaKeyPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicExponent: 0x10001,
  });
}

function createJwk(
  publicKey: KeyObject,
  kid: string,
) {
  const exported = publicKey.export({
    format: 'jwk',
  });

  return {
    ...exported,
    kid,
    use: 'sig',
    alg: 'RS256',
  };
}

function createToken(
  privateKey: KeyObject,
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
): string {
  const encodedHeader = Buffer.from(
    JSON.stringify(header),
  ).toString('base64url');

  const encodedPayload = Buffer.from(
    JSON.stringify(payload),
  ).toString('base64url');

  const signingInput =
    `${encodedHeader}.${encodedPayload}`;

  const signature = sign(
    'RSA-SHA256',
    Buffer.from(signingInput, 'ascii'),
    privateKey,
  ).toString('base64url');

  return `${signingInput}.${signature}`;
}

function createPayload(): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);

  return {
    sub: 'user-001',
    sid: 'session-001',
    role: 'DISEASE_EXPERT',
    iss: 'https://identity.example.com',
    aud: 'tealeaf-cases',
    iat: now,
    exp: now + 300,
  };
}

describe('JwksVerifierService', () => {
  let service: JwksVerifierService;

  let publicKey: KeyObject;
  let privateKey: KeyObject;

  let configService: ConfigService;

  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    const keyPair = createRsaKeyPair();

    publicKey = keyPair.publicKey;
    privateKey = keyPair.privateKey;

    configService = {
      get: jest.fn((key: string) => {
        const values: Record<string, string> = {
          identityJwksUrl:
            'https://identity.example.com/.well-known/jwks.json',
          jwtIssuer:
            'https://identity.example.com',
          jwtAudience:
            'tealeaf-cases',
        };

        return values[key];
      }),
    } as unknown as ConfigService;

    service = new JwksVerifierService(configService);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function mockJwks(
    keys: Record<string, unknown>[],
  ) {
    const fetchMock = jest.fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ keys }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        ),
      );

    globalThis.fetch = fetchMock;

    return fetchMock;
  }

  it('verifies a valid RS256 token and returns claims', async () => {
    const jwk = createJwk(
      publicKey,
      'test-key-001',
    );

    const fetchMock = mockJwks([jwk]);

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
        typ: 'JWT',
      },
      createPayload(),
    );

    const result = await service.verifyToken(token);

    expect(result.sub).toBe('user-001');
    expect(result.sid).toBe('session-001');
    expect(result.role).toBe('DISEASE_EXPERT');

    expect(result.iss).toBe(
      'https://identity.example.com',
    );

    expect(result.aud).toBe('tealeaf-cases');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(['HS256', 'none'])(
    'rejects the %s algorithm',
    async (algorithm) => {
      const fetchMock = mockJwks([]);

      const token = createToken(
        privateKey,
        {
          alg: algorithm,
          kid: 'test-key-001',
        },
        createPayload(),
      );

      await expect(
        service.verifyToken(token),
      ).rejects.toThrow(
        'Unsupported JWT algorithm.',
      );

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('rejects a token containing an embedded jwk header', async () => {
    const fetchMock = mockJwks([]);

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
        jwk: createJwk(
          publicKey,
          'embedded-key',
        ),
      },
      createPayload(),
    );

    await expect(
      service.verifyToken(token),
    ).rejects.toThrow(
      'Embedded JWT keys are not permitted.',
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an expired token', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const payload = createPayload();

    payload.exp =
      Math.floor(Date.now() / 1000) - 60;

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      payload,
    );

    await expect(
      service.verifyToken(token),
    ).rejects.toThrow('JWT has expired.');
  });

  it('rejects a token with a future nbf claim', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const payload = createPayload();

    payload.nbf =
      Math.floor(Date.now() / 1000) + 120;

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      payload,
    );

    await expect(
      service.verifyToken(token),
    ).rejects.toThrow(
      'JWT is not active yet.',
    );
  });

  it('rejects a token with the wrong issuer', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const payload = createPayload();

    payload.iss =
      'https://wrong-identity.example.com';

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      payload,
    );

    await expect(
      service.verifyToken(token),
    ).rejects.toThrow('Invalid JWT issuer.');
  });

  it('rejects a token with the wrong audience', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const payload = createPayload();

    payload.aud = 'another-service';

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      payload,
    );

    await expect(
      service.verifyToken(token),
    ).rejects.toThrow('Invalid JWT audience.');
  });

  it('supports an audience array containing the configured audience', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const payload = createPayload();

    payload.aud = [
      'another-service',
      'tealeaf-cases',
    ];

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      payload,
    );

    const result = await service.verifyToken(token);

    expect(result.aud).toEqual([
      'another-service',
      'tealeaf-cases',
    ]);
  });

  it('refreshes JWKS when an unknown kid arrives', async () => {
    const rotatedJwk = createJwk(
      publicKey,
      'rotated-key-002',
    );

    const fetchMock = mockJwks([rotatedJwk]);

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'rotated-key-002',
      },
      createPayload(),
    );

    const result = await service.verifyToken(token);

    expect(result.sub).toBe('user-001');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the refreshed JWKS does not contain the kid', async () => {
    const fetchMock = mockJwks([
      createJwk(publicKey, 'different-key'),
    ]);

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'unknown-key',
      },
      createPayload(),
    );

    await expect(
      service.verifyToken(token),
    ).rejects.toThrow(
      'JWT signing key was not found.',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects a revoked session', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const revocationHook: SessionRevocationHook =
      jest.fn(async () => true);

    const verifier = new JwksVerifierService(
      configService,
      revocationHook,
    );

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      createPayload(),
    );

    await expect(
      verifier.verifyToken(token),
    ).rejects.toThrow(
      'Session validation failed.',
    );

    expect(revocationHook).toHaveBeenCalledWith(
      'session-001',
    );
  });

  it('fails closed when the session revocation check throws', async () => {
    mockJwks([
      createJwk(publicKey, 'test-key-001'),
    ]);

    const revocationHook: SessionRevocationHook =
      jest.fn(async () => {
        throw new Error(
          'Revocation service unavailable',
        );
      });

    const verifier = new JwksVerifierService(
      configService,
      revocationHook,
    );

    const token = createToken(
      privateKey,
      {
        alg: 'RS256',
        kid: 'test-key-001',
      },
      createPayload(),
    );

    await expect(
      verifier.verifyToken(token),
    ).rejects.toThrow(
      'Session validation failed.',
    );

    expect(revocationHook).toHaveBeenCalledWith(
      'session-001',
    );
  });
});
