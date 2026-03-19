import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { VERDA_PROTOCOL } from "../constants";

export interface IngredientRisk {
  ingredient: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'BENEFICIAL';
  reason: string;
}

export interface ProductAnalysis {
  productName: string;
  verdict: 'KUPUJ' | 'UNIKAJ' | 'Z ROZWAGĄ';
  healthScore: number;
  summary: string;
  pros: string[];
  cons: string[];
  ingredientsAnalysis: string;
  protocolFit: string;
  detailedRisks: IngredientRisk[];
}

export interface AnalysisResult {
  isComparison: boolean;
  products: ProductAnalysis[];
  comparisonSummary?: string;
  recommendation?: string;
}

export async function performProductAnalysis(
  imageData?: string,
  description?: string
): Promise<AnalysisResult> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const model = "gemini-3-flash-preview";

  const currentTime = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  const currentDate = new Date().toLocaleDateString('pl-PL');
  const timeContext = `AKTUALNY CZAS UŻYTKOWNIKA: ${currentDate}, ${currentTime}. 
  UWZGLĘDNIJ PORĘ DNIA: Protokół Verda 8.3 ma specyficzne okna dla suplementów i posiłków (np. Berberyna przed posiłkiem, Ketrel na noc). 
  Jeśli produkt jest spożywany teraz, jak to wpływa na protokół?`;

  const parts: any[] = [
    { text: VERDA_PROTOCOL },
    { text: timeContext },
    { text: "PRZEPROWADŹ SZCZEGÓŁOWĄ ANALIZĘ. Podaj konkretne powody dla każdego składnika, wypisz wszystkie zalety i wady. Nie pomijaj żadnych sekcji. Wynik musi być wyczerpujący i zgodny z protokołem." }
  ];

  if (imageData) {
    const base64Data = imageData.split(',')[1];
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: base64Data
      }
    });
  }

  if (description) {
    parts.push({ text: `DANE OD UŻYTKOWNIKA (OPIS/GŁOS): ${description}` });
  }

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        required: ['isComparison', 'products'],
        properties: {
          isComparison: { type: Type.BOOLEAN },
          products: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['productName', 'verdict', 'healthScore', 'summary', 'pros', 'cons', 'ingredientsAnalysis', 'protocolFit', 'detailedRisks'],
              properties: {
                productName: { type: Type.STRING },
                verdict: { type: Type.STRING, enum: ['KUPUJ', 'UNIKAJ', 'Z ROZWAGĄ'] },
                healthScore: { type: Type.NUMBER },
                summary: { type: Type.STRING },
                pros: { type: Type.ARRAY, items: { type: Type.STRING } },
                cons: { type: Type.ARRAY, items: { type: Type.STRING } },
                ingredientsAnalysis: { type: Type.STRING },
                protocolFit: { type: Type.STRING },
                detailedRisks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    required: ['ingredient', 'riskLevel', 'reason'],
                    properties: {
                      ingredient: { type: Type.STRING },
                      riskLevel: { type: Type.STRING, enum: ['LOW', 'MEDIUM', 'HIGH', 'BENEFICIAL'] },
                      reason: { type: Type.STRING }
                    }
                  }
                }
              }
            }
          },
          comparisonSummary: { type: Type.STRING },
          recommendation: { type: Type.STRING }
        }
      }
    }
  });

  const text = response.text;
  if (!text) {
    throw new Error("Nie udało się uzyskać analizy od modelu AI.");
  }

  try {
    return JSON.parse(text) as AnalysisResult;
  } catch (e) {
    console.error("Błąd parsowania JSON:", text);
    throw new Error("Błąd formatowania danych z analizy.");
  }
}
