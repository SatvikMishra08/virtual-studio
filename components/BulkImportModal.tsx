/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useReducer, useRef } from 'react';
import { AnimatePresence, motion, Reorder } from 'framer-motion';
import { WardrobeItem, UserDefinedProperty, GarmentVariant, MaterialBlendComponent, SizeMeasurement, DesignApplication, Fit, Gender, GarmentCategory } from '../types';
import { XIcon, FileUpIcon, SparklesIcon, ArrowRightIcon, PlusIcon, Trash2Icon, GripVerticalIcon, CameraIcon } from './icons';
import { analyzeGarmentDescription, segmentGarment, analyzeSizeChartImage, generateImageLabel } from '../services/geminiService';
import Spinner from './Spinner';
import CustomSelect from './ui/CustomSelect';
import Accordion from './Accordion';
import { getFriendlyErrorMessage } from '../lib/utils';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (items: WardrobeItem[]) => void;
  userDefinedProperties: UserDefinedProperty[];
}

// --- Local State and Reducer for managing bulk products ---

type BulkVariation = {
    id: string;
    colorName: string;
    imageFile?: File;
    imageUrl?: string;
    isSegmenting?: boolean;
};

type BulkReferenceImage = {
    id: string;
    label: string;
    imageUrl?: string;
    isProcessing?: boolean;
};

type BulkProduct = {
    id: string;
    name: string;
    description: string;
    variations: BulkVariation[];
    referenceImages: BulkReferenceImage[];
    sizeChartUrl?: string;
    isAnalyzingChart?: boolean;
    analyzedData: Partial<WardrobeItem>;
};

type BulkState = {
    products: BulkProduct[];
    isLoading: boolean;
    error: string | null;
};

type BulkAction =
  | { type: 'ADD_PRODUCT' }
  | { type: 'REMOVE_PRODUCT'; payload: { productId: string } }
  | { type: 'UPDATE_PRODUCT'; payload: { productId: string; updates: Partial<BulkProduct> } }
  | { type: 'ADD_VARIATION'; payload: { productId: string } }
  | { type: 'REMOVE_VARIATION'; payload: { productId: string; variationId: string } }
  | { type: 'UPDATE_VARIATION'; payload: { productId: string; variationId: string; updates: Partial<BulkVariation> } }
  | { type: 'ADD_REFERENCE_IMAGE'; payload: { productId: string; image: BulkReferenceImage } }
  | { type: 'REMOVE_REFERENCE_IMAGE'; payload: { productId: string; imageId: string } }
  | { type: 'UPDATE_REFERENCE_IMAGE'; payload: { productId: string; imageId: string; updates: Partial<BulkReferenceImage> } }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null };

const bulkReducer = (state: BulkState, action: BulkAction): BulkState => {
    switch (action.type) {
        case 'ADD_PRODUCT':
            const newProductId = `prod-${Date.now()}`;
            return {
                ...state,
                products: [...state.products, {
                    id: newProductId,
                    name: `New Product ${state.products.length + 1}`,
                    description: '',
                    variations: [{ id: `var-${Date.now()}`, colorName: 'Default', isSegmenting: false }],
                    referenceImages: [],
                    analyzedData: {},
                }],
            };
        case 'REMOVE_PRODUCT':
            return { ...state, products: state.products.filter(p => p.id !== action.payload.productId) };
        case 'UPDATE_PRODUCT':
            return { ...state, products: state.products.map(p => p.id === action.payload.productId ? { ...p, ...action.payload.updates } : p) };
        case 'ADD_VARIATION':
            return {
                ...state,
                products: state.products.map(p => p.id === action.payload.productId ? { ...p, variations: [...p.variations, { id: `var-${Date.now()}`, colorName: `Color ${p.variations.length + 1}` }] } : p),
            };
        case 'REMOVE_VARIATION':
            return {
                ...state,
                products: state.products.map(p => p.id === action.payload.productId ? { ...p, variations: p.variations.filter(v => v.id !== action.payload.variationId) } : p),
            };
        case 'UPDATE_VARIATION':
            return {
                ...state,
                products: state.products.map(p => p.id === action.payload.productId ? { ...p, variations: p.variations.map(v => v.id === action.payload.variationId ? { ...v, ...action.payload.updates } : v) } : p),
            };
        case 'ADD_REFERENCE_IMAGE':
            return { ...state, products: state.products.map(p => p.id === action.payload.productId ? { ...p, referenceImages: [...p.referenceImages, action.payload.image] } : p) };
        case 'REMOVE_REFERENCE_IMAGE':
            return { ...state, products: state.products.map(p => p.id === action.payload.productId ? { ...p, referenceImages: p.referenceImages.filter(img => img.id !== action.payload.imageId) } : p) };
        case 'UPDATE_REFERENCE_IMAGE':
            return { ...state, products: state.products.map(p => p.id === action.payload.productId ? { ...p, referenceImages: p.referenceImages.map(img => img.id === action.payload.imageId ? { ...img, ...action.payload.updates } : img) } : p) };
        case 'SET_LOADING':
            return { ...state, isLoading: action.payload };
        case 'SET_ERROR':
            return { ...state, error: action.payload };
        default:
            return state;
    }
};

