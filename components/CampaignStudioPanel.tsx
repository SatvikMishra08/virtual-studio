/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';
import Accordion from './Accordion';
import { CampaignBrief, CampaignModel, SavedModel, WardrobeItem, ProductGarment } from '../types';
import { AppAction } from '../state/appReducer';
import { ArrowRightIcon, PlusIcon, XIcon, ImageIcon, FilmIcon } from './icons';
import CustomSelect from './ui/CustomSelect';

interface CampaignStudioPanelProps {
  brief: CampaignBrief;
  models: CampaignModel[];
  savedModels: SavedModel[];
  wardrobe: WardrobeItem[];
  dispatch: React.Dispatch<AppAction>;
  onBriefChange: (updates: Partial<CampaignBrief>) => void;
  onPoseChange: (slotId: string, pose: string) => void;
  onGenerateImage: () => void;
  onGenerateVideo: () => void;
  isLoading: boolean;
  isGeneratingVideo: boolean;
  onAddModel: () => void;
  onRemoveModel: (slotId: string) => void;
  onSelectModelClick: (slotId: string) => void;
  onAssignWardrobeClick: (slotId: string) => void;
  hasVeoApiKey: boolean | null;
  onSelectApiKey: () => void;
}

const LENS_OPTIONS = [
    { value: '35mm f/2.0 (Wide)', label: '35mm f/2.0 (Wide)' },
    { value: '50mm f/1.4 (Standard)', label: '50mm f/1.4 (Standard)' },
    { value: '85mm f/1.8 (Portrait)', label: '85mm f/1.8 (Portrait)' },
    { value: '135mm f/2.0 (Telephoto)', label: '135mm f/2.0 (Telephoto)' },
];

const ASPECT_RATIO_OPTIONS = [
    { value: '16:9', label: '16:9 Landscape' },
    { value: '9:16', label: '9:16 Portrait' },
];

const RESOLUTION_OPTIONS = [
    { value: '720p', label: '720p (Faster)' },
    { value: '1080p', label: '1080p (Higher Quality)' },
];

const GarmentWithSizing: React.FC<{
    garmentRef: ProductGarment;
    wardrobe: WardrobeItem[];
    slotId: string;
    garmentIndex: number;
    dispatch: React.Dispatch<AppAction>;
    isLoading: boolean;
}> = ({ garmentRef, wardrobe, slotId, garmentIndex, dispatch, isLoading }) => {
    const garment = wardrobe.find(w => w.id === garmentRef.garmentId);
    if (!garment) return null;
    const variant = garment.variants.find(v => v.id === garmentRef.variantId);
    if (!variant) return null;

    const availableSizes = garment.measurements?.map(m => ({ value: m.sizeLabel, label: m.sizeLabel })) || [];

    const handleSizeChange = (newSize: string) => {
        dispatch({ type: 'UPDATE_CAMPAIGN_GARMENT_SIZE', payload: { slotId, garmentIndex, newSize } });
    };

    return (
        <div className="flex items-center gap-2 p-2 bg-white rounded-md border border-borderLight/50">
            <img src={variant.views.front} alt={garment.name} className="w-10 h-10 object-cover rounded-md border border-borderLight" title={garment.name} />
            <div className="flex-grow">
                <p className="text-sm font-semibold text-textPrimary truncate">{garment.name}</p>
                <p className="text-xs text-textSecondary">{variant.colorName}</p>
            </div>
            {availableSizes.length > 0 && (
                <div className="w-24">
                    <CustomSelect 
                        options={availableSizes} 
                        value={garmentRef.size || ''} 
                        onChange={handleSizeChange}
                        disabled={isLoading}
                        placeholder="Size"
                    />
                </div>
            )}
        </div>
    );
};

