/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useRef } from 'react';
import { ArrowRightIcon, LayoutGridIcon, SparklesIcon, DownloadIcon, CameraIcon, XIcon } from './icons';
import Spinner from './Spinner';
import { Variation, ShootTemplate } from '../types';
import CustomSelect from './ui/CustomSelect';
import { analyzePoseFromImage } from '../services/geminiService';
import { getFriendlyErrorMessage } from '../lib/utils';

export interface SceneOverrides {
    poseInstruction: string;
    backgroundDescription?: string;
    lightingStyle?: string;
    lens?: string;
    generalEditPrompt?: string;
    generateBareModel?: boolean;
}

interface PosePanelProps {
  variations: Variation[];
  activeVariationId: string | null;
  onVariationSelect: (variationId: string) => void;
  onPoseGenerate: (overrides: SceneOverrides) => void;
  onDownload: (url: string, filename: string) => void;
  isLoading: boolean;
  onBrowseLibrary: () => void;
  activeTemplate: ShootTemplate | undefined | null;
}

const LENS_OPTIONS = [
    { value: '35mm f/2.0 (Wide)', label: '35mm f/2.0 (Wide)' },
    { value: '50mm f/1.4 (Standard)', label: '50mm f/1.4 (Standard)' },
    { value: '85mm f/1.8 (Portrait)', label: '85mm f/1.8 (Portrait)' },
    { value: '135mm f/2.0 (Telephoto)', label: '135mm f/2.0 (Telephoto)' },
];

