/** Blueprint API-3 (release audit INT-08): the author's own message hidden by moderation reads as a notice, never its text. */
import { describe, expect, it } from 'vitest';
import { chatText } from '../../../src/presentation/ui/i18n';

describe('chatText for a moderated message', () => {
  it('shows the notice instead of the text', () => {
    const line = chatText({ text: 'my words', kind: 'chat', moderated: true });
    expect(line).not.toContain('my words');
    expect(line).toContain('hidden after reports');
    expect(chatText({ text: 'my words', kind: 'chat' })).toBe('my words');
  });
});
