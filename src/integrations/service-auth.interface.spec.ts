import {
  describe,
  expect,
  it,
} from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import {
  FailClosedServiceAuthVerifier,
} from './service-auth.interface.js';

describe('FailClosedServiceAuthVerifier', () => {
  it('should always reject service authentication', async () => {
    const verifier = new FailClosedServiceAuthVerifier();

    await expect(
      verifier.verifyServiceRequest({
        'x-service-token': 'some-token',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('should provide the expected fail-closed message', async () => {
    const verifier = new FailClosedServiceAuthVerifier();

    await expect(
      verifier.verifyServiceRequest({}),
    ).rejects.toThrow(
      'Service-to-service authentication is not yet configured.',
    );
  });
});
