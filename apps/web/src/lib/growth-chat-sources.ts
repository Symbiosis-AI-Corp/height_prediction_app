export const growthChatSources = {
  growth: {
    title: "Evaluation of Short and Tall Stature in Children",
    publisher: "American Family Physician",
    url: "https://www.aafp.org/afp/2015/0701/p43",
    evidence: "Growth evaluation uses repeated, accurate measurements and takes age and puberty into account. Growth occurs in spurts and measurements several months apart better support velocity estimates. Parental height gives an estimate of genetic potential with uncertainty.",
  },
  nutrition: {
    title: "Nutrition in school-age children: a rationale for revisiting priorities",
    publisher: "Nutrition Reviews",
    url: "https://pubmed.ncbi.nlm.nih.gov/36346900/",
    evidence: "Nutrition continues to matter during school age, when growth and development trajectories change. Evidence from nutrition intervention studies varies by baseline deficiency and population. These results do not establish that supplements add height in well-nourished children.",
  },
  bmi: {
    title: "Plotting and Interpreting BMI-for-Age",
    publisher: "CDC",
    url: "https://www.cdc.gov/growth-chart-training/hcp/using-bmi/plotting-interpreting-bmi.html",
    evidence: "BMI-for-age compares BMI with the reference population for age and sex. It is a screening measure to consider alongside other information, not a health diagnosis or a weight target.",
  },
  clinician: {
    title: "Short Stature",
    publisher: "Pediatric Endocrine Society and American Academy of Pediatrics",
    url: "https://pedsendo.org/patient-resource/short-stature/",
    evidence: "Family growth patterns and delayed puberty can affect height and its timing. Poor nutrition and medical conditions can also affect growth. A clinician can use serial measurements and clinical history to evaluate concerns, especially when growth slows.",
  },
} as const;

export type GrowthSourceId = keyof typeof growthChatSources;
export type GrowthChatBlock = { text: string; sources: GrowthSourceId[] };
export type GrowthChatTurn = { question: string; answer: GrowthChatBlock[] };

export const GROWTH_CHAT_QUESTION_LIMIT = 600;
export const GROWTH_CHAT_CONTEXT_TURNS = 4;

export function parseGrowthChatBlocks(value: unknown): GrowthChatBlock[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) return null;
  const blocks: GrowthChatBlock[] = [];
  for (const block of value) {
    const text = block?.text;
    const sources: unknown = block?.sources;
    if (typeof text !== "string" || !text.trim() || text.length > 650 ||
        !Array.isArray(sources) || sources.length < 1 || sources.length > 4 ||
        !sources.every(id => typeof id === "string" && Object.hasOwn(growthChatSources, id))) {
      return null;
    }
    blocks.push({ text: text.trim(), sources: [...new Set(sources)] });
  }
  return blocks;
}
