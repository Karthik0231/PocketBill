export type SupportedLocale = 'en' | 'hi' | 'kn' | 'ta' | 'te' | 'mr' | 'ml' | 'gu' | 'bn';

export interface LocaleDefinition {
  code: SupportedLocale;
  name: string;        // In native script
  englishName: string;
  isComplete: boolean; // en, hi, kn = true; others = stubs
}

export const SUPPORTED_LOCALES: LocaleDefinition[] = [
  { code: 'en', name: 'English', englishName: 'English', isComplete: true },
  { code: 'hi', name: 'हिन्दी', englishName: 'Hindi', isComplete: true },
  { code: 'kn', name: 'ಕನ್ನಡ', englishName: 'Kannada', isComplete: true },
  { code: 'ta', name: 'தமிழ்', englishName: 'Tamil', isComplete: false },
  { code: 'te', name: 'తెలుగు', englishName: 'Telugu', isComplete: false },
  { code: 'mr', name: 'मराठी', englishName: 'Marathi', isComplete: false },
  { code: 'ml', name: 'മലയാളം', englishName: 'Malayalam', isComplete: false },
  { code: 'gu', name: 'ગુજરાતી', englishName: 'Gujarati', isComplete: false },
  { code: 'bn', name: 'বাংলা', englishName: 'Bengali', isComplete: false },
];

