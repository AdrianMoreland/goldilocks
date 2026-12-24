import { describe, expect, it } from 'vitest';
import { renderMessageTemplate, unknownPlaceholders } from './message-template';
import { MessageTemplateInputSchema } from './message-template.schema';

const values = { customerName: 'Sam', items: '1 x coin\n2 x bar', validity: 'today', signature: 'Alex' };

describe('renderMessageTemplate', () => {
  it('fills every placeholder, with or without spaces, as often as it appears', () => {
    expect(renderMessageTemplate('Hi {{customerName}}, {{ customerName }}\n{{items}}\n{{validity}} {{signature}}', values)).toBe(
      'Hi Sam, Sam\n1 x coin\n2 x bar\ntoday Alex',
    );
  });

  it('leaves unknown names and single braces as written', () => {
    expect(renderMessageTemplate('{{spot}} {name} {{constructor}}', values)).toBe('{{spot}} {name} {{constructor}}');
  });

  it('never expands a value that itself looks like a placeholder or a replace pattern', () => {
    expect(renderMessageTemplate('{{customerName}}', { ...values, customerName: '{{signature}} $&' })).toBe('{{signature}} $&');
  });

  it('lists unknown placeholders once', () => {
    expect(unknownPlaceholders('{{spot}} {{ spot }} {{items}} {{custmerName}}')).toEqual(['spot', 'custmerName']);
  });
});

describe('MessageTemplateInputSchema', () => {
  it('trims and requires a name, a known format and a body', () => {
    expect(MessageTemplateInputSchema.parse({ name: ' A ', format: 'email', body: ' b ' })).toEqual({ name: 'A', format: 'email', body: 'b' });
    expect(MessageTemplateInputSchema.safeParse({ name: ' ', format: 'sms', body: '' }).success).toBe(false);
  });
});
