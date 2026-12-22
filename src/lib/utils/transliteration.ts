/**
 * Phonetic & Colloquial Transliteration Search for Indian Retail.
 * Maps common Hinglish and Kanglish retail vocabulary to standard English/Hindi terms.
 * Zero external dependencies.
 */

// Common retail term synonyms (phonetic / colloquial to canonical English or common aliases)
const PHONETIC_SYNONYMS: Record<string, string[]> = {
  // Sugar
  cheeni: ['sugar', 'sakkar', 'shakkara'],
  chini: ['sugar', 'cheeni', 'sakkar'],
  sakkar: ['sugar', 'cheeni'],
  shakkara: ['sugar', 'cheeni'],

  // Rice
  chawal: ['rice', 'akki', 'arisi'],
  akki: ['rice', 'chawal'],
  arisi: ['rice', 'chawal'],
  bhatta: ['rice', 'paddy'],

  // Salt
  namak: ['salt', 'uppu', 'upp'],
  uppu: ['salt', 'namak'],

  // Oil
  tel: ['oil', 'enne', 'taila'],
  enne: ['oil', 'tel'],
  taila: ['oil', 'tel'],

  // Flour / Wheat
  atta: ['flour', 'wheat', 'godhi', 'aata'],
  aata: ['flour', 'wheat', 'godhi'],
  godhi: ['wheat', 'atta', 'flour'],
  maida: ['flour', 'refined flour'],
  besan: ['gram flour', 'kadale hittu', 'chana flour'],
  rava: ['semolina', 'sooji', 'suji'],
  sooji: ['semolina', 'rava', 'suji'],
  suji: ['semolina', 'rava'],

  // Pulses / Dal
  dal: ['pulses', 'daal', 'bele'],
  daal: ['pulses', 'dal', 'bele'],
  bele: ['pulses', 'dal', 'daal'],
  toor: ['arhar', 'toor dal', 'togari bele'],
  togari: ['toor dal', 'toor'],
  moong: ['hesaru bele', 'mung'],
  hesaru: ['moong', 'mung dal'],
  urad: ['uddu', 'black gram'],
  uddu: ['urad', 'black gram'],
  chana: ['chickpeas', 'kadale', 'gram'],
  kadale: ['chana', 'gram', 'chickpeas'],

  // Spices
  haldi: ['turmeric', 'arishina', 'manjal'],
  arishina: ['turmeric', 'haldi'],
  jeera: ['cumin', 'jeerige'],
  jeerige: ['cumin', 'jeera'],
  sarson: ['mustard', 'sasive', 'rai'],
  sasive: ['mustard', 'sarson', 'rai'],
  rai: ['mustard', 'sasive'],
  mirch: ['chilli', 'menasinakayi', 'pepper'],
  mirchi: ['chilli', 'menasinakayi'],
  menasu: ['pepper', 'chilli'],
  dhaniya: ['coriander', 'kothambari'],
  kothambari: ['coriander', 'dhaniya'],
  elaichi: ['cardamom', 'elakki'],
  elakki: ['cardamom', 'elaichi'],
  laung: ['clove', 'lavanga'],
  lavanga: ['clove', 'laung'],

  // Dairy & Beverages
  doodh: ['milk', 'haalu'],
  haalu: ['milk', 'doodh'],
  dahi: ['curd', 'yogurt', 'mosaru'],
  mosaru: ['curd', 'yogurt', 'dahi'],
  ghee: ['tuppa', 'clarified butter'],
  tuppa: ['ghee', 'clarified butter'],
  chai: ['tea', 'cha'],
  cha: ['tea', 'chai'],
  kapi: ['coffee', 'kaapi'],
  kaapi: ['coffee'],

  // Coconut
  nariyal: ['coconut', 'kobbari', 'tenginakayi'],
  kobbari: ['coconut', 'copra'],
  tenginakayi: ['coconut'],

  // Personal / Home
  sabun: ['soap', 'sabbu'],
  sabbu: ['soap'],
  shampoo: ['hair wash', 'shampoo'],
};

/**
 * Returns the query terms plus any transliteration synonyms.
 */
export function expandSearchQuery(query: string): string[] {
  if (!query || typeof query !== 'string') return [];

  const rawLower = query.trim().toLowerCase();
  if (!rawLower) return [];

  const terms = rawLower.split(/\s+/).filter(Boolean);
  const expansions = new Set<string>([rawLower]);

  for (const term of terms) {
    const synonyms = PHONETIC_SYNONYMS[term];
    if (synonyms) {
      for (const syn of synonyms) {
        expansions.add(syn.toLowerCase());
      }
    }
  }

  return Array.from(expansions);
}

/**
 * Checks if target text matches the query or any transliterated synonym.
 */
export function matchesTransliterated(text: string, query: string): boolean {
  return createSearchMatcher(query)(text);
}

/** Expand the typed query once for the whole catalog. */
export function createSearchMatcher(query: string) {
  const terms = expandSearchQuery(query);
  return (text: string) => {
    if (!text) return false;
    const lower = text.toLowerCase();
    return terms.some(term => lower.includes(term));
  };
}

