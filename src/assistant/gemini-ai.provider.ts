
import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  ActiveCatalogDto,
} from '../catalog/dto/catalog-response.dto.js';

const GEMINI_API_KEY = 'geminiApiKey';
const GEMINI_MODEL = 'geminiModel';
const AI_TIMEOUT_MS = 'aiTimeoutMs';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 8000;
const GEMINI_API_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiAdvisoryResult {
  answer: string;
  citations: string[];
  degraded: false;
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
}

@Injectable()
export class GeminiAiProvider {
  private readonly logger = new Logger(GeminiAiProvider.name);

  constructor(
    private readonly configService: ConfigService,
  ) { }

  async generateAdvisory(
    prompt: string,
    activeCatalog: ActiveCatalogDto,
    caseContext?: string,
  ): Promise<GeminiAdvisoryResult> {
    const apiKey = this.configService.get<string>(GEMINI_API_KEY);

    if (!apiKey) {
      throw new Error('Gemini API key is not configured.');
    }

    const model =
      this.configService.get<string>(GEMINI_MODEL) ??
      DEFAULT_MODEL;

    const timeoutMs =
      this.configService.get<number>(AI_TIMEOUT_MS) ??
      DEFAULT_TIMEOUT_MS;

    const allowedCitations = this.getAllowedCitations(activeCatalog);

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      timeoutMs,
    );

    try {
      const url =
        `${GEMINI_API_BASE_URL}/${encodeURIComponent(model)}` +
        ':generateContent';

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  'You are a tea disease advisory assistant. ' +
                  'Use only the supplied active disease catalogue. ' +
                  'Do not invent diseases, symptoms, treatments, or facts. ' +
                  'Do not claim to make a confirmed diagnosis. ' +
                  'Explain uncertainty and recommend expert verification. ' +
                  'When making a catalogue-based statement, cite the exact ' +
                  'disease IDs (DIS-...) and symptom IDs (SYM-...) supplied. ' +
                  'Never cite IDs that are not in the supplied catalogue. ' +
                  'If the catalogue does not support an answer, say so.',
              },
            ],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: [
                    `Active catalogue:\n${JSON.stringify(activeCatalog)}`,
                    caseContext
                      ? `Case context:\n${caseContext}`
                      : '',
                    `User question:\n${prompt}`,
                    'Provide a concise advisory answer and include relevant catalogue IDs.',
                  ]
                    .filter(Boolean)
                    .join('\n\n'),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1024,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `Gemini API returned HTTP ${response.status}.`,
        );

        throw new Error('Gemini API request failed.');
      }

      const data: unknown = await response.json();

      if (!this.isGeminiApiResponse(data)) {
        throw new Error('Gemini returned an invalid response.');
      }

      const answer = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('\n')
        .trim();

      if (!answer) {
        throw new Error('Gemini returned an empty advisory.');
      }

      return {
        answer,
        citations: this.extractValidCitations(
          answer,
          allowedCitations,
        ),
        degraded: false,
      };
    } catch (error: unknown) {
      this.logger.warn(
        `Gemini advisory request failed: ${error instanceof Error ? error.message : 'Unknown error'
        }`,
      );

      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private getAllowedCitations(
    activeCatalog: ActiveCatalogDto,
  ): Set<string> {
    const citations = new Set<string>();

    for (const disease of activeCatalog.diseases) {
      citations.add(disease.diseaseId);

      for (const symptom of disease.symptoms) {
        citations.add(symptom.symptomId);
      }
    }

    return citations;
  }

  private extractValidCitations(
    answer: string,
    allowedCitations: Set<string>,
  ): string[] {
    const matches = answer.match(/\b(?:DIS|SYM)-\d+\b/g) ?? [];

    return [
      ...new Set(
        matches.filter((citation) =>
          allowedCitations.has(citation),
        ),
      ),
    ];
  }

  private isGeminiApiResponse(
    data: unknown,
  ): data is GeminiApiResponse {
    if (
      typeof data !== 'object' ||
      data === null
    ) {
      return false;
    }

    const candidate = data as GeminiApiResponse;

    return (
      Array.isArray(candidate.candidates) &&
      candidate.candidates.length > 0
    );
  }
}
