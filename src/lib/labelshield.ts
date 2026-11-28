import { z } from 'zod';

export const dietaryProfiles = [
  'Standard',
  'Diabetic',
  'Acne-Prone',
  'Nut/Dairy Allergy',
  'Sensitive Skin',
  'Sulfate/Paraben-Free',
] as const;

export type DietaryProfile = (typeof dietaryProfiles)[number];

export const buyingProblems = [
  'Acne-Prone & Oily Skin',
  'Diabetic / Low-Glycemic Diet',
  'Sensitive & Rosacea-Prone Skin',
  'Hair Fall & Scalp Health',
  'High-Protein Clean Fitness',
  'Child & Toddler Safe Food',
] as const;

export const analysisSchema = z.object({
  productName: z.string().max(180),
  productCategory: z.enum(['Food & Beverage', 'Skincare & Cosmetics', 'Personal Care']).optional(),
  score: z.number().int().min(0).max(100),
  verdict: z.string().max(400),
  ingredients: z.array(z.string().max(180)).min(1).max(100),
  claimAudits: z
    .array(
      z.object({
        claim: z.string().max(180),
        reality: z.string().max(260),
        status: z.enum(['Verified', 'Misleading', 'Greenwashed']),
      })
    )
    .max(6)
    .default([]),
  threats: z
    .array(
      z.object({
        alias: z.string().max(180),
        decoded: z.string().max(180),
        severity: z.enum(['High Risk', 'Moderate', 'Safe']),
        reason: z.string().max(700),
        profiles: z.array(z.enum(dietaryProfiles)),
      })
    )
    .max(20),
  saferAlternatives: z
    .array(
      z.object({
        name: z.string().max(180),
        whyBetter: z.string().max(260),
        lookFor: z.string().max(180),
      })
    )
    .max(4)
    .default([]),
  uncertainty: z.string().max(600),
});

export type Analysis = z.infer<typeof analysisSchema>;

export const blueprintSchema = z.object({
  problemTitle: z.string().max(140),
  domain: z.enum(['Skincare & Haircare', 'Food & Nutrition', 'Wellness']),
  summary: z.string().max(320),
  topIngredients: z
    .array(
      z.object({
        name: z.string().max(120),
        preferenceLevel: z.enum(['Must-Have #1', 'High Preference', 'Supporting Active']),
        idealSpec: z.string().max(140),
        benefit: z.string().max(260),
      })
    )
    .min(3)
    .max(6),
  avoidIngredients: z
    .array(
      z.object({
        name: z.string().max(120),
        hiddenAliases: z.string().max(160),
        whyAvoid: z.string().max(220),
      })
    )
    .min(2)
    .max(5),
  buyingChecklist: z.array(z.string().max(180)).min(2).max(5),
});

export type BuyingBlueprint = z.infer<typeof blueprintSchema>;

export const blueprintInputSchema = z.object({
  problem: z.string().min(2).max(160),
});

export const followUpInputSchema = z.object({
  productName: z.string().max(180),
  ingredients: z.array(z.string().max(180)).max(100),
  profiles: z.array(z.enum(dietaryProfiles)).min(1).max(6),
  question: z.string().min(2).max(400),
});

export const scanInputSchema = z
  .object({
    profiles: z.array(z.enum(dietaryProfiles)).min(1).max(6),
    sample: z.enum(['protein', 'biscuits', 'yogurt', 'facewash']).optional(),
    image: z
      .string()
      .max(6000000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
      .optional(),
  })
  .refine((v) => Boolean(v.sample) !== Boolean(v.image), 'Provide one label image or sample.');

export const samples = {
  protein: {
    name: '“Healthy” Protein Bar',
    category: 'THE FITNESS FAVORITE',
    claim: 'High protein. No added sugar.',
    label:
      'Ingredients: milk protein blend (whey protein concentrate, milk protein isolate), maltodextrin, dates, peanuts, cocoa powder, palm oil, soy lecithin, natural flavour. Contains milk, peanuts and soy. Claims: Healthy protein bar, high protein, no added sugar.',
  },
  biscuits: {
    name: '0% Maida Digestive Biscuits',
    category: 'THE TEATIME CLASSIC',
    claim: '0% maida. 100% honest?',
    label:
      'Ingredients: whole wheat flour (55%), refined wheat flour (15%), sugar, palm oil, invert sugar syrup, wheat bran, raising agents (INS 500(ii), INS 503(ii)), salt, emulsifier (INS 322), artificial vanilla flavour. May contain milk and nuts. Front claim: 0% maida digestive biscuits.',
  },
  yogurt: {
    name: 'Flavored Kids Yogurt',
    category: 'THE LUNCHBOX REGULAR',
    claim: 'Fruit goodness for little ones.',
    label:
      'Ingredients: pasteurised milk, sugar, strawberry preparation (6%) [strawberry pulp, sugar, modified starch, colour INS 120], skimmed milk powder, gelatin, natural and artificial strawberry flavour, live yogurt cultures. Contains milk. Claim: fruit goodness for growing kids.',
  },
  facewash: {
    name: '“100% Herbal” Neem Face Wash',
    category: 'THE SKINCARE GREENWASH',
    claim: '100% Herbal & Gentle. Oil-Free Glow.',
    label:
      'Ingredients: Aqua, Sodium Laureth Sulfate (SLES), Cocamidopropyl Betaine, Glycerin, Isopropyl Myristate, Methylparaben, Propylparaben, Azadirachta Indica (Neem) Leaf Extract, Parfum (Synthetic Fragrance), CI 19140, CI 42090. Front claim: 100% Herbal & Gentle, Oil-Free.',
  },
} as const;

export function scoreTone(score: number) {
  return score >= 80 ? 'safe' : score >= 50 ? 'moderate' : 'risk';
}

export function compressionSize(width: number, height: number) {
  const ratio = Math.min(1, 1024 / width);
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

export async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a photo of the ingredient label.');
  if (file.size > 30 * 1024 * 1024) throw new Error('Please choose a photo smaller than 30 MB.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const size = compressionSize(bitmap.width, bitmap.height);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('This device could not prepare the photo.');
  }
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}