/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';
import type { useAppLogic } from '../hooks/useAppLogic';
import { ImageIcon, SparklesIcon } from './icons';
import CustomSelect from './ui/CustomSelect';

interface AIDesignStudioPanelProps {
    logic: ReturnType<typeof useAppLogic>;
    isLoading: boolean;
}

const AIDesignStudioPanel: React.FC<AIDesignStudioPanelProps> = ({ logic, isLoading }) => {
    const [designPrompt, setDesignPrompt] = useState('');
    const [garmentType, setGarmentType] = useState('Sweatshirt');
    const [garmentColor, setGarmentColor] = useState('Navy Blue');
    const [applicationStyle, setApplicationStyle] = useState('Embroidery');

    const handleGenerateDesign = () => {
        if (!designPrompt.trim()) return;
        logic.handleGenerateDesign({ prompt: designPrompt, type: garmentType, color: garmentColor, applicationStyle });
        setDesignPrompt('');
    };

    return (
        <div className="space-y-4">
            <h2 className="text-xl font-serif tracking-wider text-textPrimary border-b border-borderLight pb-2">AI Design Studio</h2>
            <p className="text-sm text-textSecondary bg-slate-50 border border-borderLight p-3 rounded-lg">
                Describe a garment design from scratch. The AI will generate it and add it to your wardrobe.
            </p>
            <div>
                <label htmlFor="design-prompt" className="block text-sm font-semibold text-textPrimary mb-1">Design Prompt</label>
                <textarea
                    id="design-prompt"
                    value={designPrompt}
                    onChange={(e) => setDesignPrompt(e.target.value)}
                    placeholder="e.g., A vintage-style embroidered tiger on the back"
                    className="w-full h-24 p-2 bg-white text-textPrimary border border-borderLight rounded-md text-sm resize-none"
                    disabled={isLoading}
                />
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className="text-xs font-semibold text-textSecondary mb-1 block">Garment Type</label>
                    <CustomSelect options={['T-Shirt', 'Sweatshirt', 'Hoodie'].map(t => ({value: t, label: t}))} value={garmentType} onChange={setGarmentType} disabled={isLoading} />
                </div>
                <div>
                    <label className="text-xs font-semibold text-textSecondary mb-1 block">Garment Color</label>
                    <input type="text" value={garmentColor} onChange={e => setGarmentColor(e.target.value)} placeholder="e.g., Navy Blue" className="w-full px-3 py-2 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm" disabled={isLoading} />
                </div>
            </div>
            <div>
                <label className="text-xs font-semibold text-textSecondary mb-1 block">Application Style</label>
                <CustomSelect options={['Embroidery', 'DTG', 'Screen Print', 'Puff Print'].map(s => ({value: s, label: s}))} value={applicationStyle} onChange={setApplicationStyle} disabled={isLoading} />
            </div>
            <button onClick={handleGenerateDesign} disabled={isLoading || !designPrompt.trim()} className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-3 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400">
                <SparklesIcon className="w-4 h-4" />
                Generate Garment
            </button>
        </div>
    );
};

export default AIDesignStudioPanel;