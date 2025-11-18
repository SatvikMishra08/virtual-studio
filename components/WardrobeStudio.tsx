/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WardrobeItem, Product, Collection, Gender, GarmentCategory, FlatLayProduct, FeatureSpotlight, CampaignMedia } from '../types';
import type { AppAction } from '../state/appReducer';
import { CloudUploadIcon, PencilIcon, Trash2Icon, HangerIcon, DownloadIcon, PlusIcon, FolderIcon, MoreVerticalIcon, CheckCircle2Icon, FileUpIcon } from './icons';
import FilterBar from './FilterBar';

interface WardrobeStudioProps {
    wardrobe: WardrobeItem[];
    products: Product[];
    collections: Collection[];
    flatLayLibrary: FlatLayProduct[];
    featureSpotlightLibrary: { [garmentId: string]: FeatureSpotlight[] };
    campaignMediaHistory: CampaignMedia[];
    activeWardrobeItemId: string | null;
    dispatch: React.Dispatch<AppAction>;
    onDownloadImage: (url: string, filename: string) => void;
}

const GENDERS: readonly (Gender | 'All')[] = ['All', 'Unisex', 'Male', 'Female'];
const CATEGORIES: readonly (GarmentCategory | 'All')[] = ['All', 'Top', 'Bottom', 'Outerwear', 'Full-Body', 'Accessory', 'Footwear'];

// --- My Wardrobe View ---

const WardrobeItemCard: React.FC<{
    item: WardrobeItem,
    onSelect: () => void,
    onEdit: () => void,
    onDelete: () => void,
    onDownload: () => void,
}> = ({ item, onSelect, onEdit, onDelete, onDownload }) => {
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

    const handleDeleteClick = (e: React.MouseEvent) => {
        e.stopPropagation(); // Prevent onSelect from firing
        setIsConfirmingDelete(true);
    };
    
    const handleConfirmDelete = (e: React.MouseEvent) => {
        e.stopPropagation();
        onDelete();
        setIsConfirmingDelete(false);
    }
    
    const handleCancelDelete = (e: React.MouseEvent) => {
        e.stopPropagation();
        setIsConfirmingDelete(false);
    }

    return (
        <div>
            <div className="relative group aspect-square">
                <button
                    onClick={onSelect}
                    className="aspect-square border-2 rounded-lg overflow-hidden transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent w-full border-borderLight hover:border-gray-400"
                >
                    <img src={item.variants[0].views.front} alt={item.name} className="w-full h-full object-cover bg-gray-100" />
                </button>
                <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                    <button onClick={(e) => { e.stopPropagation(); onDownload(); }} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent" title="Download Source Image">
                        <DownloadIcon className="w-3 h-3" />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onEdit(); }} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent" title="Edit Garment">
                        <PencilIcon className="w-3 h-3" />
                    </button>
                    <button onClick={handleDeleteClick} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-destructive" title="Delete Garment">
                        <Trash2Icon className="w-3 h-3" />
                    </button>
                </div>
                <AnimatePresence>
                    {isConfirmingDelete && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-lg flex flex-col items-center justify-center p-2 z-20"
                        >
                            <p className="text-xs font-semibold text-center text-text-primary">Delete item?</p>
                            <div className="flex gap-2 mt-2">
                                <button onClick={handleConfirmDelete} className="text-xs font-bold text-white bg-destructive px-3 py-1 rounded-md hover:bg-destructive/80">Yes</button>
                                <button onClick={handleCancelDelete} className="text-xs font-semibold text-textSecondary hover:underline">No</button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
            <p className="text-xs font-semibold text-textPrimary text-left truncate mt-1" title={item.name}>{item.name}</p>
        </div>
    );
};

const MyWardrobeView: React.FC<Pick<WardrobeStudioProps, 'wardrobe' | 'dispatch' | 'onDownloadImage'>> = ({ wardrobe, dispatch, onDownloadImage }) => {
    const [searchText, setSearchText] = useState('');
    const [genderFilter, setGenderFilter] = useState<Gender | 'All'>('All');
    const [categoryFilter, setCategoryFilter] = useState<GarmentCategory | 'All'>('All');

    const handleClearFilters = () => {
        setSearchText('');
        setGenderFilter('All');
        setCategoryFilter('All');
    };

    const handleDeleteGarment = (garmentId: string) => {
        dispatch({ type: 'DELETE_GARMENT', payload: { garmentId } });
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
        <div className="h-full flex flex-col">
            <div className="flex-shrink-0 p-4 border-b border-borderLight">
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
            </div>
            <div className="flex-grow p-4 overflow-y-auto">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-6">
                    {filteredWardrobe.map((item) => (
                        <WardrobeItemCard
                            key={item.id}
                            item={item}
                            onSelect={() => dispatch({ type: 'SET_ACTIVE_WARDROBE_ITEM', payload: item.id })}
                            onEdit={() => dispatch({ type: 'EDIT_GARMENT', payload: item.id })}
                            onDelete={() => handleDeleteGarment(item.id)}
                            onDownload={() => onDownloadImage(item.variants[0].views.front, `${item.name}.png`)}
                        />
                    ))}
                </div>
                {filteredWardrobe.length === 0 && (
                    <div className="text-center py-10 text-textSecondary">
                        <p>No garments found.</p>
                        {searchText === '' && genderFilter === 'All' && categoryFilter === 'All' && (
                             <p className="text-xs mt-1">Click "Add New" to get started.</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};


// --- Main Studio Component ---

const WardrobeStudio: React.FC<WardrobeStudioProps> = (props) => {
    const { dispatch } = props;

    return (
        <div className="h-full flex flex-col bg-background">
            <div className="flex-shrink-0 p-4 border-b border-borderLight flex items-center justify-between gap-2">
                <h2 className="text-2xl font-serif tracking-wider text-textPrimary">My Wardrobe</h2>
                <div className="flex items-center gap-2">
                     <button
                        onClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'bulkImport', isOpen: true } })}
                        className="flex items-center gap-2 text-sm font-semibold p-2.5 bg-slate-100 text-textPrimary rounded-lg hover:bg-slate-200 border"
                    >
                        <FileUpIcon className="w-4 h-4"/> Bulk Import
                    </button>
                    <button
                        onClick={() => dispatch({ type: 'TOGGLE_MODAL', payload: { modal: 'addGarment', isOpen: true } })}
                        className="flex items-center gap-2 text-sm font-semibold p-2.5 bg-accent text-white rounded-lg hover:bg-accentHover"
                    >
                        <CloudUploadIcon className="w-4 h-4" /> Add New
                    </button>
                </div>
            </div>
            <div className="flex-grow min-h-0">
                <MyWardrobeView {...props} />
            </div>
        </div>
    );
};

export default WardrobeStudio;