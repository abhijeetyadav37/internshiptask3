const { z } = require('zod');

const internshipSchema = z.object({
  title: z.string().trim().min(3).max(120),
  domain: z.string().trim().min(2).max(80),
  mode: z.enum(['Remote', 'Hybrid', 'On-site']),
  location: z.string().trim().min(2).max(100),
  skills: z.array(z.string().trim().min(1).max(40)).min(1).max(20),
  openings: z.number().int().min(1).max(1000),
  description: z.string().trim().max(2000).optional().default(''),
  company: z.string().trim().min(2).max(120).optional().default('Example Organisation'),
  application_url: z.string().url().max(500).refine(
    value => ['http:', 'https:'].includes(new URL(value).protocol),
    'Only HTTP and HTTPS URLs are allowed'
  ).nullable().optional()
}).strict();

function validateInternship(input) {
  return internshipSchema.safeParse(input);
}

module.exports = { validateInternship };