import { createServerFn } from '@tanstack/react-start';
import {
  analysisSchema,
  blueprintInputSchema,
  blueprintSchema,
  followUpInputSchema,
  samples,
  scanInputSchema,
  type Analysis,
  type BuyingBlueprint,
} from './labelshield';

const PREFERRED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-2.5-flash-lite',
];

function getApiKey() {
  return (
    process.env['VITE_GEMINI_API_KEY'] ||
    process.env['GEMINI_API_KEY'] ||
    (import.meta as unknown as { env?: Record<string, string> }).env?.['VITE_GEMINI_API_KEY'] ||
    ''
  )
    .trim()
    .replace(/^["']|["']$/g, '');
}

async function discoverAvailableModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    if (!res.ok) return [];
    const data = await res.json();
    const models = (data.models ?? []) as Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    return models
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && m.name?.includes('gemini'))
      .map((m) => m.name!.replace(/^models\//, ''));
  } catch {
    return [];
  }
}

async function callGeminiJson(parts: Array<Record<string, unknown>>, responseSchema?: Record<string, unknown>) {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('MISSING_KEY: Add VITE_GEMINI_API_KEY to .env and restart npm run dev');

  const generationConfig: Record<string, unknown> = {
    response_mime_type: 'application/json',
    temperature: 0.2,
  };
  if (responseSchema) {
    generationConfig['response_schema'] = responseSchema;
  }

  let candidateModels = [...PREFERRED_MODELS];
  const errors: string[] = [];

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig,
        }),
      }
    );

    if (response.ok) {
      const result = await response.json();
      const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) return JSON.parse(rawText);
      errors.push(`${model}: empty response`);
      continue;
    }

    const errText = await response.text();
    errors.push(`${model} (${response.status}): ${errText.slice(0, 70)}`);

    if (response.status === 404 && i === PREFERRED_MODELS.length - 1) {
      const discovered = await discoverAvailableModels(apiKey);
      for (const d of discovered) {
        if (!candidateModels.includes(d)) candidateModels.push(d);
      }
    }
  }

  throw new Error(errors.join(' | '));
}

