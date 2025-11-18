/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { XIcon, RulerIcon } from './icons';
import { ModelInfo } from '../types';
import Spinner from './Spinner';

interface MeasurementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  modelInfo: ModelInfo | null;
  onUpdateHeight: (newHeight: string) => void;
  onDeleteMeasurement: (measurementKey: string) => void;
  isLoading: boolean;
}

const MeasurementsModal: React.FC<MeasurementsModalProps> = ({ isOpen, onClose, modelInfo, onUpdateHeight, onDeleteMeasurement, isLoading }) => {
    const [editedHeight, setEditedHeight] = useState(modelInfo?.height || '');
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            setEditedHeight(modelInfo?.height || '');
        }
    }, [isOpen, modelInfo?.height]);
    
    const handleSave = () => {
        if (editedHeight.trim() && editedHeight.trim() !== modelInfo?.height) {
            onUpdateHeight(editedHeight);
        }
    };
    
    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
          handleSave();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setEditedHeight(modelInfo?.height || '');
          e.currentTarget.blur();
        }
    };
    
    const formatKey = (key: string) => {
        return key
            .replace(/([A-Z])/g, ' $1') // Add space before uppercase letters
            .replace(/^./, str => str.toUpperCase()); // Capitalize first letter
    };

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
                className="relative bg-white rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col shadow-xl text-textPrimary"
                role="dialog"
                aria-modal="true"
                aria-labelledby="measurements-title"
            >
                <div className="flex items-center justify-between p-4 border-b border-borderLight">
                <h2 id="measurements-title" className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                    <RulerIcon className="w-5 h-5" />
                    Model Measurements
                </h2>
                <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                    <XIcon className="w-6 h-6" />
                </button>
                </div>

                <div className="p-6 overflow-y-auto">
                    <div className="space-y-4">
                        <div className="relative">
                            <label htmlFor="height-edit" className="block text-sm font-semibold text-textPrimary mb-1">Height</label>
                            <input
                                ref={inputRef}
                                id="height-edit"
                                type="text"
                                value={editedHeight}
                                onChange={(e) => setEditedHeight(e.target.value)}
                                onBlur={handleSave}
                                onKeyDown={handleKeyDown}
                                disabled={isLoading}
                                placeholder="e.g., 5ft 10in or 178cm"
                                className="w-full px-3 py-2 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent disabled:bg-gray-100"
                            />
                             {isLoading && <div className="absolute right-3 top-1/2 mt-2.5"><Spinner className="w-5 h-5"/></div>}
                             <p className="text-xs text-textSecondary mt-1">Changing height will re-generate all measurements.</p>
                        </div>

                        <div className="border-t pt-4">
                             <h3 className="text-sm font-semibold text-textPrimary mb-2">AI-Generated Measurements</h3>
                            {modelInfo?.measurements ? (
                                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                    {Object.entries(modelInfo.measurements).map(([key, value]) => (
                                        <div key={key} className="flex justify-between items-center border-b pb-1 group">
                                            <span className="text-textSecondary">{formatKey(key)}:</span>
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium text-textPrimary">{value}</span>
                                                <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (window.confirm(`Are you sure you want to delete the '${formatKey(key)}' measurement? This may affect size recommendations and fit analysis.`)) {
                                                            onDeleteMeasurement(key);
                                                        }
                                                    }}
                                                    className="p-1 rounded-full text-textSecondary/50 hover:bg-red-100 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                                    title={`Delete ${formatKey(key)}`}
                                                >
                                                    <XIcon className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-sm text-textSecondary text-center py-4">No measurements generated. Please provide a height to generate measurements.</p>
                            )}
                        </div>
                    </div>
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

export default MeasurementsModal;