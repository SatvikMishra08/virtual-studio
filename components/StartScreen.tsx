/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CloudUploadIcon, SparklesIcon, Trash2Icon, DatabaseIcon, DownloadIcon, CameraIcon, XIcon } from './icons';
import { Compare } from './ui/compare';
import { generateModelImage, generateModelFromDescription, refineModelRealism, analyzeModelFromImage } from '../services/geminiService';
import Spinner from './Spinner';
import { getFriendlyErrorMessage, withRetry } from '../lib/utils';
import { SavedModel, Gender, Physique, FitPreference } from '../types';
import CustomSelect from './ui/CustomSelect';

interface StartScreenProps {
  onModelFinalized: (modelUrl: string, height: string | undefined, gender: Gender, physique: Physique, fitPreference: FitPreference) => void;
  savedModels: SavedModel[];
  onLoadSavedModel: (model: SavedModel) => void;
  onDeleteSavedModel: (modelId: string) => void;
  onOpenDataManagement: () => void;
  onDownloadImage: (url: string, filename: string) => void;
}

type CreationMode = 'upload' | 'describe';

const StartScreen: React.FC<StartScreenProps> = ({ onModelFinalized, savedModels, onLoadSavedModel, onDeleteSavedModel, onOpenDataManagement, onDownloadImage }) => {
  const [userImageUrl, setUserImageUrl] = useState<string | null>(null);
  const [generatedModelUrl, setGeneratedModelUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heightInput, setHeightInput] = useState('');
  const [gender, setGender] = useState<Gender>('Female');
  const [physique, setPhysique] = useState<Physique>('Average');
  const [fitPreference, setFitPreference] = useState<FitPreference>('True to Size');
  const [deletingModelId, setDeletingModelId] = useState<string | null>(null);
  
  const [creationMode, setCreationMode] = useState<CreationMode>('upload');
  const [description, setDescription] = useState('');

  // New state for model analysis
  const [isAnalyzingModel, setIsAnalyzingModel] = useState(false);
  const [analysisReferenceImage, setAnalysisReferenceImage] = useState<string | null>(null);
  const modelImageInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleFileSelect = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
        setError('Please select an image file.');
        return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
        const dataUrl = e.target?.result as string;
        setUserImageUrl(dataUrl);
        setIsGenerating(true);
        setGeneratedModelUrl(null);
        setError(null);
        try {
            const result = await withRetry(() => generateModelImage(file));
            setGeneratedModelUrl(result);
        } catch (err) {
            setError(getFriendlyErrorMessage(err, 'Failed to create model'));
            setUserImageUrl(null);
        } finally {
            setIsGenerating(false);
        }
    };
    reader.readAsDataURL(file);
  }, []);

  const handleGenerateFromDescription = async () => {
    if (!description.trim()) {
      setError('Please provide a description for the model.');
      return;
    }
    setIsGenerating(true);
    setGeneratedModelUrl(null);
    setUserImageUrl(null);
    setError(null);
    try {
        const result = await withRetry(() => generateModelFromDescription(description, gender, physique, heightInput));
        setGeneratedModelUrl(result);
    } catch (err) {
        setError(getFriendlyErrorMessage(err, 'Failed to create model from description'));
    } finally {
        setIsGenerating(false);
    }
  };

  const handleRefine = async () => {
    if (!generatedModelUrl) return;
    setIsRefining(true);
    setError(null);
    try {
        const refinedUrl = await withRetry(() => refineModelRealism(generatedModelUrl));
        setGeneratedModelUrl(refinedUrl);
        // Automatically proceed after refining
        onModelFinalized(refinedUrl, heightInput, gender, physique, fitPreference);
    } catch (err) {
        setError(getFriendlyErrorMessage(err, 'Failed to refine model details.'));
    } finally {
        setIsRefining(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelect(e.target.files[0]);
    }
  };

  const resetForUpload = () => {
    setUserImageUrl(null);
    setGeneratedModelUrl(null);
    setIsGenerating(false);
    setIsRefining(false);
    setError(null);
    setHeightInput('');
    setDescription('');
    setCreationMode('upload');
  };
  
  const resetForDescribe = () => {
    setUserImageUrl(null);
    setGeneratedModelUrl(null);
    setIsGenerating(false);
    setIsRefining(false);
    setError(null);
  };

  // New effect for blob cleanup
  useEffect(() => {
    return () => {
        if (analysisReferenceImage) {
            URL.revokeObjectURL(analysisReferenceImage);
        }
    };
  }, [analysisReferenceImage]);
  
  // New handler function
  const handleAnalyzeModelImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setIsAnalyzingModel(true);
      setError(null); // Clear main error state
      
      if (analysisReferenceImage) {
          URL.revokeObjectURL(analysisReferenceImage);
      }
      setAnalysisReferenceImage(URL.createObjectURL(file));
      abortControllerRef.current = new AbortController();

      try {
          const result = await analyzeModelFromImage(file, abortControllerRef.current.signal);
          setDescription(result.description);
          setGender(result.gender);
          setPhysique(result.physique);
          setHeightInput(result.height);
      } catch (err) {
          setError(getFriendlyErrorMessage(err, "Failed to analyze image"));
          setAnalysisReferenceImage(null); // Clean up image on error
      } finally {
          setIsAnalyzingModel(false);
          if (e.target) e.target.value = ''; // Reset file input
      }
  };


  const screenVariants = {
    initial: { opacity: 0, x: -20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: 20 },
  };
  
  const contentVariants = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  }

  const uploaderContent = (
      <div className="w-full max-w-7xl mx-auto flex flex-col-reverse lg:flex-row items-center justify-center gap-8 lg:gap-12">
        <div className="lg:w-1/2 flex flex-col items-center lg:items-start text-center lg:text-left">
          <div className="max-w-lg">
            <h1 className="text-5xl md:text-6xl font-serif font-bold text-textPrimary leading-tight">
              Create Your Model for Any Look.
            </h1>
            <p className="mt-4 text-lg text-textSecondary max-w-md">
              Ever wondered how an outfit would look on you? Stop guessing. Upload a photo and see for yourself. Our AI creates your personal model, ready to try on anything.
            </p>
            <div className="flex flex-col items-center lg:items-start w-full gap-3 mt-8">
              <label htmlFor="image-upload-start" className="w-full relative flex items-center justify-center px-8 py-3 text-base font-semibold text-white bg-accent rounded-md cursor-pointer group hover:bg-accentHover">
                <CloudUploadIcon className="w-5 h-5 mr-3" />
                Upload a Photo
              </label>
              <input id="image-upload-start" type="file" className="hidden" accept="image/png, image/jpeg, image/webp, image/avif, image/heic, image/heif" onChange={handleFileChange} />
              
              <p className="text-textSecondary text-xs mt-1">By uploading, you agree not to create harmful, explicit, or unlawful content. This service is for creative and responsible use only.</p>
              {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
            </div>
          </div>
        </div>
        <div className="w-full lg:w-1/2 flex flex-col items-center justify-center">
          <Compare
            firstImage="https://storage.googleapis.com/gemini-95-icons/asr-tryon.jpg"
            secondImage="https://storage.googleapis.com/gemini-95-icons/asr-tryon-model.png"
            slideMode="drag"
            className="w-full max-w-sm aspect-[2/3] rounded-2xl bg-gray-200"
          />
        </div>
      </div>
  );
  
  const describeContent = (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-8">
        <div className="w-full text-center">
            <h1 className="text-5xl md:text-6xl font-serif font-bold text-textPrimary leading-tight">
              Describe Your Perfect Model.
            </h1>
            <p className="mt-4 text-lg text-textSecondary max-w-2xl mx-auto">
              Provide a detailed description of the model you want to create. The more specific you are, the better the result.
            </p>
        </div>
        <div className="w-full bg-white border border-borderLight rounded-2xl p-6 shadow-card space-y-6">
            <div>
                <div className="flex justify-between items-center mb-1">
                    <label htmlFor="model-description-textarea" className="text-sm font-semibold text-textPrimary">Your Model Description</label>
                    <input type="file" ref={modelImageInputRef} className="hidden" accept="image/*" onChange={handleAnalyzeModelImage} disabled={isGenerating || isAnalyzingModel}/>
                    <button
                        onClick={() => modelImageInputRef.current?.click()}
                        disabled={isGenerating || isAnalyzingModel}
                        className="flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accentHover disabled:opacity-50"
                    >
                        {isAnalyzingModel ? <Spinner className="w-4 h-4" /> : <CameraIcon className="w-4 h-4" />}
                        {isAnalyzingModel ? 'Analyzing...' : 'Analyze from Image'}
                    </button>
                </div>
                 {analysisReferenceImage && (
                    <div className="relative w-20 h-32 mb-2 rounded-md overflow-hidden">
                        <img src={analysisReferenceImage} alt="Analysis reference" className="w-full h-full object-cover" />
                        <button onClick={() => setAnalysisReferenceImage(null)} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5 hover:bg-black">
                            <XIcon className="w-3 h-3" />
                        </button>
                    </div>
                )}
                <textarea
                    id="model-description-textarea"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g., A model with long, wavy blonde hair, bright blue eyes, and a classic, elegant look. Fair skin and a serene expression..."
                    className="w-full h-24 p-3 mt-1 bg-gray-50 border border-borderLight rounded-lg text-sm text-textPrimary focus:outline-none focus:ring-2 focus:ring-accent resize-none"
                    disabled={isGenerating || isAnalyzingModel}
                />
            </div>

            <div className="border-t pt-4">
                 <h4 className="text-sm font-semibold text-textPrimary mb-2">Body & Stature</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-medium text-textPrimary mb-1">Gender</label>
                        <CustomSelect
                            options={(['Female', 'Male', 'Unisex'] as Gender[]).map(g => ({ value: g, label: g }))}
                            value={gender}
                            onChange={v => setGender(v as Gender)}
                            disabled={isGenerating || isAnalyzingModel}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-textPrimary mb-1">Physique</label>
                        <CustomSelect
                            options={(['Slim', 'Average', 'Athletic', 'Curvy'] as Physique[]).map(p => ({ value: p, label: p }))}
                            value={physique}
                            onChange={v => setPhysique(v as Physique)}
                            disabled={isGenerating || isAnalyzingModel}
                        />
                    </div>
                    <div>
                        <label htmlFor="model-height-describe" className="block text-xs font-medium text-textPrimary mb-1">Height</label>
                        <input 
                            type="text"
                            id="model-height-describe"
                            value={heightInput}
                            onChange={(e) => setHeightInput(e.target.value)}
                            placeholder="e.g., 5ft 10in"
                            className="w-full px-3 py-2 bg-white border border-borderLight text-textPrimary rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                            disabled={isGenerating || isAnalyzingModel}
                        />
                    </div>
                </div>
            </div>

            <button
                onClick={handleGenerateFromDescription}
                className="w-full flex items-center justify-center gap-2 px-8 py-3 text-base font-semibold text-white bg-accent rounded-md disabled:bg-gray-400"
                disabled={isGenerating || isAnalyzingModel || !description.trim()}
            >
                {isGenerating || isAnalyzingModel ? <Spinner/> : <SparklesIcon className="w-5 h-5 mr-2" />}
                {isAnalyzingModel ? 'Analyzing...' : isGenerating ? 'Generating...' : 'Generate Model'}
            </button>
             {error && <p className="text-red-500 text-sm mt-2 text-center">{error}</p>}
        </div>
    </div>
);


  return (
    <div className="w-full">
      <AnimatePresence mode="wait">
        {(!userImageUrl && !generatedModelUrl) ? (
          <motion.div
            key="creation"
            variants={screenVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <div className="w-full max-w-7xl mx-auto mb-12 flex justify-center">
                 <div className="p-1 bg-gray-100 rounded-lg flex items-center gap-1">
                     <button
                        onClick={() => setCreationMode('upload')}
                        className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${creationMode === 'upload' ? 'bg-white shadow-sm' : 'text-textSecondary'}`}
                    >
                        Upload Photo
                    </button>
                    <button
                        onClick={() => setCreationMode('describe')}
                        className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${creationMode === 'describe' ? 'bg-white shadow-sm' : 'text-textSecondary'}`}
                    >
                        Describe Model
                    </button>
                 </div>
            </div>
             <AnimatePresence mode="wait">
                <motion.div
                    key={creationMode}
                    variants={contentVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={{ duration: 0.3 }}
                >
                    {creationMode === 'upload' ? uploaderContent : describeContent}
                </motion.div>
            </AnimatePresence>
            
            <div className="w-full max-w-7xl mx-auto mt-16">
              <hr className="border-borderLight" />
              <div className="mt-12 mb-6 text-center flex flex-col items-center">
                  <h2 className="text-2xl font-serif text-textPrimary">Your Saved Models</h2>
                   <button onClick={onOpenDataManagement} className="flex items-center gap-2 text-sm font-semibold text-textSecondary hover:text-accent p-2 rounded-md hover:bg-accent/10 mt-2">
                      <DatabaseIcon className="w-4 h-4"/> Manage Data (Import/Export)
                  </button>
              </div>
              <div className="px-4">
                {savedModels.length > 0 ? (
                  <div className="flex gap-4 pb-4 overflow-x-auto">
                      {savedModels.map(model => (
                          <div key={model.id} className="relative flex-shrink-0 w-40 group">
                              <button onClick={() => onLoadSavedModel(model)} className="w-full aspect-[2/3] rounded-lg overflow-hidden border border-borderLight hover:border-accent">
                                  <img src={model.imageUrl} alt={model.name} className="w-full h-full object-cover"/>
                              </button>
                              <p className="text-center text-sm font-semibold mt-2 truncate">{model.name}</p>
                              
                              <AnimatePresence>
                                {deletingModelId === model.id ? (
                                    <motion.div 
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-lg flex flex-col items-center justify-center p-2 z-10"
                                    >
                                        <p className="text-xs font-semibold text-center text-text-primary">Delete model?</p>
                                        <div className="flex gap-2 mt-2">
                                            <button onClick={() => { onDeleteSavedModel(model.id); setDeletingModelId(null); }} className="text-xs font-bold text-white bg-destructive px-3 py-1 rounded-md hover:bg-destructive/80">Yes</button>
                                            <button onClick={() => setDeletingModelId(null)} className="text-xs font-semibold text-textSecondary hover:underline">No</button>
                                        </div>
                                    </motion.div>
                                ) : (
                                    <div className="absolute top-1 right-1 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button
                                          onClick={(e) => { e.stopPropagation(); onDownloadImage(model.imageUrl, `${model.name}.png`); }}
                                          className="bg-black/50 text-white rounded-full p-1 hover:bg-accent"
                                          aria-label={`Download ${model.name}`}
                                      >
                                          <DownloadIcon className="w-3 h-3" />
                                      </button>
                                      <button 
                                          onClick={(e) => { e.stopPropagation(); setDeletingModelId(model.id); }}
                                          className="bg-black/50 text-white rounded-full p-1 hover:bg-red-500"
                                          aria-label={`Delete ${model.name}`}
                                      >
                                          <Trash2Icon className="w-3 h-3" />
                                      </button>
                                    </div>
                                )}
                              </AnimatePresence>
                          </div>
                      ))}
                  </div>
                ) : (
                    <p className="text-center text-sm text-textSecondary pb-4">
                        You have no saved models. Create a new model or import data to get started.
                    </p>
                )}
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="generated"
            className="w-full max-w-6xl mx-auto h-full flex flex-col md:flex-row items-center justify-center gap-8 md:gap-12"
            variants={screenVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <div className="md:w-1/2 flex-shrink-0 flex flex-col items-center md:items-start">
              <div className="text-center md:text-left">
                <h1 className="text-4xl md:text-5xl font-serif font-bold text-textPrimary leading-tight">
                  The New You
                </h1>
                <p className="mt-2 text-md text-textSecondary">
                  {userImageUrl ? "Drag the slider to see your transformation." : "Here's the model we generated for you."}
                </p>
              </div>
              
              {(isGenerating || isRefining) && (
                <div className="flex items-center gap-3 text-lg text-textPrimary font-serif mt-6">
                  <Spinner />
                  <span>{isRefining ? 'Adding final details...' : 'Generating your model...'}</span>
                </div>
              )}

              {error && 
                <div className="text-center md:text-left text-red-600 max-w-md mt-6">
                  <p className="font-semibold">Generation Failed</p>
                  <p className="text-sm mb-4">{error}</p>
                  <button onClick={userImageUrl ? resetForUpload : resetForDescribe} className="text-sm font-semibold text-textSecondary hover:underline">Try Again</button>
                </div>
              }
              
              <AnimatePresence>
                {generatedModelUrl && !isGenerating && !error && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    transition={{ duration: 0.5 }}
                    className="mt-8 w-full max-w-sm space-y-4"
                  >
                    <div>
                      <label htmlFor="model-height" className="block text-sm font-medium text-textPrimary mb-1">Model Height (for sizing)</label>
                      <input 
                        type="text"
                        id="model-height"
                        value={heightInput}
                        onChange={(e) => setHeightInput(e.target.value)}
                        placeholder="e.g., 5ft 10in or 178cm"
                        className="w-full px-3 py-2 bg-white border border-borderLight text-textPrimary rounded-md focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-textPrimary mb-1">Gender</label>
                        <div className="flex gap-2">
                            {(['Female', 'Male', 'Unisex'] as Gender[]).map(g => (
                            <button 
                                key={g} 
                                onClick={() => setGender(g)}
                                className={`px-3 py-1.5 text-sm font-semibold border rounded-full transition-colors ${gender === g ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}
                            >
                                {g}
                            </button>
                            ))}
                        </div>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-textPrimary mb-1">Physique</label>
                        <div className="flex flex-wrap gap-2">
                            {(['Slim', 'Average', 'Athletic', 'Curvy'] as Physique[]).map(p => (
                            <button 
                                key={p} 
                                onClick={() => setPhysique(p)}
                                className={`px-3 py-1.5 text-sm font-semibold border rounded-full transition-colors ${physique === p ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}
                            >
                                {p}
                            </button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-textPrimary mb-1">Fit Preference</label>
                        <div className="flex flex-wrap gap-2">
                            {(['Snug', 'True to Size', 'A Little Roomy', 'Oversized'] as FitPreference[]).map(p => (
                            <button 
                                key={p} 
                                onClick={() => setFitPreference(p)}
                                className={`px-3 py-1.5 text-sm font-semibold border rounded-full transition-colors ${fitPreference === p ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}
                            >
                                {p}
                            </button>
                            ))}
                        </div>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <button 
                        onClick={userImageUrl ? resetForUpload : resetForDescribe}
                        className="w-full sm:w-auto px-6 py-3 text-base font-semibold text-textPrimary bg-gray-200 rounded-md cursor-pointer hover:bg-gray-300"
                      >
                        {userImageUrl ? 'Use Different Photo' : 'Create a Different Model'}
                      </button>
                      <button 
                        onClick={() => onModelFinalized(generatedModelUrl, heightInput, gender, physique, fitPreference)}
                        className="w-full sm:w-auto relative inline-flex items-center justify-center px-6 py-3 text-base font-semibold text-accent border border-accent rounded-md cursor-pointer hover:bg-accent/10"
                      >
                        Use Model
                      </button>
                    </div>
                    <button 
                          onClick={handleRefine}
                          disabled={isRefining}
                          className="w-full relative inline-flex items-center justify-center px-8 py-3 text-base font-semibold text-white bg-accent rounded-md cursor-pointer group hover:bg-accentHover disabled:bg-gray-400"
                      >
                          {isRefining ? <Spinner/> : <SparklesIcon className="w-5 h-5 mr-3" />}
                          Add Final Details & Proceed &rarr;
                      </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className="md:w-1/2 w-full flex items-center justify-center">
                <div 
                    className={`relative rounded-[1.25rem] transition-all duration-700 ease-in-out ${(isGenerating || isRefining) ? 'border border-borderLight animate-pulse' : 'border border-transparent'}`}
                >
                    {userImageUrl && generatedModelUrl ? (
                        <Compare
                            firstImage={userImageUrl}
                            secondImage={generatedModelUrl}
                            slideMode="drag"
                            className="w-[280px] h-[420px] sm:w-[320px] sm:h-[480px] lg:w-[400px] lg:h-[600px] rounded-2xl bg-gray-200"
                        />
                    ) : (
                         <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="w-[280px] h-[420px] sm:w-[320px] sm:h-[480px] lg:w-[400px] lg:h-[600px] rounded-2xl bg-gray-200 overflow-hidden shadow-lg"
                        >
                            {generatedModelUrl && <img src={generatedModelUrl} alt="Generated Model" className="w-full h-full object-cover"/>}
                        </motion.div>
                    )}
                </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StartScreen;