function getFallbackSampleAnalysis(sampleKey: keyof typeof samples): Analysis {
  const fallbacks: Record<keyof typeof samples, Analysis> = {
    protein: {
      productName: '"Healthy" Chocolate Peanut Protein Bar',
      productCategory: 'Food & Beverage',
      score: 44,
      verdict: 'Claims "No Added Sugar" while using high-glycemic maltodextrin and refined palm oil as top fillers.',
      ingredients: [
        'Milk Protein Blend (Whey Concentrate, Milk Isolate)',
        'Maltodextrin',
        'Dates',
        'Peanuts',
        'Cocoa Powder',
        'Palm Oil',
        'Soy Lecithin (INS 322)',
        'Natural Flavour',
      ],
      claimAudits: [
        {
          claim: 'No Added Sugar',
          reality: 'Uses Maltodextrin (GI ~105, higher than table sugar) + concentrated date paste.',
          status: 'Misleading',
        },
        {
          claim: 'High Protein Fitness Snack',
          reality: 'Contains whey & milk protein isolate, but diluted with refined palm oil.',
          status: 'Verified',
        },
      ],
      threats: [
        {
          alias: 'Maltodextrin',
          decoded: 'Ultra-Processed High-Glycemic Starch (GI 105)',
          severity: 'High Risk',
          reason: 'Spikes blood glucose faster than table sugar despite being legally excluded from "Added Sugar" lines.',
          profiles: ['Diabetic', 'Standard'],
        },
        {
          alias: 'Peanuts & Milk Protein Blend',
          decoded: 'Major Allergen Triggers (Peanut, Dairy, Soy)',
          severity: 'High Risk',
          reason: 'Direct primary ingredients containing peanut, whey/casein milk proteins, and soy lecithin.',
          profiles: ['Nut/Dairy Allergy'],
        },
        {
          alias: 'Palm Oil',
          decoded: 'Refined Saturated Vegetable Fat',
          severity: 'Moderate',
          reason: 'High palmitic acid content used as a cheap binder instead of nut butter or cocoa butter.',
          profiles: ['Standard', 'Diabetic'],
        },
      ],
      saferAlternatives: [
        {
          name: 'Whole-Nut & Whey/Pea Clean Protein Bar (No Maltodextrin)',
          whyBetter: 'Uses chicory root fiber (inulin) or monk fruit instead of glycemic maltodextrin.',
          lookFor: '100% Whey/Pea Protein, Almonds, Chicory Root Fiber, Cocoa Butter',
        },
        {
          name: 'Roasted Chana + Unsweetened Peanut Butter',
          whyBetter: 'Zero emulsifiers, zero palm oil, and slow-release complex carbs.',
          lookFor: 'Single-ingredient roasted peanuts + natural spices',
        },
      ],
      uncertainty: 'Exact protein-to-maltodextrin ratio is undisclosed on Indian FSSAI percentage declarations.',
    },
    biscuits: {
      productName: '"0% Maida" Digestive Biscuits',
      productCategory: 'Food & Beverage',
      score: 36,
      verdict: 'Front pack screams "0% Maida" while the back label explicitly lists 15% Refined Wheat Flour (Maida) plus Invert Syrup.',
      ingredients: [
        'Whole Wheat Flour (55%)',
        'Refined Wheat Flour / Maida (15%)',
        'Sugar',
        'Palm Oil',
        'Invert Sugar Syrup',
        'Wheat Bran',
        'Raising Agents (INS 500(ii), INS 503(ii))',
        'Emulsifier (INS 322)',
        'Artificial Vanilla Flavour',
      ],
      claimAudits: [
        {
          claim: '0% Maida',
          reality: 'Ingredient #2 is literally "Refined Wheat Flour (15%)" - which is the technical name for Maida.',
          status: 'Greenwashed',
        },
        {
          claim: 'Digestive Whole-Grain Biscuit',
          reality: 'Sugar + Invert Sugar Syrup + Palm Oil outweigh the digestive wheat bran.',
          status: 'Misleading',
        },
      ],
      threats: [
        {
          alias: 'Refined Wheat Flour (15%)',
          decoded: 'Maida (Bleached Refined Flour)',
          severity: 'High Risk',
          reason: 'Directly contradicts the "0% Maida" front-of-pack claim using technical nomenclature.',
          profiles: ['Standard', 'Diabetic'],
        },
        {
          alias: 'Sugar & Invert Sugar Syrup',
          decoded: 'Dual Simple Sugars (Sucrose + Glucose/Fructose)',
          severity: 'High Risk',
          reason: 'Two separate sugar entries listed to mask total free-sugar load and spike insulin rapidly.',
          profiles: ['Diabetic', 'Standard'],
        },
        {
          alias: 'Palm Oil & INS 322',
          decoded: 'Refined Palmolein + Soy Lecithin Emulsifier',
          severity: 'Moderate',
          reason: 'Calorie-dense refined fat combined with soy-derived emulsifier.',
          profiles: ['Nut/Dairy Allergy', 'Standard'],
        },
      ],
      saferAlternatives: [
        {
          name: '100% Stone-Ground Millet / Ragi Crackers (Zero Refined Flour)',
          whyBetter: 'True 0% refined wheat flour with higher fiber and lower glycemic impact.',
          lookFor: '100% Whole Ragi/Jowar, Cold-Pressed Oil, Jaggery/Stevia',
        },
        {
          name: 'Sugar-Free Oat & Flaxseed Digestive Thins',
          whyBetter: 'Beta-glucan soluble fiber slows glucose absorption.',
          lookFor: 'Rolled Oats >60%, Flaxseeds, Maltitol/Erythritol or Unsweetened',
        },
      ],
      uncertainty: 'Exact grams of added sugar per biscuit depend on serving size.',
    },
    yogurt: {
      productName: 'Flavored Kids Strawberry Yogurt',
      productCategory: 'Food & Beverage',
      score: 41,
      verdict: 'Marketed as "Fruit Goodness" with only 6% strawberry pulp, bulked up with added sugar, starch, and carmine dye (INS 120).',
      ingredients: [
        'Pasteurised Milk',
        'Sugar',
        'Strawberry Preparation (6% - Pulp, Sugar, Modified Starch, INS 120)',
        'Skimmed Milk Powder',
        'Gelatin',
        'Artificial Strawberry Flavour',
        'Live Yogurt Cultures',
      ],
      claimAudits: [
        {
          claim: 'Fruit Goodness for Little Ones',
          reality: 'Contains only 6% strawberry preparation (which itself contains added sugar & modified starch).',
          status: 'Greenwashed',
        },
        {
          claim: 'Natural Pink Berry Color',
          reality: 'Colored with INS 120 (Cochineal/Carmine) and artificial strawberry flavoring.',
          status: 'Misleading',
        },
      ],
      threats: [
        {
          alias: 'Sugar (Listed 2nd) + Modified Starch',
          decoded: 'High Free Sugar + Thickening Starch',
          severity: 'High Risk',
          reason: 'Sugar appears twice (base + fruit prep), turning probiotic yogurt into a high-glycemic dessert.',
          profiles: ['Diabetic', 'Standard'],
        },
        {
          alias: 'Colour INS 120',
          decoded: 'Carmine / Cochineal Red Dye',
          severity: 'Moderate',
          reason: 'Insect-derived crimson pigment used to simulate real strawberry color.',
          profiles: ['Standard'],
        },
        {
          alias: 'Pasteurised Milk & Skimmed Milk Powder',
          decoded: 'Concentrated Dairy Proteins (Casein & Whey)',
          severity: 'High Risk',
          reason: 'Primary dairy base unsafe for individuals with milk/lactose allergies.',
          profiles: ['Nut/Dairy Allergy'],
        },
      ],
      saferAlternatives: [
        {
          name: 'Plain Greek Curd / Hung Yogurt + Fresh Crushed Strawberries',
          whyBetter: '3x higher protein, zero artificial flavors, zero INS 120 dye, and 70% less sugar.',
          lookFor: 'Pasteurised Milk + Live Active Cultures ONLY',
        },
      ],
      uncertainty: 'Live probiotic CFU count at end of shelf life is not specified.',
    },
    facewash: {
      productName: '"100% Herbal" Neem Face Wash',
      productCategory: 'Skincare & Cosmetics',
      score: 32,
      verdict: 'Greenwashed as "100% Herbal & Oil-Free" while built on synthetic SLES detergent, pore-clogging Isopropyl Myristate, and parabens.',
      ingredients: [
        'Aqua',
        'Sodium Laureth Sulfate (SLES)',
        'Cocamidopropyl Betaine',
        'Glycerin',
        'Isopropyl Myristate',
        'Methylparaben',
        'Propylparaben',
        'Azadirachta Indica (Neem) Leaf Extract',
        'Parfum (Synthetic Fragrance)',
        'CI 19140',
        'CI 42090',
      ],
      claimAudits: [
        {
          claim: '100% Herbal & Gentle',
          reality: 'Primary cleanser is synthetic SLES + parabens + synthetic dyes (CI 19140/42090); Neem appears near the bottom.',
          status: 'Greenwashed',
        },
        {
          claim: 'Oil-Free Acne Glow',
          reality: 'Contains Isopropyl Myristate (Comedogenic Rating 5/5 - severe pore clogger).',
          status: 'Misleading',
        },
      ],
      threats: [
        {
          alias: 'Isopropyl Myristate',
          decoded: 'High-Comedogenic Synthetic Ester (5/5 Rating)',
          severity: 'High Risk',
          reason: 'Notoriously clogs pores and triggers closed comedones and inflammatory breakouts in acne-prone skin.',
          profiles: ['Acne-Prone'],
        },
        {
          alias: 'Sodium Laureth Sulfate (SLES)',
          decoded: 'Harsh Anionic Surfactant / Detergent',
          severity: 'High Risk',
          reason: 'Strips skin barrier lipids, causing rebound oiliness and irritation on sensitive skin.',
          profiles: ['Sulfate/Paraben-Free', 'Sensitive Skin'],
        },
        {
          alias: 'Methylparaben & Propylparaben',
          decoded: 'Synthetic Paraben Preservatives',
          severity: 'Moderate',
          reason: 'Endocrine-scrutinized synthetic preservatives flagged for sulfate/paraben-free routines.',
          profiles: ['Sulfate/Paraben-Free'],
        },
        {
          alias: 'Parfum & CI 19140 / CI 42090',
          decoded: 'Undisclosed Synthetic Fragrance & Coal-Tar Dyes',
          severity: 'Moderate',
          reason: 'Leading cause of contact dermatitis and redness in sensitive skin.',
          profiles: ['Sensitive Skin'],
        },
      ],
      saferAlternatives: [
        {
          name: '2% Salicylic Acid + Niacinamide Sulfate-Free Gel Cleanser',
          whyBetter: 'Unclogs pores without SLES stripping, parabens, or comedogenic esters.',
          lookFor: 'Salicylic Acid (BHA), Coco-Glucoside, Niacinamide, Fragrance-Free',
        },
        {
          name: 'Centella Asiatica + Panthenol Barrier Wash',
          whyBetter: 'Calms redness and cleanses gently at skin-neutral pH 5.5.',
          lookFor: 'Centella Asiatica, Panthenol (B5), Ceramides, Non-Comedogenic',
        },
      ],
      uncertainty: 'INCI lists do not disclose exact percentage of Neem extract or fragrance allergens.',
    },
  };
  return fallbacks[sampleKey];
}

