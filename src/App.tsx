/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { Camera, Upload, ShieldCheck, ShieldAlert, ShieldQuestion, Loader2, RefreshCw, Info, CheckCircle2, AlertTriangle, Mic, MicOff, Activity, History, Trash2, ChevronRight, X, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { VERDA_PROTOCOL } from './constants';
import { performProductAnalysis, AnalysisResult, ProductAnalysis, IngredientRisk } from './services/analysisService';
import { historyService, HistoryItem } from './services/historyService';
import { CameraView } from './components/CameraView';

// Speech Recognition Types
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: any) => void;
  onend: () => void;
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [textDescription, setTextDescription] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [permissions, setPermissions] = useState<{ camera: string; microphone: string }>({
    camera: 'prompt',
    microphone: 'prompt'
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Check permissions on mount
  useEffect(() => {
    const checkPermissions = async () => {
      try {
        // Microphone check
        if (navigator.permissions && (navigator.permissions as any).query) {
          const micStatus = await navigator.permissions.query({ name: 'microphone' as any });
          setPermissions(prev => ({ ...prev, microphone: micStatus.state }));
          micStatus.onchange = () => setPermissions(prev => ({ ...prev, microphone: micStatus.state }));

          // Camera check (not all browsers support 'camera' in query)
          try {
            const camStatus = await navigator.permissions.query({ name: 'camera' as any });
            setPermissions(prev => ({ ...prev, camera: camStatus.state }));
            camStatus.onchange = () => setPermissions(prev => ({ ...prev, camera: camStatus.state }));
          } catch (e) {
            console.log("Camera permission query not supported");
          }
        }
      } catch (err) {
        console.error("Error checking permissions:", err);
      }
    };

    checkPermissions();
    setHistory(historyService.getHistory());
  }, []);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'pl-PL';

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        const transcript = event.results[0][0].transcript;
        setTextDescription(transcript);
        analyzeProduct(undefined, transcript);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsRecording(false);
        
        if (event.error === 'not-allowed') {
          setError("Brak dostępu do mikrofonu. Upewnij się, że udzieliłeś uprawnień w przeglądarce.");
        } else if (event.error === 'no-speech') {
          setError("Nie wykryto mowy. Spróbuj ponownie.");
        } else {
          setError(`Błąd rozpoznawania mowy: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const startRecording = () => {
    if (recognitionRef.current) {
      setError(null);
      setResult(null);
      setImage(null);
      setTextDescription(null);
      setIsRecording(true);
      recognitionRef.current.start();
    } else {
      setError("Twoja przeglądarka nie obsługuje rozpoznawania mowy.");
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const imageData = reader.result as string;
        processCapturedImage(imageData);
      };
      reader.readAsDataURL(file);
    }
  };

  const processCapturedImage = (imageData: string) => {
    setImage(imageData);
    setTextDescription(null);
    setResult(null);
    setError(null);
    setIsCameraOpen(false);
    // Trigger analysis immediately
    analyzeProduct(imageData);
  };

  const analyzeProduct = async (imageData?: string, description?: string) => {
    const dataToAnalyze = imageData || image;
    const textToAnalyze = description || textDescription;
    
    if (!dataToAnalyze && !textToAnalyze) return;

    setIsAnalyzing(true);
    setError(null);

    try {
      const parsedResult = await performProductAnalysis(
        dataToAnalyze || undefined,
        textToAnalyze || undefined
      );
      setResult(parsedResult);
      const updatedHistory = historyService.saveItem(parsedResult, dataToAnalyze || undefined, textToAnalyze || undefined);
      setHistory(updatedHistory);
    } catch (err: any) {
      console.error("Analysis Error:", err);
      setError(err.message || "Błąd podczas analizy produktu.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const reset = () => {
    setImage(null);
    setTextDescription(null);
    setResult(null);
    setError(null);
    setShowHistory(false);
  };

  const viewHistoryItem = (item: HistoryItem) => {
    setImage(item.image || null);
    setTextDescription(item.description || null);
    setResult(item.result);
    setShowHistory(false);
    setError(null);
  };

  const clearHistory = () => {
    historyService.clearHistory();
    setHistory([]);
  };

  const deleteHistoryItem = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = historyService.deleteItem(id);
    setHistory(updated);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#E4E4E7] font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="sticky top-0 z-50">
        <div className="max-w-xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-emerald-500" />
            </div>
            <h1 className="text-lg font-bold tracking-tight">VERDA SCANNER</h1>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setShowHistory(!showHistory)}
              className={`p-2 rounded-full transition-colors ${showHistory ? 'bg-emerald-500/20 text-emerald-500' : 'hover:bg-white/5 text-zinc-400'}`}
              title="History"
            >
              <History className="w-5 h-5" />
            </button>
            {(image || textDescription) && (
              <button 
                onClick={reset}
                className="p-2 hover:bg-white/5 rounded-full transition-colors"
                title="Reset"
              >
                <RefreshCw className="w-5 h-5 text-zinc-400" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-6 py-4">
        <AnimatePresence mode="wait">
          {showHistory ? (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-emerald-500" /> Historia Skanów
                </h2>
                <button 
                  onClick={clearHistory}
                  className="text-xs text-red-500/70 hover:text-red-500 flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" /> Wyczyść wszystko
                </button>
              </div>

              <div className="space-y-3">
                {history.length === 0 ? (
                  <div className="text-center py-12 text-zinc-500">
                    Brak historii skanów.
                  </div>
                ) : (
                  history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => viewHistoryItem(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          viewHistoryItem(item);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className="w-full bg-zinc-900/50 border border-white/5 rounded-2xl p-4 flex items-center gap-4 hover:border-emerald-500/30 hover:bg-zinc-800/50 transition-all text-left group cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0 border border-white/5">
                        {item.image ? (
                          <img src={item.image} alt="Scan" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Mic className="w-5 h-5 text-emerald-500" />
                          </div>
                        )}
                      </div>
                      <div className="flex-grow min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <h3 className="text-sm font-bold text-zinc-200 truncate pr-2">
                            {item.result?.isComparison 
                              ? `Porównanie: ${item.result.products?.map(p => p.productName).join(' vs ') || ''}`
                              : (item.result?.products?.[0]?.productName || "Nieznany produkt")}
                          </h3>
                          <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            item.result?.isComparison ? 'bg-emerald-500/20 text-emerald-400' :
                            item.result?.products?.[0]?.verdict === 'KUPUJ' ? 'bg-emerald-500/20 text-emerald-400' :
                            item.result?.products?.[0]?.verdict === 'UNIKAJ' ? 'bg-red-500/20 text-red-400' :
                            'bg-amber-500/20 text-amber-400'
                          }`}>
                            {item.result?.isComparison ? 'PORÓWNANIE' : item.result?.products?.[0]?.verdict}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] text-zinc-500">
                            {new Date(item.timestamp).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </p>
                          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button 
                              onClick={(e) => deleteHistoryItem(e, item.id)}
                              className="p-1 hover:text-red-500 text-zinc-600"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                            <ChevronRight className="w-4 h-4 text-emerald-500" />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <button
                onClick={() => setShowHistory(false)}
                className="w-full py-4 rounded-2xl border border-white/10 text-zinc-500 text-sm font-medium hover:bg-white/5 transition-colors flex items-center justify-center gap-2"
              >
                <X className="w-4 h-4" /> Zamknij historię
              </button>
            </motion.div>
          ) : !image && !textDescription && !isAnalyzing ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-8"
            >
              <div className="text-center py-4">
                <h2 className="text-3xl font-light text-white leading-tight">
                  Sprawdź produkt
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <button
                  onClick={() => setIsCameraOpen(true)}
                  className="group relative overflow-hidden rounded-3xl bg-zinc-900 border border-white/10 p-8 flex flex-col items-center justify-center gap-4 transition-all hover:border-emerald-500/50 hover:bg-zinc-800/50"
                >
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Camera className="w-8 h-8 text-emerald-500" />
                  </div>
                  <span className="text-lg font-medium">Zrób zdjęcie etykiety</span>
                </button>

                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleImageUpload}
                />

                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`group relative overflow-hidden rounded-3xl border p-6 flex flex-col items-center justify-center gap-3 transition-all ${
                      isRecording 
                        ? 'bg-emerald-500/10 border-emerald-500/50' 
                        : 'bg-zinc-900 border-white/10 hover:border-emerald-500/50 hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-transform ${
                      isRecording ? 'bg-emerald-500/20' : 'bg-emerald-500/10 group-hover:scale-110'
                    }`}>
                      {isRecording ? (
                        <div className="relative">
                          <Mic className="w-6 h-6 text-emerald-500" />
                          <div className="absolute inset-0 bg-emerald-500 rounded-full animate-ping opacity-20" />
                        </div>
                      ) : (
                        <Mic className="w-6 h-6 text-emerald-500" />
                      )}
                    </div>
                    <span className={`text-sm font-medium ${isRecording ? 'text-emerald-400' : ''}`}>
                      {isRecording ? 'Kliknij, by zakończyć' : 'Opisz głosowo'}
                    </span>
                    {isRecording && (
                      <div className="flex gap-1 mt-1">
                        {[1, 2, 3].map((i) => (
                          <motion.div
                            key={i}
                            animate={{ height: [4, 12, 4] }}
                            transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.1 }}
                            className="w-1 bg-emerald-500 rounded-full"
                          />
                        ))}
                      </div>
                    )}
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-3xl bg-zinc-900 border border-white/10 p-6 flex flex-col items-center justify-center gap-3 hover:border-emerald-500/50 hover:bg-zinc-800/50 transition-all"
                  >
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                      <Upload className="w-6 h-6 text-emerald-500" />
                    </div>
                    <span className="text-sm font-medium">Z galerii</span>
                  </button>
                </div>
              </div>

              <div className="pt-4">
              </div>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              {/* Preview Area */}
              <div className="relative aspect-square rounded-3xl overflow-hidden border border-white/10 bg-zinc-900">
                {image ? (
                  <img src={image} alt="Product" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center gap-4">
                    <div className="w-20 h-20 rounded-full bg-emerald-500/10 flex items-center justify-center">
                      <Mic className="w-10 h-10 text-emerald-500" />
                    </div>
                    <p className="text-lg font-medium text-zinc-300 italic">"{textDescription}"</p>
                  </div>
                )}
                
                {isAnalyzing && (
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center gap-4">
                    <Loader2 className="w-10 h-10 text-emerald-500 animate-spin" />
                    <div className="text-center">
                      <p className="text-lg font-medium">Analizowanie...</p>
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400 text-sm">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  {error}
                </div>
              )}

              {result && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6 pb-12"
                >
                  {result.isComparison && result.comparisonSummary && (
                    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-3xl p-6">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                          <ShieldCheck className="w-6 h-6 text-emerald-500" />
                        </div>
                        <h3 className="text-lg font-bold text-emerald-400 tracking-tight">Werdykt Porównawczy</h3>
                      </div>
                      <p className="text-zinc-300 leading-relaxed mb-4 text-sm">{result.comparisonSummary}</p>
                      {result.recommendation && (
                        <div className="bg-zinc-900/50 rounded-2xl p-4 border border-emerald-500/20">
                          <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Rekomendacja Verda:</p>
                          <p className="text-emerald-400 font-bold text-lg">{result.recommendation}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className={`grid gap-6 ${(result.products?.length || 0) > 1 ? 'md:grid-cols-2' : ''}`}>
                    {result.products?.map((product, idx) => (
                      <div key={idx} className="bg-zinc-900 border border-white/10 rounded-3xl overflow-hidden">
                        <div className={`p-6 border-b border-white/5 ${
                          product.verdict === 'KUPUJ' ? 'bg-emerald-500/5' : 
                          product.verdict === 'UNIKAJ' ? 'bg-red-500/5' : 'bg-amber-500/5'
                        }`}>
                          <div className="flex justify-between items-start mb-4">
                            <div className="flex items-center gap-3">
                              {product.verdict === 'KUPUJ' ? <ShieldCheck className="w-6 h-6 text-emerald-500" /> :
                               product.verdict === 'UNIKAJ' ? <ShieldAlert className="w-6 h-6 text-red-500" /> :
                               <ShieldQuestion className="w-6 h-6 text-amber-500" />}
                              <div>
                                <h3 className="text-lg font-black italic tracking-tighter leading-none">{product.verdict}</h3>
                                <p className="text-[10px] opacity-60 uppercase tracking-widest truncate max-w-[150px]">{product.productName}</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-xl font-mono font-bold leading-none">{product.healthScore}%</div>
                              <div className="text-[8px] opacity-50 uppercase">Score</div>
                            </div>
                          </div>
                          <p className="text-xs leading-relaxed text-zinc-400 italic">"{product.summary}"</p>
                        </div>

                        <div className="p-6 space-y-6">
                          <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-3">
                              <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 flex items-center gap-2">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Zalety
                              </h4>
                              <ul className="space-y-1.5">
                                {product.pros?.map((pro, i) => (
                                  <li key={i} className="text-xs text-zinc-300 flex items-start gap-2">
                                    <span className="text-emerald-500">•</span> {pro}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="space-y-3">
                              <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 flex items-center gap-2">
                                <AlertTriangle className="w-3 h-3 text-red-500" /> Zagrożenia
                              </h4>
                              <ul className="space-y-1.5">
                                {product.cons?.map((con, i) => (
                                  <li key={i} className="text-xs text-zinc-300 flex items-start gap-2">
                                    <span className="text-red-500">•</span> {con}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="pt-4 border-t border-white/5 space-y-4">
                            {product.detailedRisks && product.detailedRisks.length > 0 && (
                              <div>
                                <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-2">
                                  <Activity className="w-3 h-3" /> Analiza Składników
                                </h4>
                                <div className="space-y-2">
                                  {product.detailedRisks?.map((risk, i) => (
                                    <div key={i} className="p-3 rounded-xl bg-zinc-800/30 border border-white/5">
                                      <div className="flex justify-between items-center mb-1">
                                        <span className="text-xs font-bold text-zinc-200">{risk.ingredient}</span>
                                        <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                          risk.riskLevel === 'HIGH' ? 'bg-red-500/20 text-red-400' :
                                          risk.riskLevel === 'MEDIUM' ? 'bg-amber-500/20 text-amber-400' :
                                          risk.riskLevel === 'BENEFICIAL' ? 'bg-emerald-500/20 text-emerald-400' :
                                          'bg-zinc-500/20 text-zinc-400'
                                        }`}>
                                          {risk.riskLevel}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-zinc-400 leading-tight">{risk.reason}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            <div>
                              <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-2">Analiza</h4>
                              <p className="text-[11px] text-zinc-400 leading-relaxed font-mono">{product.ingredientsAnalysis}</p>
                            </div>
                            <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-4">
                              <h4 className="text-[10px] font-bold uppercase tracking-widest text-emerald-500/70 mb-2">Dopasowanie</h4>
                              <p className="text-[11px] text-zinc-300 leading-relaxed italic">"{product.protocolFit}"</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={reset}
                    className="w-full py-4 rounded-2xl border border-white/10 text-zinc-400 font-medium hover:bg-white/5 transition-colors flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" /> Nowy skan / porównanie
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Status */}
      <AnimatePresence>
        {isCameraOpen && (
          <CameraView 
            onCapture={processCapturedImage} 
            onClose={() => setIsCameraOpen(false)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
}
