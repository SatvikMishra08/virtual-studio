/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useMemo, useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { XIcon, RulerIcon, SparklesIcon, RotateCcwIcon } from './icons';
import { WardrobeItem, ModelInfo, UserDefinedProperty, AIFitAnalysis } from '../types';
import { MEASUREMENT_SYNONYMS, getFriendlyErrorMessage } from '../lib/utils';
import { AppAction } from '../state/appReducer';
import { learnMeasurementSynonym } from '../services/geminiService';
import Spinner from './Spinner';
import { useAppLogic } from '../hooks/useAppLogic';
import CustomSelect from './ui/CustomSelect';

interface SizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: WardrobeItem | null;
  modelInfo: ModelInfo | null;
  fitNotes: { [key: string]: { customFitDescription: string } };
  onSaveFitNote: (key: string, description: string) => void;
  userDefinedProperties: UserDefinedProperty[];
  dispatch: React.Dispatch<AppAction>;
  logic: ReturnType<typeof useAppLogic>;
  fitAnalyses: { [key: string]: AIFitAnalysis };
}

interface MeasurementRowProps {
    item: WardrobeItem;
    garmentDimension: string;
    modelInfo: ModelInfo | null;
    selectedSizeData: any;
    userDefinedProperties: UserDefinedProperty[];
    dispatch: React.Dispatch<AppAction>;
}