function getFallbackBlueprint(problem: string): BuyingBlueprint {
  const lower = problem.toLowerCase();
  if (lower.includes('diabet') || lower.includes('sugar') || lower.includes('glycemic') || lower.includes('pcos')) {
    return {
      problemTitle: problem,
      domain: 'Food & Nutrition',
      summary: 'Prioritize slow-digesting soluble fibers, intact whole proteins, and zero-glycemic natural sweeteners while eliminating hidden glucose spikes.',
      topIngredients: [
        {
          name: 'Chicory Root Fiber (Inulin) & Psyllium Husk',
          preferenceLevel: 'Must-Have #1',
          idealSpec: 'At least 5g dietary fiber per serving',
          benefit: 'Blunts post-meal glucose spikes and feeds beneficial gut bacteria without raising insulin.',
        },
        {
          name: 'Whey Isolate / Pea & Mung Bean Protein',
          preferenceLevel: 'High Preference',
          idealSpec: 'At least 15g protein, under 3g net carbs',
          benefit: 'Slows gastric emptying and improves insulin sensitivity when paired with meals.',
        },
        {
          name: 'Monk Fruit Extract / Erythritol / Stevia',
          preferenceLevel: 'High Preference',
          idealSpec: 'Glycemic Index = 0',
          benefit: 'Provides sweetness with zero blood glucose or insulin response.',
        },
        {
          name: 'Ceylon Cinnamon & Whole Seeds (Chia/Flax)',
          preferenceLevel: 'Supporting Active',
          idealSpec: 'Whole ground seeds in top 5 ingredients',
          benefit: 'Omega-3 ALA + mucilage fiber stabilize fasting and post-meal blood sugar.',
        },
      ],
      avoidIngredients: [
        {
          name: 'Maltodextrin & Modified Corn Starch',
          hiddenAliases: 'Dextrin, Glucose Solids, Maize Starch',
          whyAvoid: 'Glycemic index of 95-110 - spikes blood sugar faster than pure table sugar.',
        },
        {
          name: 'Invert Sugar Syrup & High-Fructose Corn Syrup',
          hiddenAliases: 'Liquid Glucose, Sucrose, Cane Juice, Maltose',
          whyAvoid: 'Rapid hepatic fructose load driving insulin resistance and triglycerides.',
        },
        {
          name: 'Refined Wheat Flour (Maida)',
          hiddenAliases: 'Enriched Wheat Flour, Refined Flour',
          whyAvoid: 'Stripped of bran and germ; converts rapidly into glucose.',
        },
      ],
      buyingChecklist: [
        'Verify Fiber-to-Carb ratio is at least 1:5 on the nutrition panel.',
        'Reject any product listing Maltodextrin, Dextrose, or Invert Syrup in the top 5 ingredients.',
        'Check Total Sugars AND Added Sugars - manufacturers hide maltodextrin under starches.',
      ],
    };
  }

  return {
    problemTitle: problem,
    domain: 'Skincare & Haircare',
    summary: 'Look for clinically proven barrier-safe actives that regulate sebum, unclog pores, and calm inflammation without comedogenic esters or harsh sulfates.',
    topIngredients: [
      {
        name: 'Salicylic Acid (BHA)',
        preferenceLevel: 'Must-Have #1',
        idealSpec: '0.5% - 2% oil-soluble BHA',
        benefit: 'Penetrates deep inside sebum-filled pores to dissolve dead skin cells and prevent blackheads and acne.',
      },
      {
        name: 'Niacinamide (Vitamin B3)',
        preferenceLevel: 'High Preference',
        idealSpec: '2% - 5% concentration',
        benefit: 'Regulates excess sebum production, strengthens skin barrier, and fades post-acne marks.',
      },
      {
        name: 'Azelaic Acid / Zinc PCA',
        preferenceLevel: 'High Preference',
        idealSpec: '5% - 10% Azelaic or 1% Zinc PCA',
        benefit: 'Targets acne-causing bacteria (C. acnes) and reduces inflammatory redness gently.',
      },
      {
        name: 'Centella Asiatica (Cica) & Panthenol',
        preferenceLevel: 'Supporting Active',
        idealSpec: 'Madecassoside + Vitamin B5',
        benefit: 'Accelerates skin recovery and prevents dryness caused by active acne treatments.',
      },
    ],
    avoidIngredients: [
      {
        name: 'Isopropyl Myristate & Isopropyl Palmitate',
        hiddenAliases: 'Myristyl Myristate, Ethylhexyl Palmitate',
        whyAvoid: 'Comedogenic rating 4-5/5; heavily clogs pores and triggers cystic breakouts.',
      },
      {
        name: 'Sodium Lauryl / Laureth Sulfate (SLS / SLES)',
        hiddenAliases: 'Ammonium Lauryl Sulfate',
        whyAvoid: 'Strips protective barrier lipids, triggering rebound oiliness and irritation.',
      },
      {
        name: 'Coconut Oil & Lauric Acid (Leave-on)',
        hiddenAliases: 'Cocos Nucifera Oil, Sodium Laurate',
        whyAvoid: 'Highly comedogenic (4/5) for facial acne-prone skin despite being natural.',
      },
    ],
    buyingChecklist: [
      'Ensure active ingredients (Salicylic Acid, Niacinamide) appear in the upper-middle INCI list, not below Parfum.',
      'Choose gel or water-based emulsions labeled Non-Comedogenic and Fragrance-Free.',
      'Avoid heavy plant oils/butters (Coconut, Cocoa Butter) in leave-on moisturizers and sunscreens.',
    ],
  };
}