// --- Sub-components for each section ---

const VariationsEditor: React.FC<{ product: BulkProduct, dispatch: React.Dispatch<BulkAction> }> = ({ product, dispatch }) => {
    
    const handleImageUpload = async (variationId: string, file: File) => {
        dispatch({ type: 'UPDATE_VARIATION', payload: { productId: product.id, variationId, updates: { isSegmenting: true } } });
        try {
            const imageUrl = await segmentGarment(file);
            dispatch({ type: 'UPDATE_VARIATION', payload: { productId: product.id, variationId, updates: { imageUrl, isSegmenting: false } } });
        } catch (err) {
            alert(getFriendlyErrorMessage(err, `Failed to process image for ${product.name}.`));
            dispatch({ type: 'UPDATE_VARIATION', payload: { productId: product.id, variationId, updates: { isSegmenting: false } } });
        }
    };

    return (
        <div className="space-y-3">
             <h4 className="text-sm font-semibold text-text-primary">Color Variations & Images</h4>
             {product.variations.map(variation => (
                <div key={variation.id} className="flex items-center gap-3 p-2 bg-slate-50 rounded-md border">
                    <label className="w-16 h-16 flex-shrink-0 bg-slate-100 rounded-md border-2 border-dashed flex items-center justify-center cursor-pointer hover:border-accent">
                         {variation.isSegmenting ? <Spinner/> : variation.imageUrl ? <img src={variation.imageUrl} className="w-full h-full object-contain"/> : <CameraIcon className="w-6 h-6 text-slate-400"/>}
                         <input type="file" className="hidden" accept="image/*" onChange={e => e.target.files?.[0] && handleImageUpload(variation.id, e.target.files[0])}/>
                    </label>
                    <input type="text" value={variation.colorName} onChange={e => dispatch({ type: 'UPDATE_VARIATION', payload: { productId: product.id, variationId: variation.id, updates: { colorName: e.target.value } } })} placeholder="Color Name" className="w-full px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm"/>
                    <button onClick={() => dispatch({ type: 'REMOVE_VARIATION', payload: { productId: product.id, variationId: variation.id }})} disabled={product.variations.length <= 1} className="p-2 text-text-secondary hover:text-destructive disabled:opacity-30">
                        <Trash2Icon className="w-4 h-4"/>
                    </button>
                </div>
             ))}
             <button onClick={() => dispatch({ type: 'ADD_VARIATION', payload: { productId: product.id } })} className="flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accentHover p-1">
                <PlusIcon className="w-4 h-4"/> Add Variation
             </button>
        </div>
    );
};

const DescriptionEditor: React.FC<{ product: BulkProduct, dispatch: React.Dispatch<BulkAction>, userDefinedProperties: UserDefinedProperty[] }> = ({ product, dispatch, userDefinedProperties }) => {
    const [isAnalyzing, setIsAnalyzing] = useState(false);

    const handleAnalyze = async () => {
        if (!product.description.trim()) return;
        setIsAnalyzing(true);
        try {
            const analyzedData = await analyzeGarmentDescription(product.description, userDefinedProperties);
            // Merge new data with existing, new data takes precedence
            const mergedData = { ...product.analyzedData, ...analyzedData };
            dispatch({ type: 'UPDATE_PRODUCT', payload: { productId: product.id, updates: { analyzedData: mergedData, name: mergedData.name || product.name } } });
        } catch (err) {
            alert(getFriendlyErrorMessage(err, "Failed to analyze description."));
        } finally {
            setIsAnalyzing(false);
        }
    };
    
    const analyzed = product.analyzedData;

    return (
        <div className="space-y-3">
             <h4 className="text-sm font-semibold text-text-primary">Product Description</h4>
             <textarea value={product.description} onChange={e => dispatch({type: 'UPDATE_PRODUCT', payload: { productId: product.id, updates: { description: e.target.value }}})} placeholder="Paste product details here..." className="w-full h-24 p-2 border rounded-md text-sm font-mono resize-none bg-slate-50"/>
             <button onClick={handleAnalyze} disabled={isAnalyzing || !product.description.trim()} className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-2 bg-accent/10 text-accent rounded-lg hover:bg-accent/20 disabled:opacity-50">
                {isAnalyzing ? <Spinner/> : <SparklesIcon className="w-4 h-4"/>} Analyze with AI
             </button>
             {Object.keys(analyzed).length > 0 && (
                <div className="text-xs p-2 bg-slate-50 border rounded-md space-y-1">
                    {analyzed.gender && <p><strong>Gender:</strong> {analyzed.gender}</p>}
                    {analyzed.category && <p><strong>Category:</strong> {analyzed.category}</p>}
                    {analyzed.fit && <p><strong>Fit:</strong> {analyzed.fit}</p>}
                    {analyzed.gsm && <p><strong>GSM:</strong> {analyzed.gsm}</p>}
                    {analyzed.materialBlend && <p><strong>Blend:</strong> {analyzed.materialBlend.map(m => `${m.percentage}% ${m.material}`).join(', ')}</p>}
                </div>
             )}
        </div>
    );
};

