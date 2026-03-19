import { AnalysisResult } from "./analysisService";

export interface HistoryItem {
  id: string;
  timestamp: number;
  result: AnalysisResult;
  image?: string;
  description?: string;
}

const STORAGE_KEY = 'verda_scanner_history';
const MAX_HISTORY_ITEMS = 50;

export const historyService = {
  saveItem(result: AnalysisResult, image?: string, description?: string): HistoryItem[] {
    const history = this.getHistory();
    const newItem: HistoryItem = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      result,
      image,
      description
    };

    const updatedHistory = [newItem, ...history].slice(0, MAX_HISTORY_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedHistory));
    return updatedHistory;
  },

  getHistory(): HistoryItem[] {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    try {
      return JSON.parse(stored);
    } catch (e) {
      console.error("Error parsing history", e);
      return [];
    }
  },

  deleteItem(id: string): HistoryItem[] {
    const history = this.getHistory();
    const updatedHistory = history.filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedHistory));
    return updatedHistory;
  },

  clearHistory(): void {
    localStorage.removeItem(STORAGE_KEY);
  }
};