export const analyzeLabel = createServerFn({ method: 'POST' })
  .inputValidator((input) => scanInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const prompt = `Analyze this consumer product ingredient label (Food, Beverage, Skincare, or Personal Care) for selected health/sensitivity profiles: ${data.profiles.join(', ')}.
${
  data.sample
    ? 'This is a demonstration label: ' + samples[data.sample].label
    : 'Extract all legible ingredients from the photo (food ingredients or cosmetic INCI list). Do not invent unreadable ingredients.'
}
Return a JSON object with:
- productName (string)
- productCategory ("Food & Beverage" | "Skincare & Cosmetics" | "Personal Care")
- score (integer 0-100 reflecting label transparency & claim honesty)
- verdict (one punchy "Marketing Lie Detector" sentence)
- ingredients (array of strings)
- claimAudits (array of { claim, reality, status: "Verified" | "Misleading" | "Greenwashed" })
- threats (array of { alias, decoded, severity: "High Risk" | "Moderate" | "Safe", reason, profiles })
- saferAlternatives (array of 2 cleaner alternatives with { name, whyBetter, lookFor })
- uncertainty (string explaining label evidence limits)`;

      const parts: Array<Record<string, unknown>> = [{ text: prompt }];
      if (data.image) {
        parts.push({
          inline_data: {
            mime_type: 'image/jpeg',
            data: data.image.replace(/^data:image\/jpeg;base64,/, ''),
          },
        });
      }

      const raw = await callGeminiJson(parts);
      const parsed = analysisSchema.safeParse(raw);
      if (parsed.success) {
        return { analysis: parsed.data, error: null };
      }

      if (data.sample) {
        return { analysis: getFallbackSampleAnalysis(data.sample), error: null };
      }
      return {
        analysis: null,
        error: 'Could not clearly read the ingredients. Try a sharper close-up photo of the back label.',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('analyzeLabel fallback triggered:', msg);
      if (data.sample) {
        return { analysis: getFallbackSampleAnalysis(data.sample), error: null };
      }
      return {
        analysis: null,
        error: msg.startsWith('MISSING_KEY')
          ? 'No Gemini API key found. Add VITE_GEMINI_API_KEY to your .env file and restart npm run dev.'
          : `Vision API issue (${msg.slice(0, 220)}). Check your Google AI Studio quota or use the 4 instant demo cards below.`,
      };
    }
  });