const SizeChartEditor: React.FC<{ product: BulkProduct, dispatch: React.Dispatch<BulkAction> }> = ({ product, dispatch }) => {
    
    const handleUpload = async (file: File) => {
        dispatch({ type: 'UPDATE_PRODUCT', payload: { productId: product.id, updates: { isAnalyzingChart: true } } });
        try {
            const measurements = await analyzeSizeChartImage(file);
            const sizeData = measurements.map(m => ({...m, id: `m-${Date.now()}-${Math.random()}`}));
            dispatch({ type: 'UPDATE_PRODUCT', payload: { productId: product.id, updates: { analyzedData: { ...product.analyzedData, measurements: sizeData }, isAnalyzingChart: false } } });
        } catch(err) {
            alert(getFriendlyErrorMessage(err, "Could not read size chart."));
            dispatch({ type: 'UPDATE_PRODUCT', payload: { productId: product.id, updates: { isAnalyzingChart: false } } });
        }
    };
    
    return (
         <div className="space-y-3">
             <h4 className="text-sm font-semibold text-text-primary">Size Chart</h4>
             <label className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-2.5 bg-slate-100 rounded-lg hover:bg-slate-200 border border-border/60 transition-colors cursor-pointer">
                {product.isAnalyzingChart ? <Spinner/> : <FileUpIcon className="w-4 h-4"/>}
                {product.analyzedData.measurements?.length ? `${product.analyzedData.measurements.length} sizes found` : "Upload & Analyze Size Chart"}
                <input type="file" className="hidden" accept="image/*" onChange={e => e.target.files?.[0] && handleUpload(e.target.files[0])}/>
             </label>
        </div>
    );
};

const ReferenceImagesEditor: React.FC<{ product: BulkProduct, dispatch: React.Dispatch<BulkAction> }> = ({ product, dispatch }) => {

    const handleUpload = async (file: File) => {
        const newImageId = `ref-${Date.now()}`;
        const newImage: BulkReferenceImage = { id: newImageId, label: 'Processing...', isProcessing: true };
        dispatch({ type: 'ADD_REFERENCE_IMAGE', payload: { productId: product.id, image: newImage } });

        try {
            const imageUrl = await segmentGarment(file);
            dispatch({ type: 'UPDATE_REFERENCE_IMAGE', payload: { productId: product.id, imageId: newImageId, updates: { imageUrl, isProcessing: false, label: 'Labeling...' } } });
            
            const label = await generateImageLabel(imageUrl);
            dispatch({ type: 'UPDATE_REFERENCE_IMAGE', payload: { productId: product.id, imageId: newImageId, updates: { label } } });

        } catch (err) {
             alert(getFriendlyErrorMessage(err, "Failed to process reference image."));
             dispatch({ type: 'REMOVE_REFERENCE_IMAGE', payload: { productId: product.id, imageId: newImageId } });
        }
    };

    return (
        <div className="space-y-3">
             <h4 className="text-sm font-semibold text-text-primary">Reference Images (for AI Context)</h4>
             <div className="grid grid-cols-4 gap-2">
                {product.referenceImages.map(img => (
                    <div key={img.id} className="relative group aspect-square bg-slate-100 rounded-md border">
                        {img.isProcessing && <div className="absolute inset-0 flex items-center justify-center"><Spinner/></div>}
                        {img.imageUrl && <img src={img.imageUrl} alt={img.label} className="w-full h-full object-contain"/>}
                        <p className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[10px] p-1 truncate">{img.label}</p>
                        <button onClick={() => dispatch({type: 'REMOVE_REFERENCE_IMAGE', payload: { productId: product.id, imageId: img.id }})} className="absolute -top-1 -right-1 bg-red-500 text-white p-0.5 rounded-full opacity-0 group-hover:opacity-100">
                            <XIcon className="w-3 h-3"/>
                        </button>
                    </div>
                ))}
                 <label className="aspect-square border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-textSecondary cursor-pointer hover:border-accent">
                    <PlusIcon className="w-5 h-5"/>
                    <input type="file" className="hidden" accept="image/*" onChange={e => e.target.files?.[0] && handleUpload(e.target.files[0])}/>
                </label>
             </div>
        </div>
    );
};