const MeasurementRow: React.FC<MeasurementRowProps> = ({
    item,
    garmentDimension,
    modelInfo,
    selectedSizeData,
    userDefinedProperties,
    dispatch,
}) => {
    
    const [modelValue, setModelValue] = useState<string>('N/A');
    const [isLearning, setIsLearning] = useState(false);

    const canonicalModelDimensions = useMemo(() => {
        if (!modelInfo?.measurements) return [];
        return Object.keys(modelInfo.measurements);
    }, [modelInfo]);

    useEffect(() => {
        let isMounted = true;
        const resolveMeasurement = async () => {
            if (!modelInfo?.measurements) {
                if (isMounted) setModelValue('N/A');
                return;
            }
            
            const lowerGarmentDim = garmentDimension.toLowerCase().replace(/[\s_]/g, '');

            // 1. Check for manual mapping first
            const manualMapping = item.measurementSynonymMap?.[garmentDimension];
            if (manualMapping) {
                 const modelKey = Object.keys(modelInfo.measurements).find(key => key.toLowerCase() === manualMapping.toLowerCase());
                 if (isMounted) setModelValue(modelKey ? modelInfo.measurements[modelKey] : 'N/A');
                 return;
            }

            // 2. Fallback to synonym lookup
            const allSynonyms: { [key: string]: string[] } = JSON.parse(JSON.stringify(MEASUREMENT_SYNONYMS));
            userDefinedProperties
                .filter(p => p.property === 'measurement_synonym' && p.data.canonical)
                .forEach(p => {
                    const canonical = p.data.canonical!;
                    if (allSynonyms[canonical]) {
                        if (!allSynonyms[canonical].includes(p.value)) {
                            allSynonyms[canonical].push(p.value);
                        }
                    } else {
                        allSynonyms[canonical] = [p.value];
                    }
                });

            const canonicalKey = Object.keys(allSynonyms).find(key => 
                allSynonyms[key].some(syn => lowerGarmentDim.includes(syn))
            );

            if (canonicalKey) {
                let modelKey;
                if (canonicalKey === 'length') {
                    const modelLengthKey = item.category === 'Full-Body' ? 'fullBodyLength_hps' : 'torsoLength_hps';
                    modelKey = Object.keys(modelInfo.measurements).find(key => key === modelLengthKey);
                } else {
                    modelKey = Object.keys(modelInfo.measurements).find(key => 
                        allSynonyms[canonicalKey]?.includes(key.toLowerCase().replace(/[\s_]/g, ''))
                    );
                }
                if (isMounted) setModelValue(modelKey ? modelInfo.measurements[modelKey] : 'N/A');
            } else {
                // 3. Fallback to AI learning
                if (isMounted) setIsLearning(true);
                try {
                    const newCanonicalKey = await learnMeasurementSynonym(garmentDimension, Object.keys(MEASUREMENT_SYNONYMS));
                    
                    if (newCanonicalKey !== 'unknown') {
                         dispatch({
                            type: 'ADD_USER_DEFINED_PROPERTY',
                            payload: {
                                id: `measurement_synonym-${lowerGarmentDim}`,
                                property: 'measurement_synonym',
                                value: lowerGarmentDim,
                                data: { canonical: newCanonicalKey, description: `Learned synonym for ${newCanonicalKey}` }
                            }
                        });
                        dispatch({
                            type: 'UPDATE_GARMENT_MEASUREMENT_MAP',
                            payload: { garmentId: item.id, garmentDimension, canonicalDimension: newCanonicalKey }
                        });
                    } else {
                       if (isMounted) setModelValue('N/A');
                    }
                } catch (err) {
                   console.error(err);
                   if (isMounted) setModelValue('N/A');
                } finally {
                   if (isMounted) setIsLearning(false);
                }
            }
        };

        resolveMeasurement();

        return () => { isMounted = false; };
    }, [item, garmentDimension, modelInfo, userDefinedProperties, dispatch]);

    const garmentMeasurement = selectedSizeData?.measurements.find((m: any) => m.dimension === garmentDimension && (m.type === 'garment' || m.type === undefined));
    const toFitMeasurement = selectedSizeData?.measurements.find((m: any) => m.dimension === garmentDimension && m.type === 'body');
    const modelMeasurementNum = parseFloat(modelValue);
    
    let easeDisplay = 'N/A';
    let isDoubled = false;
    let isToFitCalc = false;

    const isCircumferential = ['chest', 'bust', 'waist', 'hips', 'hip', 'thigh'].some(c => item.measurementSynonymMap?.[garmentDimension]?.toLowerCase().includes(c) || garmentDimension.toLowerCase().includes(c));


    if (garmentMeasurement?.value && (toFitMeasurement?.value || (modelValue !== 'N/A' && !isNaN(modelMeasurementNum)))) {
        const garmentValue = garmentMeasurement.value;
        let ease = 0;
        let comparisonValue = 0;

        if (toFitMeasurement?.value) {
            comparisonValue = toFitMeasurement.value;
            isToFitCalc = true;
        } else if (modelValue !== 'N/A' && !isNaN(modelMeasurementNum)) {
            comparisonValue = modelMeasurementNum;
        }

        if (comparisonValue > 0) {
            let finalGarmentValue = garmentValue;
            if (isCircumferential) {
                // Heuristic to check for flat measurement vs full circumference
                const isHalfMeasure = comparisonValue > 0 && garmentValue > 0 && (comparisonValue / garmentValue > 1.75);
                if (isHalfMeasure) {
                    finalGarmentValue = garmentValue * 2;
                    isDoubled = true;
                }
            }
            ease = finalGarmentValue - comparisonValue;
            easeDisplay = `${ease > 0 ? '+' : ''}${ease.toFixed(1)} ${selectedSizeData?.unit}`;
        }
    }
    
    const handleMapChange = (canonicalDimension: string) => {
        dispatch({
            type: 'UPDATE_GARMENT_MEASUREMENT_MAP',
            payload: { garmentId: item.id, garmentDimension, canonicalDimension }
        });
    };

    return (
        <tr className="bg-white border-b">
            <th scope="row" className="px-6 py-3 font-semibold text-textPrimary capitalize">{garmentDimension.replace(/_/g, ' ')}</th>
            <td className="px-6 py-3">{garmentMeasurement?.value ?? '-'} {garmentMeasurement ? selectedSizeData?.unit : ''}{isDoubled ? '*' : ''}</td>
            {modelInfo && (
                <td className="px-6 py-3 text-textPrimary">
                    <div className="flex items-center gap-2">
                        {isLearning ? <Spinner className="w-4 h-4" /> : <span className="font-medium">{modelValue}</span>}
                        <div className="w-40">
                             <CustomSelect
                                options={[
                                    { value: 'auto', label: 'Auto-detect' },
                                    ...canonicalModelDimensions.map(dim => ({ value: dim, label: dim.replace(/_/g, ' ') }))
                                ]}
                                value={item.measurementSynonymMap?.[garmentDimension] || 'auto'}
                                onChange={handleMapChange}
                                direction="up"
                            />
                        </div>
                    </div>
                </td>
            )}
            {modelInfo && <td className={`px-6 py-3 font-medium ${easeDisplay.startsWith('-') ? 'text-destructive' : (easeDisplay === 'N/A' ? 'text-textSecondary' : 'text-accent')}`}>{easeDisplay}{isToFitCalc ? '†' : ''}</td>}
        </tr>
    );
};


