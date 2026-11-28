import { z } from 'zod';

export const dietaryProfiles = ['Standard', 'Diabetic', 'Acne-Prone', 'Nut/Dairy Allergy'] as const;
export type DietaryProfile = typeof dietaryProfiles[number];
export const analysisSchema = z.object({
  productName: z.string().max(180),
  score: z.number().int().min(0).max(100),
  verdict: z.string().max(400),
  ingredients: z.array(z.string().max(180)).min(1).max(100),
  threats: z.array(z.object({ alias: z.string().max(180), decoded: z.string().max(180), severity: z.enum(['High Risk', 'Moderate', 'Safe']), reason: z.string().max(700), profiles: z.array(z.enum(dietaryProfiles)) })).max(20),
  uncertainty: z.string().max(600),
});
export type Analysis = z.infer<typeof analysisSchema>;
export const scanInputSchema = z.object({ profiles: z.array(z.enum(dietaryProfiles)).min(1).max(4), sample: z.enum(['protein', 'biscuits', 'yogurt']).optional(), image: z.string().max(6000000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).optional() }).refine(v => Boolean(v.sample) !== Boolean(v.image), 'Provide one label image or sample.');
export const samples = {
  protein: { name: '“Healthy” Protein Bar', category: 'THE FITNESS FAVORITE', claim: 'High protein. No added sugar.', label: 'Ingredients: milk protein blend (whey protein concentrate, milk protein isolate), maltodextrin, dates, peanuts, cocoa powder, palm oil, soy lecithin, natural flavour. Contains milk, peanuts and soy. Claims: Healthy protein bar, high protein, no added sugar.' },
  biscuits: { name: '0% Maida Digestive Biscuits', category: 'THE TEATIME CLASSIC', claim: '0% maida. 100% honest?', label: 'Ingredients: whole wheat flour (55%), refined wheat flour (15%), sugar, palm oil, invert sugar syrup, wheat bran, raising agents (INS 500(ii), INS 503(ii)), salt, emulsifier (INS 322), artificial vanilla flavour. May contain milk and nuts. Front claim: 0% maida digestive biscuits.' },
  yogurt: { name: 'Flavored Kids Yogurt', category: 'THE LUNCHBOX REGULAR', claim: 'Fruit goodness for little ones.', label: 'Ingredients: pasteurised milk, sugar, strawberry preparation (6%) [strawberry pulp, sugar, modified starch, colour INS 120], skimmed milk powder, gelatin, natural and artificial strawberry flavour, live yogurt cultures. Contains milk. Claim: fruit goodness for growing kids.' },
} as const;
export function scoreTone(score: number) { return score >= 80 ? 'safe' : score >= 50 ? 'moderate' : 'risk'; }
export function compressionSize(width: number, height: number) { const ratio = Math.min(1, 1024 / width); return { width: Math.round(width * ratio), height: Math.round(height * ratio) }; }
export async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a photo of the ingredient label.');
  if (file.size > 30 * 1024 * 1024) throw new Error('Please choose a photo smaller than 30 MB.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const size = compressionSize(bitmap.width, bitmap.height);
  canvas.width = size.width; canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) { bitmap.close(); throw new Error('This device could not prepare the photo.'); }
  ctx.drawImage(bitmap, 0, 0, size.width, size.height); bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}