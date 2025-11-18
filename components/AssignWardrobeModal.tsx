/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WardrobeItem, ProductGarment, Gender, GarmentCategory, ModelInfo } from '../types';
import { XIcon, HangerIcon, CheckCircle2Icon, PlusIcon, RulerIcon } from './icons';
import { AppAction } from '../state/appReducer';

interface AssignWardrobeModalProps {
  isOpen: boolean;
  onClose: () => void;
  wardrobe: WardrobeItem[];
  onSave: (outfit: ProductGarment[]) => void;
  modelInfo: ModelInfo | null;
  dispatch: React.Dispatch<AppAction>;
}

const GENDERS: Gender[] = ['Unisex', 'Male', 'Female'];
const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Outerwear', 'Full-Body', 'Accessory', 'Footwear'];

const AssignWardrobeModal: React.FC<AssignWardrobeModalProps> = ({ isOpen, onClose, wardrobe, onSave, modelInfo, dispatch }) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [genderFilter, setGenderFilter] = useState<Gender | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<GarmentCategory | 'All'>('All');

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set());
      setGenderFilter('All');
      setCategoryFilter('All');
    }
  }, [isOpen]);

  const handleToggle = (itemId: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  const handleSave = () => {
    const selectedOutfit: ProductGarment[] = wardrobe
      .filter(item => selectedIds.has(item.id))
      .map(item => {
        const recommendedSize = modelInfo?.recommendedSizes ? modelInfo.recommendedSizes[item.id] : null;
        return {
            garmentId: item.id,
            variantId: item.variants[0].id, // Default to the first variant
            size: recommendedSize || item.measurements?.[0]?.sizeLabel || 'M',
        };
      });
    onSave(selectedOutfit);
    onClose();
  };
  
  const filteredWardrobe = useMemo(() => {
        return wardrobe.filter(item => {
            const genderMatch = genderFilter === 'All' || item.gender === genderFilter;
            const categoryMatch = categoryFilter === 'All' || item.category === categoryFilter;
            return genderMatch && categoryMatch;
        });
    }, [wardrobe, genderFilter, categoryFilter]);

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
            className="relative bg-white rounded-2xl w-full max-w-3xl max-h-[80vh] flex flex-col shadow-xl text-textPrimary"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-wardrobe-title"
          >
            <div className="flex items-center justify-between p-4 border-b border-borderLight">
              <h2 id="assign-wardrobe-title" className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                <HangerIcon className="w-5 h-5" />
                Assign Wardrobe
              </h2>
              <button onClick={onClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                <XIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
                <div className="space-y-3 mb-4 p-3 bg-gray-50 rounded-lg border border-borderLight">
                    <div>
                        <p className="text-xs font-semibold text-textSecondary mb-1.5">Gender</p>
                        <div className="flex gap-2 flex-wrap">
                            {(['All', ...GENDERS] as const).map(g => (
                                <button key={g} onClick={() => setGenderFilter(g)} className={`px-3 py-1 text-xs font-semibold border rounded-full transition-colors ${genderFilter === g ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}>
                                    {g}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-textSecondary mb-1.5">Category</p>
                        <div className="flex gap-2 flex-wrap">
                            {(['All', ...CATEGORIES] as const).map(c => (
                                <button key={c} onClick={() => setCategoryFilter(c)} className={`px-3 py-1 text-xs font-semibold border rounded-full transition-colors ${categoryFilter === c ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}>
                                    {c}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

              {filteredWardrobe.length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                  {filteredWardrobe.map(item => (
                    <div key={item.id} className="relative group">
                      <button
                        onClick={() => handleToggle(item.id)}
                        className="w-full aspect-square rounded-lg overflow-hidden border-2 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent"
                      >
                        <img src={item.variants[0].views.front} alt={item.name} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <p className="text-white text-xs font-bold text-center p-1">{item.name}</p>
                        </div>
                        {selectedIds.has(item.id) && (
                          <div className="absolute inset-0 bg-accent/70 flex items-center justify-center">
                            <CheckCircle2Icon className="w-8 h-8 text-white" />
                          </div>
                        )}
                      </button>
                      <button
                        onClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'sizeGuide', isOpen: true, item } })}
                        className="absolute top-1.5 right-1.5 p-1.5 bg-black/50 text-white rounded-full backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity hover:bg-accent"
                        title="Fit & Size Analysis"
                        disabled={!modelInfo}
                      >
                          <RulerIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 text-textSecondary">
                  <p>No garments match the selected filters.</p>
                </div>
              )}
            </div>

            <div className="flex-shrink-0 p-4 border-t border-borderLight flex justify-end bg-background/50">
              <button
                onClick={handleSave}
                className="w-full sm:w-auto flex items-center justify-center text-center bg-accent text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover active:scale-95 text-base"
              >
                <PlusIcon className="w-5 h-5 mr-2" />
                Save Outfit ({selectedIds.size})
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AssignWardrobeModal;