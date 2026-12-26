
import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const CAPTURE_API_URL_KEY = 'captureApiUrl';
const CAPTURE_TIMEOUT_KEY = 'captureTimeoutMs';
const DEFAULT_TIMEOUT_MS = 5000;

export type EvidenceAvailability =
  | 'available'
  | 'missing'
  | 'quarantined'
  | 'temporarily_unavailable';

export interface CaptureRevision {
  revisionId: string;
  revisionNumber: number;
  appliedAt: string;
}

interface CaptureEvidenceResponse {
  revisions?: unknown;
  imageIds?: unknown;
}

export interface CaptureEvidenceResult {
  availability: EvidenceAvailability;
  revisions: CaptureRevision[];
  imageIds: string[];
}

@Injectable()
export class CaptureClientService {
  private readonly logger = new Logger(CaptureClientService.name);

  constructor(
    private readonly configService: ConfigService,
  ) { }

  async getObservationEvidence(
    observationId: string,
  ): Promise<CaptureEvidenceResult> {
    const baseUrl = this.configService
      .get<string>(CAPTURE_API_URL_KEY)
      ?.replace(/\/+$/, '');

    const timeoutMs =
      this.configService.get<number>(CAPTURE_TIMEOUT_KEY) ??
      DEFAULT_TIMEOUT_MS;

    if (!baseUrl) {
      this.logger.warn('Capture API URL is not configured.');

      return this.unavailableResult();
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      timeoutMs,
    );

    try {
      const response = await fetch(
        `${baseUrl}/api/v1/observations/${encodeURIComponent(
          observationId,
        )}/evidence`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          signal: controller.signal,
        },
      );

      if (response.status === 404) {
        return {
          availability: 'missing',
          revisions: [],
          imageIds: [],
        };
      }

      if (
        response.status === 403 ||
        response.status === 451
      ) {
        return {
          availability: 'quarantined',
          revisions: [],
          imageIds: [],
        };
      }

      if (!response.ok) {
        this.logger.warn(
          `Capture API returned HTTP ${response.status}.`,
        );

        return this.unavailableResult();
      }

      const data: unknown = await response.json();

      if (!this.isCaptureEvidenceResponse(data)) {
        this.logger.warn(
          'Capture API returned an invalid evidence response.',
        );

        return this.unavailableResult();
      }

      return {
        availability: 'available',
        revisions: data.revisions as CaptureRevision[],
        imageIds: data.imageIds as string[],
      };
    } catch (error: unknown) {
      this.logger.warn(
        `Capture API request failed: ${error instanceof Error
          ? error.message
          : 'Unknown error'
        }`,
      );

      return this.unavailableResult();
    } finally {
      clearTimeout(timeout);
    }
  }

  private unavailableResult(): CaptureEvidenceResult {
    return {
      availability: 'temporarily_unavailable',
      revisions: [],
      imageIds: [],
    };
  }

  private isCaptureEvidenceResponse(
    data: unknown,
  ): data is CaptureEvidenceResponse {
    if (
      typeof data !== 'object' ||
      data === null
    ) {
      return false;
    }

    const candidate = data as Record<string, unknown>;

    if (
      !Array.isArray(candidate.revisions) ||
      !Array.isArray(candidate.imageIds)
    ) {
      return false;
    }

    const validRevisions = candidate.revisions.every(
      (revision: unknown) => {
        if (
          typeof revision !== 'object' ||
          revision === null
        ) {
          return false;
        }

        const item = revision as Record<string, unknown>;

        return (
          typeof item.revisionId === 'string' &&
          item.revisionId.length > 0 &&
          typeof item.revisionNumber === 'number' &&
          Number.isInteger(item.revisionNumber) &&
          item.revisionNumber >= 1 &&
          typeof item.appliedAt === 'string' &&
          !Number.isNaN(Date.parse(item.appliedAt))
        );
      },
    );

    const validImageIds = candidate.imageIds.every(
      (imageId: unknown) =>
        typeof imageId === 'string' &&
        imageId.length > 0 &&
        imageId.length <= 128,
    );

    return validRevisions && validImageIds;
  }
}
