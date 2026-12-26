
import type {
  ActiveCatalogDto,
  DiseaseSummaryDto,
} from '../catalog/dto/catalog-response.dto.js';

export interface DeterministicFallbackResponse {
  answer: string;
  citations: string[];
  degraded: true;
}

/**
 * Creates a safe catalogue-grounded response without an external AI provider.
 * Only diseases and symptoms from the supplied active catalogue are considered.
 */
export function buildDeterministicFallback(
  prompt: string,
  activeCatalog: ActiveCatalogDto,
  caseContext?: string,
): DeterministicFallbackResponse {
  const normalizedPrompt = normalize(prompt);

  const matches = activeCatalog.diseases
    .map((disease) => ({
      disease,
      score: calculateMatchScore(normalizedPrompt, disease),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (matches.length === 0) {
    return {
      answer:
        `The active disease catalogue is at version ` +
        `${activeCatalog.activeVersion.versionNumber}. ` +
        `I could not identify a specific disease from the supplied description. ` +
        `Please compare the observed symptoms with the active catalogue ` +
        `or ask a disease expert to review the case.`,
      citations: activeCatalog.diseases.map(
        (disease) => disease.diseaseId,
      ),
      degraded: true,
    };
  }

  const bestMatches = matches.slice(0, 3);

  const descriptions = bestMatches.map(({ disease }) =>
    describeDisease(disease),
  );

  const contextNote = caseContext
    ? ` Case context: ${caseContext}.`
    : '';

  return {
    answer:
      `Based on the supplied description${contextNote}, ` +
      `the following active catalogue entries may be relevant:\n` +
      descriptions.join('\n') +
      '\n\nThis is preliminary guidance, not a confirmed diagnosis. ' +
      'A disease expert should verify the findings.',
    citations: collectCitations(bestMatches.map((item) => item.disease)),
    degraded: true,
  };
}

function calculateMatchScore(
  normalizedPrompt: string,
  disease: DiseaseSummaryDto,
): number {
  const diseaseTerms = [
    disease.name,
    disease.pathogen ?? '',
    disease.category,
    disease.summary ?? '',
  ];

  let score = 0;

  for (const term of diseaseTerms) {
    if (containsPhrase(normalizedPrompt, normalize(term))) {
      score += 2;
    }
  }

  for (const symptom of disease.symptoms) {
    const symptomTerms = [
      symptom.name,
      symptom.description ?? '',
      symptom.plantPart ?? '',
      symptom.progressionStage ?? '',
    ];

    if (
      symptomTerms.some((term) =>
        containsPhrase(normalizedPrompt, normalize(term)),
      )
    ) {
      score += 3;
    }
  }

  return score;
}

function describeDisease(disease: DiseaseSummaryDto): string {
  const symptomNames = disease.symptoms
    .map((symptom) => symptom.name)
    .join(', ');

  return (
    `- ${disease.name} (${disease.diseaseId}): ` +
    `${disease.summary ?? 'No summary available.'} ` +
    `Catalogue symptoms: ${symptomNames || 'Not specified'}.`
  );
}

function collectCitations(diseases: DiseaseSummaryDto[]): string[] {
  const citations = new Set<string>();

  for (const disease of diseases) {
    citations.add(disease.diseaseId);

    for (const symptom of disease.symptoms) {
      citations.add(symptom.symptomId);
    }
  }

  return [...citations];
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function containsPhrase(text: string, phrase: string): boolean {
  if (!phrase) {
    return false;
  }

  return ` ${text} `.includes(` ${phrase} `);
}