const PosePanel: React.FC<PosePanelProps> = ({ 
  variations, 
  activeVariationId, 
  onVariationSelect, 
  onPoseGenerate,
  onDownload,
  isLoading, 
  onBrowseLibrary,
  activeTemplate,
}) => {
  const [isDirectorMode, setIsDirectorMode] = useState(false);
  const [poseInput, setPoseInput] = useState('');

  // Director mode states
  const [backgroundInput, setBackgroundInput] = useState('');
  const [lightingInput, setLightingInput] = useState('');
  const [lensInput, setLensInput] = useState('85mm f/1.8 (Portrait)');
  const [creativeInput, setCreativeInput] = useState('');
  
  // New state for pose analysis
  const [isAnalyzingPose, setIsAnalyzingPose] = useState(false);
  const [analysisReferenceImage, setAnalysisReferenceImage] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const poseImageInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (activeTemplate) {
      setBackgroundInput(activeTemplate.backgroundStyle.description);
      setLightingInput(activeTemplate.lightingDirection);
    }
  }, [activeTemplate, isDirectorMode]); // Rerun when director mode is toggled
  
  // Cleanup blob URL
  useEffect(() => {
    return () => {
        if (analysisReferenceImage) {
            URL.revokeObjectURL(analysisReferenceImage);
        }
    };
  }, [analysisReferenceImage]);
  
  const handleAnalyzePoseImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setIsAnalyzingPose(true);
      setAnalysisError(null);
      
      // Revoke previous blob url if it exists
      if (analysisReferenceImage) {
          URL.revokeObjectURL(analysisReferenceImage);
      }
      setAnalysisReferenceImage(URL.createObjectURL(file));
      abortControllerRef.current = new AbortController();

      try {
          const result = await analyzePoseFromImage(file, abortControllerRef.current.signal);
          setPoseInput(result.poseDescription);
          setBackgroundInput(result.backgroundDescription);
          setLightingInput(result.lightingDescription);
          setLensInput(result.cameraLensSuggestion);
      } catch (err) {
          setAnalysisError(getFriendlyErrorMessage(err, "Failed to analyze pose"));
          // Clean up image on error
          setAnalysisReferenceImage(null); // This will trigger the useEffect cleanup
      } finally {
          setIsAnalyzingPose(false);
          if (e.target) e.target.value = ''; // Reset file input
      }
  };

  const handleGenerate = () => {
    if (isLoading || isAnalyzingPose) return;

    if (isDirectorMode) {
        if (!poseInput.trim()) return;
        onPoseGenerate({
            poseInstruction: poseInput.trim(),
            backgroundDescription: backgroundInput.trim(),
            lightingStyle: lightingInput.trim(),
            lens: lensInput,
            generalEditPrompt: creativeInput.trim(),
        });
    } else {
        if (!poseInput.trim()) return;
        onPoseGenerate({ poseInstruction: poseInput.trim() });
    }
    setPoseInput('');
    setCreativeInput('');
  };
  
  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { // Allow shift+enter for newlines in textarea
      e.preventDefault();
      handleGenerate();
    }
  };

  const currentPoseInstruction = variations.find(v => v.id === activeVariationId)?.poseInstruction;

  return (
    <div>
      {/* Pose Gallery */}
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4">
        {variations.map((variation) => (
          <div key={variation.id} className="relative group flex-shrink-0">
            <button
              onClick={() => onVariationSelect(variation.id)}
              disabled={isLoading}
              className={`relative w-20 h-32 bg-surface border-2 rounded-lg overflow-hidden transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent disabled:cursor-not-allowed ${
                activeVariationId === variation.id ? 'border-accent shadow-md' : 'border-border hover:border-text-tertiary'
              }`}
            >
              <img src={variation.imageUrl} alt={variation.poseInstruction} className="w-full h-full object-contain" />
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-1"
              >
                <p className="text-white text-[10px] leading-tight font-semibold truncate">{variation.poseInstruction}</p>
              </div>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onDownload(variation.imageUrl, `pose-${variation.id}.png`); }}
              className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 backdrop-blur-sm hover:bg-accent opacity-0 group-hover:opacity-100 transition-opacity"
              title="Download pose"
            >
              <DownloadIcon className="w-3 h-3" />
            </button>
          </div>
        ))}
         {isLoading && currentPoseInstruction && !variations.find(v => v.poseInstruction === currentPoseInstruction) && (
            <div className="flex-shrink-0 w-20 h-32 border-2 border-dashed border-accent rounded-lg flex flex-col items-center justify-center bg-accent-soft/50 animate-pulse">
                <Spinner />
                <p className="text-[10px] text-center mt-1 text-accent">Generating...</p>
            </div>
        )}
      </div>

      <div className="mt-6">
        <button onClick={onBrowseLibrary} className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-slate-100 rounded-lg hover:bg-slate-200 border border-border/60 transition-colors mb-4">
          <LayoutGridIcon className="w-4 h-4" />
          Browse Full Pose Library
        </button>
      </div>

      {/* New Pose Input */}
      <div className="mt-4">
        <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-text-secondary">{isDirectorMode ? 'Director Controls:' : 'Or, describe a new pose:'}</p>
             <label className="flex items-center cursor-pointer">
                <span className="text-sm font-semibold text-text-secondary hover:text-text-primary mr-2 flex items-center gap-1.5"><SparklesIcon className="w-4 h-4 text-info" /> Director Mode</span>
                <input 
                    type="checkbox"
                    className="toggle-checkbox"
                    checked={isDirectorMode}
                    onChange={(e) => setIsDirectorMode(e.target.checked)}
                />
            </label>
        </div>
        
        {isDirectorMode ? (
            <div className="space-y-4">
                <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-border">
                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <label htmlFor="pose-textarea" className="block text-xs font-semibold text-text-primary">Pose Instruction</label>
                            <input type="file" ref={poseImageInputRef} className="hidden" accept="image/*" onChange={handleAnalyzePoseImage} disabled={isLoading || isAnalyzingPose}/>
                            <button
                                onClick={() => poseImageInputRef.current?.click()}
                                disabled={isLoading || isAnalyzingPose}
                                className="flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accentHover disabled:opacity-50"
                            >
                                {isAnalyzingPose ? <Spinner className="w-4 h-4" /> : <CameraIcon className="w-4 h-4" />}
                                {isAnalyzingPose ? 'Analyzing...' : 'Analyze Pose from Image'}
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
                        {analysisError && <p className="text-xs text-destructive mb-2">{analysisError}</p>}
                        <textarea
                            id="pose-textarea"
                            value={poseInput}
                            onChange={(e) => setPoseInput(e.target.value)}
                            onKeyPress={handleKeyPress}
                            placeholder="e.g., mid-jump, arms outstretched, joyful expression..."
                            className="w-full px-3 py-2 bg-surface border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm h-20 resize-none"
                            disabled={isLoading || isAnalyzingPose}
                        />
                    </div>
                    <div>
                        <label htmlFor="background-input" className="block text-xs font-semibold text-text-primary mb-1">Background</label>
                        <input
                            id="background-input"
                            type="text"
                            value={backgroundInput}
                            onChange={(e) => setBackgroundInput(e.target.value)}
                            className="w-full px-3 py-2 bg-surface border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                            disabled={isLoading || isAnalyzingPose}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="lighting-input" className="block text-xs font-semibold text-text-primary mb-1">Lighting</label>
                            <input
                                id="lighting-input"
                                type="text"
                                value={lightingInput}
                                onChange={(e) => setLightingInput(e.target.value)}
                                className="w-full px-3 py-2 bg-surface border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                                disabled={isLoading || isAnalyzingPose}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-text-primary mb-1">Camera & Lens</label>
                            <CustomSelect
                                options={LENS_OPTIONS}
                                value={lensInput}
                                onChange={setLensInput}
                                disabled={isLoading || isAnalyzingPose}
                            />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="creative-input" className="block text-xs font-semibold text-text-primary mb-1">Creative Edit (Optional)</label>
                        <input
                            id="creative-input"
                            type="text"
                            value={creativeInput}
                            onChange={(e) => setCreativeInput(e.target.value)}
                            placeholder="e.g., add a prop like a skateboard"
                            className="w-full px-3 py-2 bg-surface border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                            disabled={isLoading || isAnalyzingPose}
                        />
                    </div>
                </div>
                 <button
                    onClick={handleGenerate}
                    disabled={isLoading || isAnalyzingPose || !poseInput.trim()}
                    className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400 disabled:cursor-not-allowed"
                    aria-label="Generate new pose"
                >
                    <ArrowRightIcon className="w-5 h-5" />
                    Generate
                </button>
            </div>
        ) : (
            <div className="flex items-center gap-2">
               <input
                    type="text"
                    value={poseInput}
                    onChange={(e) => setPoseInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="e.g., jumping in the air"
                    className="w-full px-4 py-2 bg-surface border border-border rounded-full focus:outline-none focus:ring-2 focus:ring-accent"
                    disabled={isLoading}
                />
                <button
                    onClick={handleGenerate}
                    disabled={isLoading || !poseInput.trim()}
                    className="p-3 bg-accent text-white rounded-full transition-colors hover:bg-accentHover disabled:bg-gray-400 disabled:cursor-not-allowed flex-shrink-0"
                    aria-label="Generate new pose"
                >
                    <ArrowRightIcon className="w-5 h-5" />
                </button>
            </div>
        )}
      </div>
    </div>
  );
};

export default React.memo(PosePanel);