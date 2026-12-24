import { z } from 'zod';

export const MessageFormatSchema = z.enum(['whatsapp', 'email']);
export type MessageFormat = z.infer<typeof MessageFormatSchema>;

/** A stored template as an admin writes it. Saving replaces all three fields. */
export const MessageTemplateInputSchema = z.object({
  name: z.string().trim().min(1, 'Give the template a name.').max(80),
  format: MessageFormatSchema,
  body: z.string().trim().min(1, 'Write the message.').max(4000),
});
export type MessageTemplateInput = z.infer<typeof MessageTemplateInputSchema>;

export const MessageTemplateSchema = MessageTemplateInputSchema.extend({
  id: z.number().int(),
  updatedBy: z.string(),
  updatedAt: z.iso.datetime(),
});
export type MessageTemplate = z.infer<typeof MessageTemplateSchema>;
export const MessageTemplateListSchema = z.array(MessageTemplateSchema);