const SizeGuideModal: React.FC<SizeGuideModalProps> = ({ isOpen, onClose, item, modelInfo, fitNotes, onSaveFitNote, userDefinedProperties, dispatch, logic, fitAnalyses }) => {
  const [selectedSizeLabel, setSelectedSizeLabel] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AIFitAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  
  const recommendedSize = useMemo(() => {
    if (!item || !modelInfo?.recommendedSizes) return null;
    return modelInfo.recommendedSizes[item.id] || null;
  }, [item, modelInfo]);

  useEffect(() => {
    if (isOpen && item && modelInfo) {
      logic.ensureModelHasGarmentMeasurements(item);
    }
  }, [isOpen, item, modelInfo, logic]);

  useEffect(() => {
    if (item?.measurements && item.measurements.length > 0) {
      const initialSize = recommendedSize || item.measurements[0]?.sizeLabel;
      setSelectedSizeLabel(initialSize);
    } else {
        setSelectedSizeLabel(null);
    }
    setAnalysis(null);
    setAnalysisError(null);
  }, [item, recommendedSize, isOpen]);
  
  const analysisKey = useMemo(() => {
    if (!item || !modelInfo || !selectedSizeLabel) return null;
    return `fit-analysis-${modelInfo.id}-${item.id}-${selectedSizeLabel}`;
  }, [item, modelInfo, selectedSizeLabel]);

  useEffect(() => {
    if (analysisKey && fitAnalyses[analysisKey]) {
      setAnalysis(fitAnalyses[analysisKey]);
    } else {
      setAnalysis(null);
    }
    setAnalysisError(null);
  }, [analysisKey, fitAnalyses]);
  
  const handleGenerateAnalysis = async (force = false) => {
    if (!item || !modelInfo || !selectedSizeLabel) return;

    setIsAnalyzing(true);
    if (!force) setAnalysis(null);
    setAnalysisError(null);
    try {
        const result = await logic.getAIFitAnalysis(item, modelInfo, selectedSizeLabel, force);
        setAnalysis(result);
    } catch (err) {
        setAnalysisError(getFriendlyErrorMessage(err, "AI Fit Analysis failed"));
    } finally {
        setIsAnalyzing(false);
    }
  };
  
  const handleReanalyze = () => {
    handleGenerateAnalysis(true);
  };

  const customFitDescriptionKey = useMemo(() => {
      if (!modelInfo?.id || !item?.id || !selectedSizeLabel) return null;
      return `${modelInfo.id}_${item.id}_${selectedSizeLabel}`;
  }, [modelInfo?.id, item?.id, selectedSizeLabel]);
  
  const customFitDescription = customFitDescriptionKey ? fitNotes[customFitDescriptionKey]?.customFitDescription || '' : '';

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (customFitDescriptionKey) {
          onSaveFitNote(customFitDescriptionKey, e.target.value);
      }
  };

  const measurementDimensions = useMemo(() => {
    if (!item?.measurements) return [];
    const dimensions = new Set<string>();
    const selectedSizeData = item.measurements.find(m => m.sizeLabel === selectedSizeLabel);
    selectedSizeData?.measurements.forEach(m => {
        if (m.type === 'garment' || m.type === undefined) dimensions.add(m.dimension);
    });
    item.measurements.forEach(size => {
      size.measurements.forEach(m => {
        if (m.type === 'garment' || m.type === undefined) dimensions.add(m.dimension);
      });
    });
    return Array.from(dimensions);
  }, [item, selectedSizeLabel]);

  if (!item) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.95, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 20 }}
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl text-textPrimary"
            role="dialog"
            aria-modal="true"
            aria-labelledby="size-guide-title"
          >
            <div className="flex items-center justify-between p-4 border-b border-borderLight">
              <h2 id="size-guide-title" className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                <RulerIcon className="w-5 h-5" />
                Fit & Size Analysis: {item.name}
              </h2>
              <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                <XIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {modelInfo && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-text-secondary mb-2">Select a size to analyze:</h3>
                    <div className="flex flex-wrap gap-2">
                      {item.measurements?.map(size => (
                        <button 
                          key={size.id}
                          onClick={() => setSelectedSizeLabel(size.sizeLabel)}
                          className={`px-4 py-1.5 border-2 rounded-lg font-semibold transition-colors ${selectedSizeLabel === size.sizeLabel ? 'border-accent bg-accent/10 text-accent' : 'border-borderLight hover:border-gray-300'}`}
                        >
                          {size.sizeLabel}
                          {size.sizeLabel === recommendedSize && <span className="text-xs ml-1.5 text-accent">(Recommended)</span>}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-gray-50 border border-borderLight rounded-lg">
                      <h3 className="text-sm font-semibold text-textPrimary mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                              <SparklesIcon className="w-4 h-4 text-accent"/> AI Fit Analysis for Size {selectedSizeLabel}
                          </div>
                          {analysis && !isAnalyzing && (
                            <button onClick={handleReanalyze} disabled={isAnalyzing} className="p-1 rounded-full text-textSecondary hover:bg-slate-100 disabled:opacity-50" title="Re-analyze with AI">
                                <RotateCcwIcon className="w-4 h-4"/>
                            </button>
                          )}
                      </h3>
                      {isAnalyzing && (
                        <div className="flex items-center justify-center py-8">
                            <Spinner/>
                            <p className="ml-3 text-sm text-text-secondary">Consulting AI Fit Expert...</p>
                        </div>
                      )}
                      {!isAnalyzing && analysisError && (
                          <div className="text-sm text-center text-destructive py-8 space-y-2">
                              <p>{analysisError}</p>
                              <button onClick={() => handleGenerateAnalysis(false)} className="px-3 py-1 bg-destructive/10 text-destructive font-semibold rounded-full border border-destructive/20 hover:bg-destructive/20">
                                  Retry
                              </button>
                          </div>
                      )}
                      {!isAnalyzing && !analysisError && analysis && (
                        <div className="space-y-3 text-sm">
                           <div className="text-center">
                                <p className="text-xs text-text-secondary">Overall Fit</p>
                                <p className="text-lg font-serif text-text-primary">{analysis.overallFit}</p>
                            </div>
                            <div>
                                <h4 className="font-semibold text-xs uppercase text-text-secondary mb-1">How It Fits</h4>
                                <ul className="list-disc list-inside space-y-1 text-text-secondary">
                                    <li><strong>Torso:</strong> {analysis.torsoFitDescription}</li>
                                    <li><strong>Sleeves:</strong> {analysis.sleeveFitDescription}</li>
                                    <li><strong>Length:</strong> {analysis.lengthDescription}</li>
                                </ul>
                            </div>
                             {analysis.potentialIssues && analysis.potentialIssues.length > 0 && (
                                <div>
                                    <h4 className="font-semibold text-xs uppercase text-amber-600 mb-1">Potential Fit Issues</h4>
                                    <ul className="list-disc list-inside space-y-1 text-amber-700">
                                        {analysis.potentialIssues.map((issue, i) => <li key={i}>{issue}</li>)}
                                    </ul>
                                </div>
                            )}
                             <div>
                                <h4 className="font-semibold text-xs uppercase text-accent mb-1">Recommendation</h4>
                                <p className="text-accent-darker font-medium">{analysis.finalRecommendation}</p>
                            </div>
                        </div>
                      )}
                       {!isAnalyzing && !analysisError && !analysis && (
                          <div className="flex items-center justify-center py-8">
                              <button onClick={() => handleGenerateAnalysis(false)} className="flex items-center gap-2 text-sm font-semibold py-2.5 px-4 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400">
                                  <SparklesIcon className="w-4 h-4" />
                                  Generate AI Fit Analysis
                              </button>
                          </div>
                      )}
                  </div>
                </div>
              )}
              {item.measurements && item.measurements.length > 0 ? (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-textSecondary">
                        <thead className="text-xs text-textPrimary uppercase bg-gray-50">
                            <tr>
                                <th scope="col" className="px-6 py-3">Garment Measurement</th>
                                <th scope="col" className="px-6 py-3">Value ({selectedSizeLabel})</th>
                                {modelInfo && <th scope="col" className="px-6 py-3">Mapped Model Measurement</th>}
                                {modelInfo && <th scope="col" className="px-6 py-3">Ease*</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {measurementDimensions.map(dim => (
                                <MeasurementRow
                                    key={dim}
                                    item={item}
                                    garmentDimension={dim}
                                    modelInfo={modelInfo}
                                    selectedSizeData={item.measurements?.find(m => m.sizeLabel === selectedSizeLabel)}
                                    userDefinedProperties={userDefinedProperties}
                                    dispatch={dispatch}
                                />
                            ))}
                        </tbody>
                    </table>
                     <div className="text-xs text-textSecondary mt-2 space-y-1">
                        <p>*Ease is the difference between measurements.</p>
                        <p>*Indicates a flat measurement has been doubled for circumference comparison.</p>
                        <p>†Ease calculated against the garment's 'To Fit' spec, not the model's direct measurement.</p>
                     </div>
                </div>
              ) : (
                <p className="text-center text-textSecondary">No measurement data available for this item.</p>
              )}
               {modelInfo && (
                <div>
                  <label htmlFor="custom-fit-desc" className="block text-sm font-semibold text-textPrimary mb-1">Custom Styling Note (Optional)</label>
                  <textarea
                      id="custom-fit-desc"
                      value={customFitDescription}
                      onChange={handleDescriptionChange}
                      placeholder="e.g., Sleeves rolled up, shirt tucked in, worn open..."
                      className="w-full h-20 p-2 bg-white text-textPrimary border border-borderLight rounded-md text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent"
                      disabled={!customFitDescriptionKey}
                  />
                  <p className="text-xs text-textSecondary mt-1">This note will be saved for this model, garment, and size combination, and will guide the AI generation.</p>
                </div>
               )}
            </div>

            <div className="flex-shrink-0 p-4 border-t border-borderLight flex justify-end bg-background/50">
                <button
                    onClick={onClose}
                    className="w-full sm:w-auto flex items-center justify-center text-center bg-gray-200 text-textPrimary font-semibold py-2 px-6 rounded-lg transition-colors hover:bg-gray-300"
                >
                    Close
                </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SizeGuideModal;