const CampaignStudioPanel: React.FC<CampaignStudioPanelProps> = ({ 
    brief, 
    models, 
    savedModels,
    wardrobe,
    dispatch,
    onBriefChange, 
    onPoseChange, 
    onGenerateImage, 
    onGenerateVideo,
    isLoading,
    isGeneratingVideo,
    onAddModel,
    onRemoveModel,
    onSelectModelClick,
    onAssignWardrobeClick,
    hasVeoApiKey,
    onSelectApiKey,
}) => {
    const [isPhotoMode, setIsPhotoMode] = useState(true);

    const getModelInfo = (modelId: string | null): SavedModel | undefined => {
        return savedModels.find(m => m.id === modelId);
    }
    
    const isGenerateDisabled = isLoading || isGeneratingVideo || models.length === 0 || models.some(m => !m.modelId || !m.poseInstruction.trim());

    return (
        <div className="space-y-4">
            <div className="p-1 bg-gray-100 rounded-lg flex items-center gap-1">
                <button
                    onClick={() => setIsPhotoMode(true)}
                    className={`flex-1 flex items-center justify-center gap-2 text-sm font-semibold p-2 rounded-md transition-colors ${isPhotoMode ? 'bg-white shadow-sm' : 'text-textSecondary'}`}
                >
                    <ImageIcon className="w-4 h-4"/> Photo Mode
                </button>
                 <button
                    onClick={() => setIsPhotoMode(false)}
                    className={`flex-1 flex items-center justify-center gap-2 text-sm font-semibold p-2 rounded-md transition-colors ${!isPhotoMode ? 'bg-white shadow-sm' : 'text-textSecondary'}`}
                >
                    <FilmIcon className="w-4 h-4"/> Video Mode
                </button>
            </div>


            <Accordion title={isPhotoMode ? "Art Direction" : "Video Brief"} defaultOpen={true}>
                <div className="space-y-4">
                    <div>
                        <label htmlFor="campaign-objective" className="block text-sm font-semibold text-textPrimary mb-1">Campaign Objective</label>
                        <input
                            id="campaign-objective"
                            type="text"
                            value={brief.objective}
                            onChange={(e) => onBriefChange({ objective: e.target.value })}
                            placeholder="e.g., Fall fleece collection launch"
                            className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                            disabled={isLoading || isGeneratingVideo}
                        />
                    </div>
                    <div>
                        <label htmlFor="campaign-prompt" className="block text-sm font-semibold text-textPrimary mb-1">{isPhotoMode ? 'Scene & Location' : 'Video Prompt'}</label>
                        <input
                            id="campaign-prompt"
                            type="text"
                            value={brief.prompt}
                            onChange={(e) => onBriefChange({ prompt: e.target.value })}
                            placeholder={isPhotoMode ? "e.g., A bustling train station at dawn" : "e.g., Slow motion video of model walking..."}
                            className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                            disabled={isLoading || isGeneratingVideo}
                        />
                    </div>
                     <div>
                        <label htmlFor="campaign-lighting" className="block text-sm font-semibold text-textPrimary mb-1">Lighting Style</label>
                        <input
                            id="campaign-lighting"
                            type="text"
                            value={brief.lighting}
                            onChange={(e) => onBriefChange({ lighting: e.target.value })}
                            placeholder="e.g., Soft morning light"
                            className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                            disabled={isLoading || isGeneratingVideo}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-textPrimary mb-1">Camera & Lens</label>
                        <CustomSelect
                            options={LENS_OPTIONS}
                            value={brief.cameraLens}
                            onChange={(value) => onBriefChange({ cameraLens: value })}
                            disabled={isLoading || isGeneratingVideo}
                        />
                    </div>
                    {isPhotoMode ? (
                         <div>
                            <label htmlFor="campaign-framing" className="block text-sm font-semibold text-textPrimary mb-1">Framing & Crop</label>
                            <input
                                id="campaign-framing"
                                type="text"
                                value={brief.framingAndCrop || ''}
                                onChange={(e) => onBriefChange({ framingAndCrop: e.target.value })}
                                placeholder="e.g., Full-body portrait shot, 9:16 aspect ratio"
                                className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"
                                disabled={isLoading}
                            />
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-semibold text-textPrimary mb-1">Aspect Ratio</label>
                                <CustomSelect options={ASPECT_RATIO_OPTIONS} value={brief.aspectRatio || '16:9'} onChange={(v) => onBriefChange({ aspectRatio: v as '16:9' | '9:16' })} disabled={isGeneratingVideo} />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-textPrimary mb-1">Resolution</label>
                                <CustomSelect options={RESOLUTION_OPTIONS} value={brief.resolution || '720p'} onChange={(v) => onBriefChange({ resolution: v as '720p' | '1080p' })} disabled={isGeneratingVideo} />
                            </div>
                        </div>
                    )}
                </div>
            </Accordion>
            <Accordion title="Model Casting & Styling" defaultOpen={true}>
                 <div className="space-y-4">
                    {models.map((model, index) => {
                        const modelInfo = getModelInfo(model.modelId);
                        return (
                            <div key={model.slotId} className="relative p-3 bg-gray-50 rounded-lg border border-borderLight space-y-3">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        {modelInfo ? (
                                            <img src={modelInfo.imageUrl} alt="Model preview" className="w-16 h-24 object-cover rounded-md flex-shrink-0 bg-gray-200" />
                                        ) : (
                                            <div className="w-16 h-24 bg-gray-200 rounded-md flex-shrink-0" />
                                        )}
                                        <div>
                                            <p className="font-semibold text-textPrimary">Model {index + 1}</p>
                                            <button onClick={() => onSelectModelClick(model.slotId)} className="text-xs font-semibold text-accent hover:underline">
                                                {modelInfo ? 'Change Model' : 'Select Model'}
                                            </button>
                                        </div>
                                    </div>
                                    {index > 0 && (
                                        <button onClick={() => onRemoveModel(model.slotId)} className="absolute top-2 right-2 p-1 text-textSecondary hover:text-red-500 rounded-full hover:bg-red-100">
                                            <XIcon className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                                <div>
                                    <button onClick={() => onAssignWardrobeClick(model.slotId)} className="w-full text-left text-xs font-semibold text-textPrimary mb-1 hover:underline">Outfit ({model.outfit.length} items):</button>
                                    <div className="space-y-2">
                                        {model.outfit.length > 0 ? model.outfit.map((pg, garmentIndex) => (
                                            <GarmentWithSizing
                                                key={`${pg.garmentId}-${pg.variantId}`}
                                                garmentRef={pg}
                                                wardrobe={wardrobe}
                                                slotId={model.slotId}
                                                garmentIndex={garmentIndex}
                                                dispatch={dispatch}
                                                isLoading={isLoading || isGeneratingVideo}
                                            />
                                        )) : <p className="text-xs text-textSecondary p-2 bg-white rounded-md border border-borderLight/50">No items assigned.</p>}
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor={`pose-instruction-${model.slotId}`} className="block text-xs font-semibold text-textPrimary mb-1">Pose & Interaction</label>
                                    <textarea
                                        id={`pose-instruction-${model.slotId}`}
                                        value={model.poseInstruction}
                                        onChange={(e) => onPoseChange(model.slotId, e.target.value)}
                                        placeholder={index === 0 ? "e.g., Leaning against a pillar..." : "e.g., Laughing with Model 1..."}
                                        className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm h-20 resize-none"
                                        disabled={isLoading || isGeneratingVideo}
                                    />
                                </div>
                            </div>
                        )
                    })}
                    <button onClick={onAddModel} disabled={isLoading || isGeneratingVideo || !isPhotoMode} className="w-full text-sm font-semibold text-textSecondary p-2 rounded-md bg-gray-100 border border-borderLight hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                       <PlusIcon className="w-4 h-4"/> Add Model
                    </button>
                    {!isPhotoMode && models.length > 1 && <p className="text-xs text-center text-amber-600">Video generation currently supports one model at a time. Only Model 1 will be used.</p>}
                </div>
            </Accordion>
            
            {!isPhotoMode && hasVeoApiKey === false && (
                <div className="p-3 text-center bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-sm font-semibold text-amber-800">API Key Required</p>
                    <p className="text-xs text-amber-700 mt-1">Video generation requires a project API key. Please select one to enable video creation.</p>
                    <button onClick={onSelectApiKey} className="mt-2 text-sm font-bold text-accent hover:underline">Select API Key</button>
                    <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="block text-xs text-textSecondary hover:underline mt-1">Learn about billing</a>
                </div>
            )}
            
             <button
                onClick={isPhotoMode ? onGenerateImage : onGenerateVideo}
                disabled={isGenerateDisabled || (!isPhotoMode && !hasVeoApiKey)}
                className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400 disabled:cursor-not-allowed"
                aria-label={isPhotoMode ? "Generate campaign scene" : "Generate campaign video"}
            >
                <ArrowRightIcon className="w-5 h-5" />
                {isPhotoMode ? "Generate Scene" : "Generate Video"}
            </button>
        </div>
    );
};

export default CampaignStudioPanel;