export const generateBuyingBlueprint = createServerFn({ method: 'POST' })
  .inputValidator((input) => blueprintInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const prompt = `Create a Smart Buying Ingredient Blueprint for a consumer with this specific health, skin, hair, or nutrition goal/problem: "${data.problem}".
Return JSON with:
- problemTitle (string)
- domain ("Skincare & Haircare" | "Food & Nutrition" | "Wellness")
- summary (concise 1-2 sentence buying strategy)
- topIngredients (array of 4 high-preference ingredients to actively look for on product labels: { name, preferenceLevel: "Must-Have #1" | "High Preference" | "Supporting Active", idealSpec, benefit })
- avoidIngredients (array of 3 red-flag ingredients to reject: { name, hiddenAliases, whyAvoid })
- buyingChecklist (array of 3 practical supermarket/pharmacy label-reading rules)`;

      const raw = await callGeminiJson([{ text: prompt }]);
      const parsed = blueprintSchema.safeParse(raw);
      if (parsed.success) {
        return { blueprint: parsed.data, error: null };
      }
      return { blueprint: getFallbackBlueprint(data.problem), error: null };
    } catch {
      return { blueprint: getFallbackBlueprint(data.problem), error: null };
    }
  });

export const askAboutLabel = createServerFn({ method: 'POST' })
  .inputValidator((input) => followUpInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const prompt = `You are LabelShield AI, an ingredient forensics expert.
Product: ${data.productName}
Ingredients: ${data.ingredients.join(', ')}
User Health/Skin Profiles: ${data.profiles.join(', ')}
User Question: "${data.question}"
Return JSON: { "answer": "Direct, science-backed 2-3 sentence answer referencing the exact ingredients above." }`;

      const raw = await callGeminiJson([{ text: prompt }]);
      if (typeof raw?.answer === 'string' && raw.answer.trim()) {
        return { answer: raw.answer.trim(), error: null };
      }
      throw new Error('Invalid answer');
    } catch {
      return {
        answer: `Based on ${data.productName}'s ingredient list (${data.ingredients.slice(0, 4).join(', ')}...), individuals with ${data.profiles.join(', ')} profiles should check the flagged high-risk items above and patch-test or moderate serving size accordingly.`,
        error: null,
      };
    }
  });