// --- Main Modal Component ---

const BulkImportModal: React.FC<BulkImportModalProps> = ({ isOpen, onClose, onImport, userDefinedProperties }) => {
    const [state, dispatch] = useReducer(bulkReducer, { products: [], isLoading: false, error: null });

    const handleClose = () => {
        dispatch({ type: 'ADD_PRODUCT' }); // Reset state
        onClose();
    };

    const handleFinalImport = () => {
        dispatch({ type: 'SET_LOADING', payload: true });
        
        const finalItems: WardrobeItem[] = state.products.map(p => {
            const { analyzedData, variations, referenceImages, name } = p;
            
            const finalVariations: GarmentVariant[] = variations
                .filter(v => v.imageUrl)
                .map(v => ({
                    id: v.id,
                    colorName: v.colorName,
                    views: { front: v.imageUrl! },
                }));

            const otherViews = referenceImages
                .filter(ref => ref.imageUrl)
                .map(ref => ({
                    id: ref.id,
                    label: ref.label,
                    imageUrl: ref.imageUrl!,
                }));
            
            return {
                id: `bulk-${Date.now()}-${Math.random()}`,
                name: name,
                description: p.description,
                gender: analyzedData.gender || 'Unisex',
                category: analyzedData.category || 'Top',
                garmentType: analyzedData.garmentType,
                variants: finalVariations,
                additionalViews: otherViews,
                materialBlend: analyzedData.materialBlend || [{ material: 'Cotton', percentage: 100 }],
                measurements: analyzedData.measurements,
                gsm: analyzedData.gsm,
                fit: analyzedData.fit,
                designApplication: analyzedData.designApplication,
                weave_type: analyzedData.weave_type,
                manufacturing_finish: analyzedData.manufacturing_finish,
                construction_details: analyzedData.construction_details,
            };
        }).filter(item => item.variants.length > 0); // Only import items that have a processed image

        onImport(finalItems);
        dispatch({ type: 'SET_LOADING', payload: false });
        handleClose();
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={handleClose}
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.95, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.95, y: 20 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative bg-background rounded-2xl w-full max-w-3xl h-[90vh] flex flex-col shadow-xl"
                        role="dialog"
                    >
                        <div className="flex-shrink-0 flex items-center justify-between p-4 border-b">
                            <h2 className="text-2xl font-serif tracking-wider text-textPrimary flex items-center gap-2">
                                <FileUpIcon className="w-5 h-5"/> Bulk Import Studio
                            </h2>
                            <button onClick={handleClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100"><XIcon className="w-6 h-6" /></button>
                        </div>

                        <div className="flex-grow p-4 overflow-y-auto space-y-4">
                            {state.products.length === 0 && (
                                <div className="text-center text-text-secondary py-16">
                                    <p>Click "Add Product" to get started.</p>
                                </div>
                            )}
                            {state.products.map(product => (
                                <Accordion 
                                    key={product.id} 
                                    title={
                                        <input type="text" value={product.name} onChange={e => dispatch({type: 'UPDATE_PRODUCT', payload: { productId: product.id, updates: { name: e.target.value }}})} onClick={e => e.stopPropagation()} className="font-semibold bg-transparent outline-none ring-0 w-full" />
                                    }
                                    actions={<button onClick={() => dispatch({ type: 'REMOVE_PRODUCT', payload: { productId: product.id } })} className="p-1.5 text-text-secondary hover:text-destructive"><Trash2Icon className="w-4 h-4"/></button>}
                                >
                                    <div className="space-y-6">
                                        <VariationsEditor product={product} dispatch={dispatch}/>
                                        <DescriptionEditor product={product} dispatch={dispatch} userDefinedProperties={userDefinedProperties} />
                                        <SizeChartEditor product={product} dispatch={dispatch}/>
                                        <ReferenceImagesEditor product={product} dispatch={dispatch}/>
                                    </div>
                                </Accordion>
                            ))}
                        </div>
                        
                        <div className="flex-shrink-0 p-4 border-t flex justify-between items-center">
                             <button onClick={() => dispatch({ type: 'ADD_PRODUCT'})} className="flex items-center gap-2 text-sm font-semibold py-2.5 px-4 rounded-lg bg-slate-100 hover:bg-slate-200">
                                <PlusIcon className="w-4 h-4"/> Add Product to Import
                            </button>
                            <button onClick={handleFinalImport} disabled={state.isLoading || state.products.length === 0} className="flex items-center gap-2 text-base font-semibold py-2.5 px-6 rounded-lg bg-accent text-white hover:bg-accentHover disabled:bg-gray-400">
                                {state.isLoading ? <Spinner/> : `Import ${state.products.length} Products`}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default BulkImportModal;