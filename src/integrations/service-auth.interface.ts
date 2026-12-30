
import { UnauthorizedException } from '@nestjs/common';

/** DI token for the pluggable Central Identity service-to-service verifier. */
export const SERVICE_AUTH_VERIFIER = 'SERVICE_AUTH_VERIFIER';

export type VerifiedServiceIdentity = {
  readonly serviceId: string;
  readonly scopes: readonly string[];
};

/** Contract for authenticating internal microservice-to-microservice requests. */
export interface ServiceAuthVerifier {
  verifyServiceRequest(
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedServiceIdentity>;
}

/** Default fail-closed implementation used until the central service-auth contract is frozen. */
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
