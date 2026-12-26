
import { describe, expect, it, jest } from '@jest/globals';

import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { SendAiPromptDto } from './dto/assistant.dto.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';
import type { RequestWithUser } from '../auth/auth.types.js';

describe('AssistantController', () => {
  it('delegates the prompt and authenticated user to AssistantService', async () => {
    const expectedResponse = {
      answer: 'Blister blight may be relevant.',
      citations: ['DIS-001', 'SYM-001'],
      degraded: false,
    };

    const sendPrompt = jest.fn<
      (
        dto: SendAiPromptDto,
        user: AuthenticatedUser,
      ) => Promise<typeof expectedResponse>
    >().mockResolvedValue(expectedResponse);

    const controller = new AssistantController(
      { sendPrompt } as unknown as AssistantService,
    );

    const dto: SendAiPromptDto = {
      prompt: 'I can see translucent spots on tea leaves.',
    };

    const user: AuthenticatedUser = {
      userId: 'USER-001',
      role: 'DISEASE_EXPERT',
      estateIds: ['EST-001'],
    };

    const request = {
      user,
    } as RequestWithUser;

    const result = await controller.sendPrompt(dto, request);

    expect(result).toEqual(expectedResponse);
    expect(sendPrompt).toHaveBeenCalledWith(dto, user);
    expect(sendPrompt).toHaveBeenCalledTimes(1);
  });
});
