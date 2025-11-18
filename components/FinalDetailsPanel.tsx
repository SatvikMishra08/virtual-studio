/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { SparklesIcon } from './icons';

interface FinalDetailsPanelProps {
    onToggleFabricRealism: () => void;
    isFabricRealismActive: boolean;
    onToggleHumanizeModel: () => void;
    isHumanizeModelActive: boolean;
    isLoading: boolean;
    disabled: boolean;
}

const FinalDetailsPanel: React.FC<FinalDetailsPanelProps> = ({ 
    onToggleFabricRealism,
    isFabricRealismActive,
    onToggleHumanizeModel,
    isHumanizeModelActive,
    isLoading, 
    disabled 
}) => {
  return (
    <div>
        <p className="text-sm text-text-secondary mb-4">
            Enable these to automatically apply hyper-realistic details. You'll be prompted to apply them to your current look.
        </p>
        <div className="flex flex-col gap-3">
             <label className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'cursor-pointer bg-surface'}`}>
                <div>
                    <span className="text-sm font-semibold text-text-primary">Fabric Realism</span>
                    <p className="text-xs text-text-secondary">Simulates texture, wrinkles, and lighting.</p>
                </div>
                 <input type="checkbox" className="toggle-checkbox" disabled={disabled || isLoading} checked={isFabricRealismActive} onChange={onToggleFabricRealism} />
            </label>
             <label className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'cursor-pointer bg-surface'}`}>
                 <div>
                    <span className="text-sm font-semibold text-text-primary">Humanize Model</span>
                    <p className="text-xs text-text-secondary">Adds realistic skin texture and details.</p>
                </div>
                 <input type="checkbox" className="toggle-checkbox" disabled={disabled || isLoading} checked={isHumanizeModelActive} onChange={onToggleHumanizeModel} />
            </label>
        </div>
    </div>
  );
};

export default React.memo(FinalDetailsPanel);