

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo } from 'react';
import type { WardrobeItem, GarmentVariant, Gender, GarmentCategory } from '../types';
import { CloudUploadIcon, CheckCircle2Icon, PencilIcon, DownloadIcon, RulerIcon } from './icons';
import { motion, AnimatePresence } from 'framer-motion';
import FilterBar from './FilterBar';

interface VariantSelectorProps {
    item: WardrobeItem;
    onSelect: (variantId: string) => void;
}

const containerVariants = {
    hidden: { opacity: 0, y: -10, height: 0 },
    visible: { opacity: 1, y: 0, height: 'auto', transition: { staggerChildren: 0.05 } }
};

const itemVariants = {
    hidden: { opacity: 0, x: -10 },
    visible: { opacity: 1, x: 0 }
};


const VariantSelector: React.FC<VariantSelectorProps> = ({ item, onSelect }) => {
    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="flex flex-col items-start gap-2 p-3 bg-gray-100 rounded-lg"
        >
            {item.variants.map(variant => (
                <motion.button
                    key={variant.id}
                    variants={itemVariants}
                    onClick={() => onSelect(variant.id)}
                    className="w-full flex items-center gap-2 text-left p-1.5 rounded-md hover:bg-gray-200"
                >
                    <img src={variant.views.front} alt={variant.colorName} className="w-8 h-8 object-cover rounded-sm flex-shrink-0" />
                    <span className="text-xs font-semibold text-textPrimary truncate">{variant.colorName}</span>
                </motion.button>
            ))}
        </motion.div>
    );
};

interface WardrobePanelProps {
  onGarmentSelect: (garmentId: string, variantId: string) => void;
  onUploadClick: () => void;
  onEditClick: (garmentId: string) => void;
  onOpenSizeGuide?: (item: WardrobeItem) => void;
  onDownload?: (url: string, filename: string) => void;
  wardrobe: WardrobeItem[];
  isLoading?: boolean;
  activeGarmentIds?: string[];
}

const GENDERS: readonly (Gender | 'All')[] = ['All', 'Unisex', 'Male', 'Female'];
const CATEGORIES: readonly (GarmentCategory | 'All')[] = ['All', 'Top', 'Bottom', 'Outerwear', 'Full-Body', 'Accessory', 'Footwear'];

const WardrobePanel: React.FC<WardrobePanelProps> = ({ onGarmentSelect, onUploadClick, onEditClick, onOpenSizeGuide, onDownload, wardrobe, isLoading, activeGarmentIds = [] }) => {
    const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
    const [searchText, setSearchText] = useState('');
    const [genderFilter, setGenderFilter] = useState<Gender | 'All'>('All');
    const [categoryFilter, setCategoryFilter] = useState<GarmentCategory | 'All'>('All');

    const handleGarmentClick = (item: WardrobeItem) => {
        if (isLoading || activeGarmentIds.includes(item.id)) return;

        if (item.variants.length === 1) {
            onGarmentSelect(item.id, item.variants[0].id);
        } else {
            setExpandedItemId(prev => (prev === item.id ? null : item.id));
        }
    };

    const handleClearFilters = () => {
        setSearchText('');
        setGenderFilter('All');
        setCategoryFilter('All');
    };

    const filteredWardrobe = useMemo(() => {
        const lowercasedSearch = searchText.toLowerCase();
        return wardrobe.filter(item => {
            const searchMatch = lowercasedSearch === '' || item.name.toLowerCase().includes(lowercasedSearch);
            const genderMatch = genderFilter === 'All' || item.gender === genderFilter;
            const categoryMatch = categoryFilter === 'All' || item.category === categoryFilter;
            return searchMatch && genderMatch && categoryMatch;
        });
    }, [wardrobe, searchText, genderFilter, categoryFilter]);

  return (
    <div className="space-y-4">
        <FilterBar
            searchText={searchText}
            onSearchChange={setSearchText}
            genderFilter={genderFilter}
            onGenderChange={setGenderFilter}
            categoryFilter={categoryFilter}
            onCategoryChange={setCategoryFilter}
            onClearAll={handleClearFilters}
            genderOptions={GENDERS}
            categoryOptions={CATEGORIES}
        />

        <div className="grid grid-cols-3 gap-3">
            {filteredWardrobe.map((item) => {
                const isActive = activeGarmentIds.includes(item.id);
                const showVariantIndicator = item.variants.length > 1;

                return (
                    <React.Fragment key={item.id}>
                        <div className="relative group aspect-square">
                            <button
                                onClick={() => handleGarmentClick(item)}
                                disabled={isLoading || isActive}
                                className="aspect-square border rounded-lg overflow-hidden transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent w-full disabled:opacity-60 disabled:cursor-not-allowed"
                                aria-label={`Select ${item.name}`}
                            >
                                <img src={item.variants[0].views.front} alt={item.name} className="w-full h-full object-cover" />
                                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <p className="text-white text-xs font-bold text-center p-1">{item.name}</p>
                                </div>
                                {showVariantIndicator && (
                                    <div className="absolute bottom-1 right-1 bg-black/50 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full backdrop-blur-sm">
                                        +{item.variants.length}
                                    </div>
                                )}
                                {isActive && (
                                    <div className="absolute inset-0 bg-accent/70 flex items-center justify-center">
                                        <CheckCircle2Icon className="w-8 h-8 text-white" />
                                    </div>
                                )}
                            </button>
                            <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => onEditClick(item.id)} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent" title="Edit Garment">
                                    <PencilIcon className="w-3 h-3" />
                                </button>
                                {onOpenSizeGuide && (
                                    <button onClick={() => onOpenSizeGuide(item)} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent" title="Fit & Size Analysis">
                                        <RulerIcon className="w-3 h-3" />
                                    </button>
                                )}
                                {onDownload && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onDownload(item.variants[0].views.front, `${item.name}.png`); }}
                                        className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent"
                                        title="Download Source Image"
                                    >
                                        <DownloadIcon className="w-3 h-3" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <AnimatePresence>
                            {expandedItemId === item.id && (
                                <motion.div className="col-span-3 -mt-2 z-10" layout>
                                    <VariantSelector
                                        item={item}
                                        onSelect={(variantId) => {
                                            onGarmentSelect(item.id, variantId);
                                            setExpandedItemId(null);
                                        }}
                                    />
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </React.Fragment>
                );
            })}
            <button 
              onClick={onUploadClick}
              disabled={isLoading}
              className={`relative aspect-square border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-textSecondary transition-colors ${isLoading ? 'cursor-not-allowed bg-gray-100' : 'hover:border-gray-400 hover:text-textPrimary cursor-pointer'}`}
              aria-label="Upload a new garment"
            >
                <CloudUploadIcon className="w-6 h-6 mb-1"/>
                <span className="text-xs text-center">Upload</span>
            </button>
        </div>
        {filteredWardrobe.length === 0 && wardrobe.length > 0 && (
            <p className="text-center text-sm text-textSecondary mt-4">No garments match the selected filters.</p>
        )}
    </div>
  );
};

export default WardrobePanel;