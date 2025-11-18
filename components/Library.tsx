/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PanelLeftCloseIcon, CloudUploadIcon, PencilIcon } from './icons';
import { WardrobeItem, Gender, GarmentCategory } from '../types';

interface LibraryProps {
    children: React.ReactNode;
}

const Library: React.FC<LibraryProps> = ({ children }) => {
    const [isOpen, setIsOpen] = useState(true);

    if (!isOpen) {
        return (
             <button
                onClick={() => setIsOpen(true)}
                className="absolute top-4 left-4 z-30 bg-white/60 p-2 rounded-full backdrop-blur-sm shadow-md hover:bg-white transition-all"
                aria-label="Open Library"
              >
                <PanelLeftCloseIcon className="w-6 h-6 text-textPrimary -scale-x-100" />
            </button>
        );
    }

    return (
        <motion.aside
            className="w-80 flex-shrink-0 bg-white/50 border-r border-borderLight shadow-sm flex flex-col"
            initial={{ width: 0 }}
            animate={{ width: 320 }}
            exit={{ width: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 40 }}
        >
            <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-borderLight">
                <h2 className="text-xl font-serif tracking-wider text-textPrimary">Library</h2>
                <button onClick={() => setIsOpen(false)} className="p-1.5 text-textSecondary hover:text-textPrimary rounded-full hover:bg-gray-100">
                    <PanelLeftCloseIcon className="w-5 h-5"/>
                </button>
            </div>
            <div className="flex-grow p-4 overflow-y-auto">
                {children}
            </div>
        </motion.aside>
    );
};


const GENDERS: Gender[] = ['Unisex', 'Male', 'Female'];
const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Outerwear', 'Full-Body', 'Accessory', 'Footwear'];

interface ProductStudioContentProps {
    wardrobe: WardrobeItem[];
    activeGarmentId: string | null;
    onGarmentSelect: (garmentId: string | null) => void;
    onUploadClick: () => void;
    onEditClick: (garmentId: string) => void;
}

const ProductStudioContent: React.FC<ProductStudioContentProps> = ({ wardrobe, activeGarmentId, onGarmentSelect, onUploadClick, onEditClick }) => {
    const [genderFilter, setGenderFilter] = useState<Gender | 'All'>('All');
    const [categoryFilter, setCategoryFilter] = useState<GarmentCategory | 'All'>('All');
    
    const filteredWardrobe = useMemo(() => {
        return wardrobe.filter(item => {
            const genderMatch = genderFilter === 'All' || item.gender === genderFilter;
            const categoryMatch = categoryFilter === 'All' || item.category === categoryFilter;
            return genderMatch && categoryMatch;
        });
    }, [wardrobe, genderFilter, categoryFilter]);

    return (
        <div className="space-y-4">
             <div className="space-y-2 mb-3">
                <div>
                    <p className="text-xs font-semibold text-textSecondary mb-1.5">Gender</p>
                    <div className="flex gap-2 flex-wrap">
                        {(['All', ...GENDERS] as const).map(g => (
                            <button key={g} onClick={() => setGenderFilter(g)} className={`px-2 py-0.5 text-xs font-semibold border rounded-full transition-colors ${genderFilter === g ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}>
                                {g}
                            </button>
                        ))}
                    </div>
                </div>
                <div>
                    <p className="text-xs font-semibold text-textSecondary mb-1.5">Category</p>
                    <div className="flex gap-2 flex-wrap">
                        {(['All', ...CATEGORIES] as const).map(c => (
                            <button key={c} onClick={() => setCategoryFilter(c)} className={`px-2 py-0.5 text-xs font-semibold border rounded-full transition-colors ${categoryFilter === c ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}>
                                {c}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
             <div className="grid grid-cols-3 gap-3">
                {filteredWardrobe.map(item => {
                    const isActive = activeGarmentId === item.id;
                    return (
                         <div key={item.id} className="relative group aspect-square">
                            <button
                                onClick={() => onGarmentSelect(isActive ? null : item.id)}
                                className={`aspect-square border-2 rounded-lg overflow-hidden transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent w-full ${isActive ? 'border-accent' : 'border-borderLight hover:border-gray-400'}`}
                            >
                                <img src={item.variants[0].views.front} alt={item.name} className="w-full h-full object-cover" />
                            </button>
                            <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => onEditClick(item.id)} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent" title="Edit Garment">
                                    <PencilIcon className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    );
                })}
                <button 
                  onClick={onUploadClick}
                  className="relative aspect-square border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-textSecondary transition-colors hover:border-gray-400 hover:text-textPrimary cursor-pointer"
                >
                    <CloudUploadIcon className="w-6 h-6 mb-1"/>
                    <span className="text-xs text-center">Upload</span>
                </button>
            </div>
        </div>
    );
};

Library.ProductStudioContent = ProductStudioContent;

export default Library;