import { z } from 'zod';

export const vitaminsSchema = z
  .object({
    vitamin_a_mcg: z.number().min(0).optional(),
    vitamin_b_complex_mg: z.number().min(0).optional(),
    vitamin_c_mg: z.number().min(0).optional(),
    vitamin_d_iu: z.number().min(0).optional(),
    vitamin_k_mcg: z.number().min(0).optional(),
  })
  .strict();

export const mineralsSchema = z
  .object({
    iron_mg: z.number().min(0).optional(),
    magnesium_mg: z.number().min(0).optional(),
    zinc_mg: z.number().min(0).optional(),
    calcium_mg: z.number().min(0).optional(),
    potassium_mg: z.number().min(0).optional(),
  })
  .strict();
