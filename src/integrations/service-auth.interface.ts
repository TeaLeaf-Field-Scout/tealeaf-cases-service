
import { UnauthorizedException } from '@nestjs/common';

export const SERVICE_AUTH_VERIFIER = 'SERVICE_AUTH_VERIFIER';

export type VerifiedServiceIdentity = {
  readonly serviceId: string;
  readonly scopes: readonly string[];
};

export interface ServiceAuthVerifier {
  verifyServiceRequest(
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedServiceIdentity>;
}

export class FailClosedServiceAuthVerifier
  implements ServiceAuthVerifier {
  async verifyServiceRequest(
    _headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedServiceIdentity> {
    throw new UnauthorizedException(
      'Service-to-service authentication is not yet configured.',
    );
  }
}
