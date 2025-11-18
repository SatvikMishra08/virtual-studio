/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WardrobeItem, GarmentViews, GarmentView, MaterialName, Fit, DesignApplication, SizeMeasurement, Measurement, MaterialBlendComponent, IdentifiedItem, GarmentVariant, Gender, GarmentCategory, UserDefinedProperty, FitProfile, FabricPhysics } from '../types';
import { XIcon, CameraIcon, PlusIcon, ChevronDownIcon, PlusCircleIcon, MinusCircleIcon, SparklesIcon, Trash2Icon, PencilIcon, CheckCircle2Icon } from './icons';
import { segmentGarment, analyzeSizeChartImage, analyzeGarmentDescription, researchGarmentProperty, generateImageLabel, removeModelFromImage, suggestFitProfileFromData } from '../services/geminiService';
import Spinner from './Spinner';
import { getFriendlyErrorMessage, withRetry } from '../lib/utils';
import CustomSelect from './ui/CustomSelect';
import { AppAction } from '../state/appReducer';

interface AddGarmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: { item: WardrobeItem, groupWithId?: string }) => void;
  garmentToEdit?: WardrobeItem | null;
  userDefinedProperties: UserDefinedProperty[];
  wardrobe: WardrobeItem[];
  dispatch: React.Dispatch<AppAction>;
}

const MATERIALS: MaterialName[] = ['Cotton', 'Polyester', 'Spandex', 'Denim', 'Silk', 'Leather', 'Wool', 'Sheer', 'Other'];
const FITS: Fit[] = ['Slim', 'Regular', 'Loose', 'Oversized'];
const DESIGN_APPLICATIONS: DesignApplication[] = ['No Design', 'DTG', 'Vinyl', 'Embroidery', 'Screen Print', 'Puff Print'];
const VIEWS: GarmentView[] = ['front', 'back', 'left', 'right'];

const WEAVE_TYPES = ['Jersey', 'Twill', 'Pique', 'Slub', 'Rib-Knit', 'Fleece', 'French Terry'];
const MANUFACTURING_FINISHES = ['None', 'Garment-Dyed', 'Stonewashed', 'Brushed Fleece'];
const CONSTRUCTION_DETAILS = ['flatlock_seams', 'ribbed_cuffs', 'raw_hem', 'double_stitched_seams'];

const GENDERS: Gender[] = ['Unisex', 'Male', 'Female'];
const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Outerwear', 'Full-Body', 'Accessory', 'Footwear'];

// New Fit Profile Options
const FIT_PROFILE_STYLES = ['Standard', 'Shrunken', 'Cropped', 'Bodycon', 'Muscle Fit', 'Draped'];
const FIT_PROFILE_SILHOUETTES = ['A-Line', 'Tube', 'Tapered', 'Straight'];
const FIT_PROFILE_LENGTHS = ['Cropped', 'Waist-Length', 'Standard', 'Tunic'];
const FIT_PROFILE_TORSO_FITS = ['Snug', 'Fitted', 'Relaxed', 'Oversized'];
const FIT_PROFILE_SLEEVE_FITS = ['Cap', 'Fitted', 'Standard', 'Loose'];


const GARMENT_TYPES: { [key in GarmentCategory]?: string[] } = {
    'Top': ['Baby Tee', 'Blouse', 'Crop tank', 'Crop Top', 'Hoodie', 'Polo Shirt', 'Sports bra', 'Sweatshirt', 'T-Shirt', 'Tank Top', 'Tube Top'],
    'Bottom': ['Jeans', 'Sweatpants', 'Joggers', 'Trousers', 'Shorts', 'Skirt', 'Pencil Skirt', 'Leggings'],
    'Outerwear': ['Zipper Hoodie', 'Cropped Hoodie', 'Jacket', 'Coat', 'Gilet'],
    'Full-Body': ['A-line Dress', 'Bodycon Dress', 'Jumpsuit', 'Overalls'],
    'Accessory': ['Hat', 'Scarf', 'Belt', 'Socks'],
    'Footwear': ['Sneakers', 'Boots', 'Sandals'],
};

type LearningState = {
    status: 'idle' | 'analyzing' | 'learning' | 'presenting' | 'error';
    unknownTerm: { property: keyof WardrobeItem; value: string } | null;
    learnedData: any | null;
    originalAnalysis: Partial<WardrobeItem> | null;
    error?: string;
};

type PendingFileTask = 
    | { type: 'segment'; file: File; variantId: string; view: GarmentView }
    | { type: 'label_and_segment_additional'; file: File; viewId: string };


const AnalysisReviewPanel: React.FC<{
    result: Partial<WardrobeItem>;
    onApply: (data: Partial<WardrobeItem>) => void;
    onDiscard: () => void;
}> = ({ result, onApply, onDiscard }) => {

    const renderValue = (value: any) => {
        if (value === undefined || value === null) return <span className="text-textSecondary italic">Not Found</span>;
        if (Array.isArray(value)) {
            if (typeof value[0] === 'object' && value[0].material) { // Material Blend
                return value.map((v: MaterialBlendComponent) => `${v.percentage}% ${v.material}`).join(', ');
            }
            return value.join(', ');
        }
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value);
    };

    const fields: { key: keyof WardrobeItem; label: string }[] = [
        { key: 'name', label: 'Style Name' },
        { key: 'description', label: 'Description' },
        { key: 'gender', label: 'Gender' },
        { key: 'category', label: 'Category' },
        { key: 'garmentType', label: 'Garment Type' },
        { key: 'materialBlend', label: 'Material Blend' },
        { key: 'gsm', label: 'Fabric Weight (GSM)' },
        { key: 'fit', label: 'Fit' },
        { key: 'designApplication', label: 'Design Application' },
        { key: 'weave_type', label: 'Weave Type' },
        { key: 'manufacturing_finish', label: 'Manufacturing Finish' },
        { key: 'construction_details', label: 'Construction Details' },
    ];

    return (
        <div className="absolute inset-0 bg-white/80 backdrop-blur-md z-20 flex items-center justify-center p-4">
            <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white rounded-xl shadow-2xl w-full max-w-md border border-borderLight flex flex-col"
            >
                <div className="p-4 border-b">
                    <h3 className="text-lg font-serif tracking-wide text-textPrimary flex items-center gap-2"><SparklesIcon className="w-5 h-5 text-accent" /> AI Analysis Results</h3>
                    <p className="text-xs text-textSecondary">Review the information found by the AI before applying it to the form.</p>
                </div>
                <div className="p-4 space-y-2 overflow-y-auto max-h-80">
                    {fields.map(({ key, label }) => {
                        const value = result[key];
                        const found = value !== undefined && value !== null && (!Array.isArray(value) || value.length > 0) && value !== '';
                        return (
                             <div key={key} className="flex items-start justify-between text-sm py-1 border-b border-borderLight/50">
                                <span className="font-semibold text-textPrimary">{label}</span>
                                <div className="flex items-center gap-2 text-right">
                                    <span className="truncate max-w-48" title={renderValue(value)}>{renderValue(value)}</span>
                                    {found ? <CheckCircle2Icon className="w-4 h-4 text-green-500 flex-shrink-0" /> : <div className="w-4 h-4 flex-shrink-0" />}
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="p-4 flex gap-3 bg-gray-50/70 rounded-b-xl">
                    <button onClick={onDiscard} className="flex-1 text-sm font-semibold py-2 px-4 rounded-lg bg-gray-200 hover:bg-gray-300">Discard</button>
                    <button onClick={() => onApply(result)} className="flex-1 text-sm font-semibold py-2 px-4 rounded-lg bg-accent text-white hover:bg-accentHover">Apply to Form</button>
                </div>
            </motion.div>
        </div>
    );
};


const AddGarmentModal: React.FC<AddGarmentModalProps> = ({ isOpen, onClose, onSave, garmentToEdit, userDefinedProperties, wardrobe, dispatch }) => {
  const isEditMode = !!garmentToEdit;
  
  // Style-level state
  const [garmentName, setGarmentName] = useState('');
  const [description, setDescription] = useState('');
  const [gender, setGender] = useState<Gender>('Unisex');
  const [category, setCategory] = useState<GarmentCategory>('Top');
  const [garmentType, setGarmentType] = useState<string>('');
  const [materialBlend, setMaterialBlend] = useState<MaterialBlendComponent[]>([{ material: 'Cotton', percentage: 100 }]);
  const [error, setError] = useState<string | null>(null);

  // Variant-level state
  const [variants, setVariants] = useState<GarmentVariant[]>([{ id: `variant-${Date.now()}`, colorName: '', views: { front: '' } }]);
  const [additionalViews, setAdditionalViews] = useState<{ id: string; label: string; imageUrl: string; isLabelGenerating?: boolean; }[]>([]);
  
  // Advanced fields
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [gsm, setGsm] = useState<number | ''>('');
  const [fit, setFit] = useState<string>('Regular');
  const [fitProfile, setFitProfile] = useState<FitProfile>({});
  const [fabricPhysics, setFabricPhysics] = useState<FabricPhysics | null>(null);
  const [designApplication, setDesignApplication] = useState<string>('No Design');
  const [measurements, setMeasurements] = useState<SizeMeasurement[]>([]);
  const [isAnalyzingChart, setIsAnalyzingChart] = useState(false);
  const [weaveType, setWeaveType] = useState<string>('Jersey');
  const [manufacturingFinish, setManufacturingFinish] = useState<string>('None');
  const [constructionDetails, setConstructionDetails] = useState<Set<string>>(new Set());

  // AI Description Parser & Learning state
  const [isPastingDescription, setIsPastingDescription] = useState(false);
  const [pastedDescription, setPastedDescription] = useState('');
  const [analysisResult, setAnalysisResult] = useState<Partial<WardrobeItem> | null>(null);
  const [learningState, setLearningState] = useState<LearningState>({ status: 'idle', unknownTerm: null, learnedData: null, originalAnalysis: null });
  const [isSuggestingFit, setIsSuggestingFit] = useState(false);
  
  // Batch processing on save
  const [pendingFiles, setPendingFiles] = useState<PendingFileTask[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState({ current: 0, total: 0, message: '' });

  // Style Grouping
  const [groupWithId, setGroupWithId] = useState<string>('none');

  // Model Remover State
  const [processingModelRemoval, setProcessingModelRemoval] = useState<string | null>(null); // holds variantId:view string
  const [processingAdditionalModelRemoval, setProcessingAdditionalModelRemoval] = useState<string | null>(null); // holds viewId


  const sizeChartInputRef = useRef<HTMLInputElement>(null);
  const additionalViewInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const totalPercentage = useMemo(() => materialBlend.reduce((sum, item) => sum + (item.percentage || 0), 0), [materialBlend]);

  // Cleanup blob URLs on unmount or when variants change to prevent memory leaks
  useEffect(() => {
    const allBlobUrls: string[] = [];
    variants.forEach(variant => {
        Object.values(variant.views).forEach(url => {
            if (typeof url === 'string' && url.startsWith('blob:')) allBlobUrls.push(url);
        });
    });
    additionalViews.forEach(av => {
        if (av.imageUrl && av.imageUrl.startsWith('blob:')) allBlobUrls.push(av.imageUrl);
    });

    return () => {
        allBlobUrls.forEach(url => URL.revokeObjectURL(url));
    }
  }, [variants, additionalViews]);

  const handleFitProfileChange = (field: keyof FitProfile, value: string) => {
    setFitProfile(prev => ({...prev, [field]: value === 'none' ? undefined : value }));
  };

  const handleSuggestFitProfileFromData = async (e: React.MouseEvent) => {
    e.preventDefault();
    setError(null);
    setIsSuggestingFit(true);
    
    try {
        const garmentDataForAnalysis: Partial<WardrobeItem> = {
            name: garmentName,
            description: description,
            gender: gender,
            category: category,
            garmentType: garmentType,
            materialBlend: materialBlend,
            gsm: gsm === '' ? undefined : Number(gsm),
            fit: fit,
            measurements: measurements,
            weave_type: weaveType,
            manufacturing_finish: manufacturingFinish,
            construction_details: Array.from(constructionDetails),
        };
        
        const suggestedProfile = await suggestFitProfileFromData(garmentDataForAnalysis);
        
        setFitProfile(prev => ({
            style: suggestedProfile.style || prev.style,
            silhouette: suggestedProfile.silhouette || prev.silhouette,
            length: suggestedProfile.length || prev.length,
            torsoFit: suggestedProfile.torsoFit || prev.torsoFit,
            sleeveFit: suggestedProfile.sleeveFit || prev.sleeveFit,
        }));
        
    } catch (err) {
        setError(getFriendlyErrorMessage(err, "Failed to suggest a fit profile."));
    } finally {
        setIsSuggestingFit(false);
    }
};

  const resetState = useCallback(() => {
    setGarmentName('');
    setDescription('');
    setGender('Unisex');
    setCategory('Top');
    setGarmentType('');
    setMaterialBlend([{ material: 'Cotton', percentage: 100 }]);
    setVariants([{ id: `variant-${Date.now()}`, colorName: '', views: { front: '' } }]);
    setAdditionalViews([]);
    setError(null);
    setIsAdvancedOpen(false);
    setGsm('');
    setFit('Regular');
    setFitProfile({});
    setFabricPhysics(null);
    setDesignApplication('No Design');
    setMeasurements([]);
    setIsAnalyzingChart(false);
    setWeaveType('Jersey');
    setManufacturingFinish('None');
    setConstructionDetails(new Set());
    setIsPastingDescription(false);
    setPastedDescription('');
    setAnalysisResult(null);
    setLearningState({ status: 'idle', unknownTerm: null, learnedData: null, originalAnalysis: null });
    setPendingFiles([]);
    setIsSaving(false);
    setGroupWithId('none');
  }, []);

  useEffect(() => {
    if (isOpen) {
        setPendingFiles([]); // Always clear pending files on open.
        if (garmentToEdit) {
            setGarmentName(garmentToEdit.name);
            setDescription(garmentToEdit.description || '');
            setGender(garmentToEdit.gender);
            setCategory(garmentToEdit.category);
            setGarmentType(garmentToEdit.garmentType || '');
            setMaterialBlend(garmentToEdit.materialBlend);
            setVariants(garmentToEdit.variants);
            setAdditionalViews(garmentToEdit.additionalViews || []);
            setGsm(garmentToEdit.gsm || '');
            setFit(garmentToEdit.fit || 'Regular');
            setFitProfile(garmentToEdit.fitProfile || {});
            setFabricPhysics(garmentToEdit.fabricPhysics || null);
            setDesignApplication(garmentToEdit.designApplication || 'No Design');
            setMeasurements(garmentToEdit.measurements || []);
            setWeaveType(garmentToEdit.weave_type || 'Jersey');
            setManufacturingFinish(garmentToEdit.manufacturing_finish || 'None');
            setConstructionDetails(new Set(garmentToEdit.construction_details || []));
            setGroupWithId(garmentToEdit.styleGroupId || 'none');
            setIsAdvancedOpen(true);
        } else {
            resetState();
        }
    }
  }, [isOpen, garmentToEdit, resetState]);

  // Auto-populate form when grouping with an existing style
  useEffect(() => {
    // Only run when adding a new garment, not editing.
    if (!isOpen || isEditMode || groupWithId === 'none') {
      return;
    }

    const parentStyle = wardrobe.find(item => item.id === groupWithId);
    if (parentStyle) {
      // Auto-populate fields from the selected parent style.
      // Exclude name, variants, and additional views as they are unique to the new item.
      setGender(parentStyle.gender);
      setCategory(parentStyle.category);
      setGarmentType(parentStyle.garmentType || '');
      setDescription(parentStyle.description || '');
      setMaterialBlend(parentStyle.materialBlend);
      setGsm(parentStyle.gsm || '');
      setFit(parentStyle.fit || 'Regular');
      setFitProfile(parentStyle.fitProfile || {});
      setFabricPhysics(parentStyle.fabricPhysics || null);
      setDesignApplication(parentStyle.designApplication || 'No Design');
      setMeasurements(parentStyle.measurements || []);
      setWeaveType(parentStyle.weave_type || 'Jersey');
      setManufacturingFinish(parentStyle.manufacturing_finish || 'None');
      setConstructionDetails(new Set(parentStyle.construction_details || []));
      
      // Open advanced section if it has data
      if (parentStyle.gsm || (parentStyle.fit && parentStyle.fit !== 'Regular') || (parentStyle.measurements && parentStyle.measurements.length > 0)) {
          setIsAdvancedOpen(true);
      }
    }
  }, [groupWithId, isEditMode, wardrobe, isOpen]);


  const handleClose = () => {
    onClose();
  };
  
  const handleFileChange = async (file: File, variantId: string, view: GarmentView) => {
    setError(null);
    const blobUrl = URL.createObjectURL(file);
    
    // Update UI with local preview
    updateVariant(variantId, 'views', { 
        ...variants.find(v => v.id === variantId)!.views,
        [view]: blobUrl
    });

    // Add to pending files list for processing on save
    setPendingFiles(prev => [
        ...prev.filter(task => !(task.type === 'segment' && task.variantId === variantId && task.view === view)),
        { type: 'segment', file, variantId, view }
    ]);
  };
  
  const updateVariant = (id: string, field: keyof GarmentVariant, value: any) => {
    setVariants(prev => prev.map(v => v.id === id ? { ...v, [field]: value } : v));
  };

  const handleSizeChartFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setError(null);
    setIsAnalyzingChart(true);

    try {
        const analyzedMeasurements = await withRetry(() => analyzeSizeChartImage(file));
        const measurementsWithIds = analyzedMeasurements.map(m => ({ ...m, id: `m-${Date.now()}-${Math.random()}`}));
        setMeasurements(measurementsWithIds);
    } catch(err) {
        setError(getFriendlyErrorMessage(err, "Could not read the size chart."));
    } finally {
        setIsAnalyzingChart(false);
        if (e.target) e.target.value = '';
    }
  };

  const handleAnalyzeDescription = async () => {
    if (!pastedDescription.trim()) return;
    setError(null);
    setLearningState({ status: 'analyzing', unknownTerm: null, learnedData: null, originalAnalysis: null });
    
    try {
        const analyzedData = await analyzeGarmentDescription(pastedDescription, userDefinedProperties);
        setAnalysisResult(analyzedData);
    } catch (err) {
        const friendlyError = getFriendlyErrorMessage(err, "Failed to analyze description.");
        setError(friendlyError);
        setAnalysisResult(null); // Clear previous results on error
    } finally {
        setLearningState({ status: 'idle', unknownTerm: null, learnedData: null, originalAnalysis: null });
    }
  };

  const handleSaveLearnedProperty = () => {
    if (!learningState.unknownTerm || !learningState.learnedData) return;
    
    const newProp: UserDefinedProperty = {
        id: `${learningState.unknownTerm.property}-${learningState.unknownTerm.value}`,
        property: learningState.unknownTerm.property,
        value: learningState.unknownTerm.value,
        data: learningState.learnedData,
    };
    dispatch({ type: 'ADD_USER_DEFINED_PROPERTY', payload: newProp });

    setAnalysisResult(learningState.originalAnalysis);
    setLearningState({ status: 'idle', unknownTerm: null, learnedData: null, originalAnalysis: null });
};

const handleDiscardLearnedProperty = () => {
    const modifiedAnalysis = { ...learningState.originalAnalysis };
    if (learningState.unknownTerm) {
        delete modifiedAnalysis[learningState.unknownTerm.property];
    }
    setAnalysisResult(modifiedAnalysis);
    setLearningState({ status: 'idle', unknownTerm: null, learnedData: null, originalAnalysis: null });
};


  const handleApplyAnalysis = (data: Partial<WardrobeItem>) => {
    const learnableProperties: (keyof WardrobeItem)[] = ['weave_type', 'manufacturing_finish', 'fit', 'designApplication'];
    const knownValues: { [key: string]: string[] } = {
      'weave_type': WEAVE_TYPES,
      'manufacturing_finish': MANUFACTURING_FINISHES,
      'fit': FITS,
      'designApplication': DESIGN_APPLICATIONS,
    };

    // Check for any new terms that need to be learned
    let firstUnknown: { property: keyof WardrobeItem; value: string } | null = null;
    for (const prop of learnableProperties) {
      const value = data[prop] as string | undefined;
      const allKnownValues = [...(knownValues[prop] || []), ...userDefinedProperties.filter(p => p.property === prop).map(p => p.value)];
      if (value && !allKnownValues.includes(value)) {
        firstUnknown = { property: prop, value };
        break;
      }
    }

    if (firstUnknown) {
      // A new term was found, trigger the learning flow
      setLearningState({ status: 'learning', unknownTerm: firstUnknown, learnedData: null, originalAnalysis: data });
      researchGarmentProperty(firstUnknown.value, firstUnknown.property as any)
        .then(learnedData => {
          setLearningState(prev => ({ ...prev, status: 'presenting', learnedData: learnedData }));
        })
        .catch(err => {
          const friendlyError = getFriendlyErrorMessage(err, `Failed to research '${firstUnknown?.value}'.`);
          setError(friendlyError);
          setLearningState({ status: 'idle', unknownTerm: null, learnedData: null, originalAnalysis: null, error: friendlyError });
        });
    } else {
        // No new terms, apply directly
        if (data.name) setGarmentName(data.name);
        if (data.description) setDescription(data.description);
        if (data.gender) setGender(data.gender);
        if (data.category) {
            setCategory(data.category);
            setGarmentType('');
        }
        if (data.garmentType) setGarmentType(data.garmentType);
        if (data.materialBlend && data.materialBlend.length > 0) {
            const validBlend = data.materialBlend.map(m => ({ ...m, percentage: Number(m.percentage) || 0 }));
            const sum = validBlend.reduce((acc, curr) => acc + curr.percentage, 0);
            if (sum > 100 && validBlend.length > 0) {
                validBlend.forEach(m => m.percentage = Math.round((m.percentage / sum) * 100));
                const finalSum = validBlend.reduce((acc, curr) => acc + curr.percentage, 0);
                if (finalSum !== 100) {
                    validBlend[0].percentage += (100 - finalSum);
                }
            } else if (sum < 100 && sum > 0 && validBlend.length > 0) {
                 validBlend[0].percentage += (100 - sum);
            }
            setMaterialBlend(validBlend);
        }
        if (data.gsm) setGsm(data.gsm);
        if (data.fit) setFit(data.fit as string);
        if (data.fitProfile) setFitProfile(data.fitProfile);
        if (data.fabricPhysics) setFabricPhysics(data.fabricPhysics);
        if (data.designApplication) setDesignApplication(data.designApplication as string);
        if (data.weave_type) setWeaveType(data.weave_type);
        if (data.manufacturing_finish) setManufacturingFinish(data.manufacturing_finish);
        if (data.construction_details) setConstructionDetails(new Set(data.construction_details));
        
        setIsPastingDescription(false);
        setPastedDescription('');
    }
    setAnalysisResult(null); // Always close the review panel
  };

  const handleRemoveModel = async (variantId: string, view: GarmentView) => {
    const taskKey = `${variantId}:${view}`;
    const variant = variants.find(v => v.id === variantId);
    if (!variant) return;

    // Find the file to process
    const pendingTask = pendingFiles.find(f => f.type === 'segment' && f.variantId === variantId && f.view === view);
    
    let imageFile: File;

    if (pendingTask) {
        imageFile = pendingTask.file;
    } else {
        const imageUrl = variant.views[view];
        if (imageUrl) {
            try {
                const response = await fetch(imageUrl);
                const blob = await response.blob();
                imageFile = new File([blob], `source_${view}.png`, { type: blob.type });
            } catch (e) {
                setError("Could not fetch existing image to process. Please re-upload it.");
                return;
            }
        } else {
             setError("No image found to process.");
             return;
        }
    }

    // Gather context images (other views of the same variant)
    const contextFiles: File[] = [];
    for (const otherView of VIEWS) {
        if (otherView === view) continue; // Skip the main image
        const contextTask = pendingFiles.find(f => f.type === 'segment' && f.variantId === variantId && f.view === otherView);
        if (contextTask) {
            contextFiles.push(contextTask.file);
        } else {
            const contextUrl = variant.views[otherView];
            if (contextUrl && (contextUrl.startsWith('http') || contextUrl.startsWith('blob'))) {
                try {
                    const response = await fetch(contextUrl);
                    const blob = await response.blob();
                    contextFiles.push(new File([blob], `context_${otherView}.png`, { type: blob.type }));
                } catch (e) {
                    console.warn(`Could not fetch context image for view: ${otherView}`);
                }
            }
        }
    }

    setProcessingModelRemoval(taskKey);
    setError(null);

    try {
        const newImageUrl = await removeModelFromImage(imageFile, contextFiles);
        
        // Update the image preview in the UI
        updateVariant(variantId, 'views', { ...variant.views, [view]: newImageUrl });

        // Since the image is now model-free and presumably segmented, remove it from the pending segmentation queue.
        setPendingFiles(prev => prev.filter(f => !(f.type === 'segment' && f.variantId === variantId && f.view === view)));

    } catch(err) {
        setError(getFriendlyErrorMessage(err, "Failed to remove model from image."));
    } finally {
        setProcessingModelRemoval(null);
    }
  };

  const handleRemoveModelFromAdditionalView = async (viewId: string) => {
    const additionalView = additionalViews.find(v => v.id === viewId);
    if (!additionalView) return;

    // 1. Find the source file
    const pendingTask = pendingFiles.find(f => f.type === 'label_and_segment_additional' && f.viewId === viewId);
    let imageFile: File;

    if (pendingTask) {
        imageFile = pendingTask.file;
    } else if (additionalView.imageUrl) {
        try {
            const response = await fetch(additionalView.imageUrl);
            const blob = await response.blob();
            imageFile = new File([blob], `source_additional_${viewId}.png`, { type: blob.type });
        } catch (e) {
            setError("Could not fetch existing image to process. Please re-upload it.");
            return;
        }
    } else {
        setError("No image found to process for this additional view.");
        return;
    }

    // 2. Gather context images
    const contextFiles: File[] = [];
    
    // From variants
    for (const variant of variants) {
        for (const view of VIEWS) {
            const imageUrl = variant.views[view as GarmentView];
            if (imageUrl && (imageUrl.startsWith('http') || imageUrl.startsWith('blob'))) {
                try {
                    const response = await fetch(imageUrl);
                    const blob = await response.blob();
                    contextFiles.push(new File([blob], `context_variant_${variant.id}_${view}.png`, { type: blob.type }));
                } catch (e) {
                    console.warn(`Could not fetch context image for variant view: ${variant.id}/${view}`);
                }
            }
        }
    }
    
    // From other additional views
    for (const otherView of additionalViews) {
        if (otherView.id === viewId) continue;
        if (otherView.imageUrl && (otherView.imageUrl.startsWith('http') || otherView.imageUrl.startsWith('blob'))) {
            try {
                const response = await fetch(otherView.imageUrl);
                const blob = await response.blob();
                contextFiles.push(new File([blob], `context_additional_${otherView.id}.png`, { type: blob.type }));
            } catch (e) {
                console.warn(`Could not fetch context image for additional view: ${otherView.id}`);
            }
        }
    }

    setProcessingAdditionalModelRemoval(viewId);
    setError(null);

    try {
        const newImageUrl = await removeModelFromImage(imageFile, contextFiles);
        setAdditionalViews(prev => prev.map(v => v.id === viewId ? { ...v, imageUrl: newImageUrl, isLabelGenerating: true } : v));
        
        try {
            const newLabel = await generateImageLabel(newImageUrl);
            setAdditionalViews(prev => prev.map(v => v.id === viewId ? { ...v, label: newLabel, isLabelGenerating: false } : v));
        } catch (labelError) {
            console.warn(`Failed to generate label for additional view ${viewId}`, labelError);
            setAdditionalViews(prev => prev.map(v => v.id === viewId ? { ...v, label: 'Labeling failed', isLabelGenerating: false } : v));
        }

        setPendingFiles(prev => prev.filter(f => !(f.type === 'label_and_segment_additional' && f.viewId === viewId)));
    } catch(err) {
        setError(getFriendlyErrorMessage(err, "Failed to process image."));
        setAdditionalViews(prev => prev.map(v => v.id === viewId ? { ...v, isLabelGenerating: false } : v));
    } finally {
        setProcessingAdditionalModelRemoval(null);
    }
  };


  const handleSave = async () => {
    if (!garmentName.trim()) { setError('Please enter a name for the garment style.'); return; }
    if (variants.some(v => !v.views.front)) { setError('The front view is required for all color variants.'); return; }
    if (variants.some(v => !v.colorName.trim())) { setError('Please enter a name for each color variant.'); return; }
    if (totalPercentage !== 100) { setError('Material percentages must add up to 100.'); return; }

    if (pendingFiles.length === 0) {
      // No new images, just save metadata changes
      const finalItem: WardrobeItem = {
        id: garmentToEdit?.id || `custom-${Date.now()}`,
        name: garmentName.trim(), description: description.trim(), gender, category, garmentType, variants, additionalViews, materialBlend,
        gsm: gsm === '' ? undefined : gsm, fit, fitProfile, fabricPhysics: fabricPhysics ?? undefined, designApplication, measurements,
        weave_type: weaveType, manufacturing_finish: manufacturingFinish,
        construction_details: Array.from(constructionDetails),
      };
      onSave({ item: finalItem, groupWithId: groupWithId !== 'none' ? groupWithId : undefined });
      handleClose();
      return;
    }

    setIsSaving(true);
    setSaveProgress({ current: 0, total: pendingFiles.length, message: 'Starting...' });

    let finalVariants = JSON.parse(JSON.stringify(variants)); // Deep copy to mutate safely
    let finalAdditionalViews = JSON.parse(JSON.stringify(additionalViews));

    for (let i = 0; i < pendingFiles.length; i++) {
        const task = pendingFiles[i];
        setSaveProgress({ current: i + 1, total: pendingFiles.length, message: `Processing image ${i + 1}...` });

        try {
            if (task.type === 'segment') {
                const imageUrl = await segmentGarment(task.file);
                finalVariants = finalVariants.map((v: GarmentVariant) => {
                    if (v.id === task.variantId) {
                        const newViews = { ...v.views, [task.view]: imageUrl };
                        return { ...v, views: newViews };
                    }
                    return v;
                });
            } else if (task.type === 'label_and_segment_additional') {
                const segmentedUrl = await segmentGarment(task.file);
                setSaveProgress({ current: i + 1, total: pendingFiles.length, message: `Generating label for image ${i + 1}...` });
                const label = await generateImageLabel(segmentedUrl);
                finalAdditionalViews = finalAdditionalViews.map((v: any) => v.id === task.viewId ? { ...v, imageUrl: segmentedUrl, label, isLabelGenerating: false } : v);
            }
        } catch (err) {
            setError(getFriendlyErrorMessage(err, `Failed to process image ${i+1}.`));
            setIsSaving(false);
            return; 
        }
    }

    const newItem: WardrobeItem = {
      id: garmentToEdit?.id || `custom-${Date.now()}`,
      name: garmentName.trim(), description: description.trim(), gender, category, garmentType, variants: finalVariants, additionalViews: finalAdditionalViews, materialBlend,
      gsm: gsm === '' ? undefined : gsm, fit, fitProfile, fabricPhysics: fabricPhysics ?? undefined, designApplication, measurements,
      weave_type: weaveType, manufacturing_finish: manufacturingFinish,
      construction_details: Array.from(constructionDetails),
    };
    onSave({ item: newItem, groupWithId: groupWithId !== 'none' ? groupWithId : undefined });
    setIsSaving(false);
    handleClose();
  };

  const addVariant = () => {
    setVariants(prev => [...prev, { id: `variant-${Date.now()}`, colorName: '', views: { front: '' } }]);
  };

  const removeVariant = (id: string) => {
    setVariants(prev => prev.filter(v => v.id !== id));
  };

  const handleAdditionalViewFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
        const newViewsToAdd: { id: string; label: string; imageUrl: string; isLabelGenerating?: boolean; }[] = [];
        const newPendingFiles: PendingFileTask[] = [];

        // FIX: Iterate using a standard for loop for better type inference on FileList.
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const blobUrl = URL.createObjectURL(file);
            const newViewId = `addl-${Date.now()}-${Math.random()}`;
            newViewsToAdd.push({ id: newViewId, label: 'New Image', imageUrl: blobUrl, isLabelGenerating: false });
            newPendingFiles.push({ type: 'label_and_segment_additional', file, viewId: newViewId });
        }
        
        setAdditionalViews(prev => [...prev, ...newViewsToAdd]);
        setPendingFiles(prev => [...prev, ...newPendingFiles]);
    }
    if (additionalViewInputRef.current) {
        additionalViewInputRef.current.value = '';
    }
  };

  const handleRemoveAdditionalView = (viewId: string) => {
    setAdditionalViews(prev => prev.filter(v => v.id !== viewId));
    setPendingFiles(prev => prev.filter(f => !(f.type === 'label_and_segment_additional' && f.viewId === viewId)));
  };
  
  const handleUpdateAdditionalViewLabel = (viewId: string, label: string) => {
    setAdditionalViews(prev => prev.map(v => v.id === viewId ? { ...v, label } : v));
  };

  const handleAddSize = () => setMeasurements(prev => [...prev, { id: `size-${Date.now()}`, sizeLabel: '', unit: 'in', measurements: [{dimension: 'chest', value: 0}] }]);
  const handleRemoveSize = (id: string) => setMeasurements(prev => prev.filter(m => m.id !== id));
  const handleSizeLabelChange = (id: string, value: string) => setMeasurements(prev => prev.map(m => m.id === id ? { ...m, sizeLabel: value } : m));
  const handleMeasurementChange = (sizeId: string, measurementIndex: number, field: 'dimension' | 'value', value: string) => setMeasurements(prev => prev.map(size => size.id === sizeId ? { ...size, measurements: size.measurements.map((m, i) => i === measurementIndex ? { ...m, [field]: field === 'value' ? parseFloat(value) || 0 : value } : m) } : size));
  const handleAddMeasurementField = (sizeId: string) => setMeasurements(prev => prev.map(size => size.id === sizeId ? { ...size, measurements: [...size.measurements, { dimension: '', value: 0 }] } : size));
  const handleRemoveMeasurementField = (sizeId: string, measurementIndex: number) => setMeasurements(prev => prev.map(size => size.id === sizeId ? { ...size, measurements: size.measurements.filter((_, i) => i !== measurementIndex) } : size));
  const handleAddBlendComponent = () => setMaterialBlend(prev => [...prev, { material: 'Polyester', percentage: 0 }]);
  const handleRemoveBlendComponent = (index: number) => setMaterialBlend(prev => prev.filter((_, i) => i !== index));
  const handleUpdateBlendComponent = (index: number, field: 'material' | 'percentage', value: string | number) => setMaterialBlend(prev => prev.map((item, i) => i === index ? { ...item, [field]: field === 'material' ? value as MaterialName : Number(value) || 0 } : item));
  const handleConstructionDetailToggle = (detail: string) => setConstructionDetails(prev => { const newSet = new Set(prev); if (newSet.has(detail)) newSet.delete(detail); else newSet.add(detail); return newSet; });

  const isSaveDisabled = !garmentName.trim() || variants.some(v => !v.views.front || !v.colorName.trim()) || isAnalyzingChart || totalPercentage !== 100 || isSaving;

  const renderLearningOverlay = () => (
    <AnimatePresence>
        {learningState.status !== 'idle' && (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-white/80 backdrop-blur-md z-20 flex items-center justify-center p-4"
            >
                <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="bg-white rounded-xl shadow-2xl w-full max-w-md border border-borderLight flex flex-col"
                >
                    {(learningState.status === 'learning' || learningState.status === 'analyzing') ? (
                        <div className="p-8 flex flex-col items-center gap-4">
                            <Spinner />
                            <p className="font-serif text-lg text-center">
                                {learningState.status === 'learning' 
                                    ? `Found a new term: "${learningState.unknownTerm?.value}". Asking Gemini for more info...`
                                    : `Analyzing your description...`}
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="p-4 border-b">
                                <h3 className="text-lg font-serif tracking-wide text-textPrimary flex items-center gap-2">
                                    <SparklesIcon className="w-5 h-5 text-accent" /> AI Has Learned Something New!
                                </h3>
                                <p className="text-xs text-textSecondary">I found a new '{learningState.unknownTerm?.property.replace('_', ' ')}' in your description: <span className="font-semibold text-textPrimary">"{learningState.unknownTerm?.value}"</span>.</p>
                            </div>
                            <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
                               <div>
                                    <h4 className="text-sm font-semibold text-textPrimary">Gemini's Findings:</h4>
                                   <p className="text-sm text-textSecondary bg-gray-50 p-2 rounded-md border mt-1">
                                       {learningState.learnedData?.description || "No description found."}
                                   </p>
                               </div>
                               {learningState.learnedData?.simulation_params && (
                                    <div>
                                        <h4 className="text-sm font-semibold text-textPrimary">Inferred Simulation Properties:</h4>
                                        <pre className="text-xs bg-gray-50 p-2 rounded-md border mt-1 overflow-x-auto">
                                            {JSON.stringify(learningState.learnedData.simulation_params, null, 2)}
                                        </pre>
                                   </div>
                               )}
                            </div>
                            <div className="p-4 flex gap-3 bg-gray-50/70 rounded-b-xl">
                                <button onClick={handleDiscardLearnedProperty} className="flex-1 text-sm font-semibold py-2 px-4 rounded-lg bg-gray-200 hover:bg-gray-300">Discard & Ignore</button>
                                <button onClick={handleSaveLearnedProperty} className="flex-1 text-sm font-semibold py-2 px-4 rounded-lg bg-accent text-white hover:bg-accentHover">Save to Library & Apply</button>
                            </div>
                        </>
                    )}
                </motion.div>
            </motion.div>
        )}
    </AnimatePresence>
  );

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
            className="relative bg-white rounded-2xl w-full max-w-lg h-[90vh] max-h-[800px] flex flex-col shadow-xl text-textPrimary"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-garment-title"
          >
            <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-borderLight">
              <h2 id="add-garment-title" className="text-2xl font-serif tracking-wider text-textPrimary">{isEditMode ? 'Edit Garment' : 'Add New Garment'}</h2>
              <button onClick={handleClose} className="p-1 rounded-full text-textSecondary hover:bg-gray-100 hover:text-textPrimary" aria-label="Close dialog">
                <XIcon className="w-6 h-6" />
              </button>
            </div>
            <div className="flex-grow overflow-hidden relative">
                <div ref={scrollContainerRef} className="p-6 overflow-y-auto space-y-6 h-full">
                    {error && <div className="bg-destructive-soft border-l-4 border-destructive text-destructive p-3 rounded-md text-sm" role="alert">{error}</div>}
                    
                    {/* --- Style Profile Section --- */}
                    <div className="space-y-4">
                        <div className="flex justify-between items-center border-b border-borderLight pb-2">
                            <h3 className="text-xl font-serif tracking-wider text-textPrimary">Style Profile</h3>
                            <button
                                onClick={() => setIsPastingDescription(!isPastingDescription)}
                                className="flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accentHover p-2 rounded-md hover:bg-accent-soft"
                            >
                                <SparklesIcon className="w-4 h-4" /> Auto-fill with AI
                            </button>
                        </div>
                        <AnimatePresence>
                            {isPastingDescription && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="overflow-hidden"
                                >
                                    <div className="space-y-2 pb-4">
                                        <label htmlFor="pasted-description" className="block text-sm font-semibold text-textPrimary">Paste Product Info</label>
                                        <textarea
                                            id="pasted-description"
                                            value={pastedDescription}
                                            onChange={(e) => setPastedDescription(e.target.value)}
                                            placeholder="Paste your product description, specs, and details from your supplier here..."
                                            className="w-full h-32 p-2 bg-white text-textPrimary border border-borderLight rounded-md text-sm resize-none"
                                        />
                                        <button
                                            onClick={handleAnalyzeDescription}
                                            disabled={learningState.status !== 'idle' || !pastedDescription.trim()}
                                            className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-2.5 bg-accent text-white rounded-lg hover:bg-accentHover disabled:bg-gray-400"
                                        >
                                            {learningState.status === 'analyzing' ? <Spinner /> : "Analyze & Fill Fields"}
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                        <div>
                            <label htmlFor="garment-name" className="block text-sm font-semibold text-textPrimary mb-1">Style Name</label>
                            <input id="garment-name" type="text" value={garmentName} onChange={(e) => setGarmentName(e.target.value)} placeholder="e.g., Gemini Heavyweight Tee" className="w-full px-3 py-2 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent" />
                        </div>
                        <div>
                            <label htmlFor="garment-description" className="block text-sm font-semibold text-textPrimary mb-1">Description</label>
                            <textarea id="garment-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="A short, paragraph-style description of the garment..." className="w-full h-24 p-2 bg-white text-textPrimary border border-borderLight rounded-md text-sm resize-none" />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-textPrimary mb-1">Group with Style</label>
                            <CustomSelect 
                                options={[
                                    { value: 'none', label: 'Standalone Item' },
                                    ...wardrobe
                                        .filter(item => item.id !== garmentToEdit?.id) // Don't allow grouping with self
                                        .map(item => ({ value: item.id, label: item.name }))
                                ]}
                                value={groupWithId}
                                onChange={setGroupWithId}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-semibold text-textPrimary mb-1">Gender Fit</label>
                                <CustomSelect options={GENDERS.map(g => ({value: g, label: g}))} value={gender} onChange={v => setGender(v as Gender)} />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-textPrimary mb-1">Category</label>
                                <CustomSelect options={CATEGORIES.map(c => ({value: c, label: c}))} value={category} onChange={v => {setCategory(v as GarmentCategory); setGarmentType('');}} />
                            </div>
                        </div>
                        {GARMENT_TYPES[category] && (
                            <div>
                                <label className="block text-sm font-semibold text-textPrimary mb-1">Garment Type</label>
                                <CustomSelect options={GARMENT_TYPES[category]!.map(t => ({value: t, label: t}))} value={garmentType} onChange={v => setGarmentType(v)} placeholder="Select a type..."/>
                            </div>
                        )}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="block text-sm font-semibold text-textPrimary">Material Blend</label>
                                <span className={`text-xs font-semibold ${totalPercentage === 100 ? 'text-success' : 'text-destructive'}`}>Total: {totalPercentage}%</span>
                            </div>
                            <div className="space-y-2 p-3 bg-gray-50/80 rounded-lg border border-borderLight">
                                {materialBlend.map((component, index) => (
                                    <div key={index} className="flex items-center gap-2">
                                        <CustomSelect options={MATERIALS.map(m => ({value: m, label: m}))} value={component.material} onChange={v => handleUpdateBlendComponent(index, 'material', v)} />
                                        <input type="number" value={component.percentage} onChange={(e) => handleUpdateBlendComponent(index, 'percentage', e.target.value)} placeholder="%" className="w-1/2 px-2 py-1 bg-white text-textPrimary border border-borderLight rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-accent" max="100" min="0" />
                                        <button onClick={() => handleRemoveBlendComponent(index)} disabled={materialBlend.length <= 1} className="text-textSecondary hover:text-destructive disabled:opacity-50 disabled:cursor-not-allowed"><MinusCircleIcon className="w-5 h-5"/></button>
                                    </div>
                                ))}
                                <button onClick={handleAddBlendComponent} className="flex items-center gap-1 text-xs font-semibold text-accent hover:text-accentHover pt-1"><PlusCircleIcon className="w-4 h-4"/> Add Material</button>
                            </div>
                        </div>
                    </div>

                    {/* --- Colorways Section --- */}
                    <div className="space-y-4">
                        <h3 className="text-xl font-serif tracking-wider text-textPrimary border-b border-borderLight pb-2">Colorways & Mockups</h3>
                        <div className="space-y-4">
                            {variants.map((variant, index) => (
                                <div key={variant.id} className="p-3 bg-gray-50/80 rounded-lg border border-borderLight space-y-3">
                                    <div className="flex items-center justify-between">
                                        <input type="text" value={variant.colorName} onChange={e => updateVariant(variant.id, 'colorName', e.target.value)} placeholder={`Color Name #${index + 1}`} className="w-full px-3 py-1.5 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-1 focus:ring-accent text-sm" />
                                        <button onClick={() => removeVariant(variant.id)} disabled={variants.length <= 1} className="ml-2 text-textSecondary hover:text-destructive disabled:opacity-50 disabled:cursor-not-allowed"><Trash2Icon className="w-5 h-5"/></button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        {VIEWS.map(view => {
                                            const imageUrl = variant.views[view as keyof GarmentViews];
                                            const taskKey = `${variant.id}:${view}`;
                                            const isProcessing = processingModelRemoval === taskKey;
                                            return (
                                                <div key={view} className="aspect-square group">
                                                    <label className={`relative w-full h-full border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-textSecondary cursor-pointer transition-colors hover:border-gray-400 hover:text-textPrimary ${imageUrl ? 'border-solid' : ''}`}>
                                                        {imageUrl ? (
                                                            <img src={imageUrl} alt={`${view} view`} className="w-full h-full object-cover rounded-md"/>
                                                        ) : (
                                                            <>
                                                                <CameraIcon className="w-6 h-6 mb-1"/>
                                                                <span className="text-xs font-semibold capitalize">{view}</span>
                                                            </>
                                                        )}
                                                        <input
                                                            type="file"
                                                            className="hidden"
                                                            accept="image/png, image/jpeg, image/webp, image/heic, image/heif"
                                                            onChange={(e) => e.target.files && e.target.files[0] && handleFileChange(e.target.files[0], variant.id, view)}
                                                            disabled={isSaving || isProcessing}
                                                        />
                                                        {isProcessing && (
                                                            <div className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-md flex flex-col items-center justify-center gap-2">
                                                                <Spinner />
                                                                <span className="text-xs font-semibold text-textPrimary">Removing model...</span>
                                                            </div>
                                                        )}
                                                        {imageUrl && !isProcessing && (
                                                             <button
                                                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleRemoveModel(variant.id, view); }}
                                                                className="absolute top-1.5 right-1.5 p-1.5 bg-black/50 text-white rounded-full backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity hover:bg-accent"
                                                                title="Remove model from image"
                                                            >
                                                                <SparklesIcon className="w-4 h-4" />
                                                            </button>
                                                        )}
                                                    </label>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button onClick={addVariant} className="w-full flex items-center justify-center gap-2 text-sm font-semibold p-2.5 bg-gray-100 rounded-lg hover:bg-gray-200 border border-borderLight/60 transition-colors">
                           <PlusIcon className="w-4 h-4"/> Add Another Colorway
                        </button>
                    </div>

                    {/* --- Additional Views Section --- */}
                    <div className="space-y-4">
                        <h3 className="text-xl font-serif tracking-wider text-textPrimary border-b border-borderLight pb-2">Additional Views</h3>
                        <p className="text-sm text-text-secondary -mt-2">Provide extra images (close-ups, different angles) to help the AI understand the garment's texture and shape, ignoring color.</p>
                         <div className="grid grid-cols-4 gap-2">
                            {additionalViews.map(view => {
                                const isProcessing = processingAdditionalModelRemoval === view.id;
                                return (
                                    <div key={view.id} className="relative group aspect-square bg-gray-100 rounded-md border border-borderLight flex items-center justify-center">
                                        {view.imageUrl && <img src={view.imageUrl} alt={view.label} className="w-full h-full object-contain rounded-md"/>}
                                        
                                        {isProcessing ? (
                                            <div className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-md flex flex-col items-center justify-center gap-2">
                                                <Spinner />
                                                <span className="text-xs font-semibold text-textPrimary">Processing...</span>
                                            </div>
                                        ) : (
                                            <>
                                                <input type="text" value={view.label} onChange={(e) => handleUpdateAdditionalViewLabel(view.id, e.target.value)} placeholder={view.isLabelGenerating ? "AI generating label..." : "Label..."} className="absolute bottom-0 left-0 right-0 w-full bg-black/60 text-white text-[10px] p-1 border-none outline-none disabled:bg-black/80" disabled={view.isLabelGenerating} />
                                                {view.isLabelGenerating && (
                                                    <div className="absolute inset-0 bg-black/50 rounded-md flex items-center justify-center">
                                                        <Spinner className="w-4 h-4 text-white" />
                                                    </div>
                                                )}
                                            </>
                                        )}
                                        
                                        {!isProcessing && (
                                            <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                                {view.imageUrl && (
                                                    <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleRemoveModelFromAdditionalView(view.id); }} className="bg-black/50 text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-accent" title="Remove model from image">
                                                        <SparklesIcon className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <button onClick={() => handleRemoveAdditionalView(view.id)} className="bg-destructive text-white rounded-full p-1.5 backdrop-blur-sm hover:bg-destructive/80" title="Remove view">
                                                    <Trash2Icon className="w-3 h-3"/>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <label className="relative w-full aspect-square border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-textSecondary cursor-pointer transition-colors hover:border-gray-400 hover:text-textPrimary">
                                <PlusIcon className="w-5 h-5"/>
                                <span className="text-[10px] text-center mt-0.5">Add View(s)</span>
                                <input
                                    type="file"
                                    ref={additionalViewInputRef}
                                    className="hidden"
                                    accept="image/*"
                                    multiple
                                    onChange={(e) => handleAdditionalViewFileChange(e)}
                                    disabled={isSaving}
                                />
                            </label>
                        </div>
                    </div>

                    {/* --- Advanced Properties --- */}
                    <div>
                         <button onClick={() => setIsAdvancedOpen(!isAdvancedOpen)} className="w-full flex justify-between items-center text-left">
                            <h3 className="text-xl font-serif tracking-wider text-textPrimary">Advanced Properties</h3>
                            <ChevronDownIcon className={`w-5 h-5 text-textSecondary transition-transform duration-300 ${isAdvancedOpen ? 'rotate-180' : ''}`} />
                         </button>
                         <AnimatePresence>
                            {isAdvancedOpen && (
                                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden mt-2">
                                     <div className="space-y-4 pt-4 border-t border-borderLight">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label htmlFor="gsm" className="block text-sm font-semibold text-textPrimary mb-1">Fabric Weight (GSM)</label>
                                                <input id="gsm" type="number" value={gsm} onChange={(e) => setGsm(e.target.value === '' ? '' : parseInt(e.target.value))} placeholder="e.g., 180" className="w-full px-3 py-2 bg-white text-textPrimary border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent" />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-semibold text-textPrimary mb-1">Legacy Fit (Optional)</label>
                                                <CustomSelect options={[...new Set([...FITS, ...userDefinedProperties.filter(p => p.property === 'fit').map(p => p.value)])].map(f => ({value: f, label: f}))} value={fit} onChange={v => setFit(v)} />
                                            </div>
                                        </div>
                                        
                                        <div>
                                            <div className="flex justify-between items-center mb-2">
                                                <h4 className="text-sm font-semibold text-textPrimary">Fit Profile</h4>
                                                <button
                                                    onClick={handleSuggestFitProfileFromData}
                                                    disabled={isSuggestingFit || measurements.length === 0}
                                                    className="flex items-center gap-1 text-xs font-semibold text-accent hover:text-accentHover disabled:opacity-50"
                                                >
                                                    {isSuggestingFit ? <Spinner className="w-4 h-4" /> : <SparklesIcon className="w-3 h-3" />}
                                                    {isSuggestingFit ? 'Analyzing...' : 'Suggest with AI'}
                                                </button>
                                            </div>
                                            <div className="p-3 bg-gray-50/80 rounded-lg border border-borderLight space-y-3">
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <label className="block text-xs font-semibold text-textSecondary mb-1">Style</label>
                                                        <CustomSelect options={FIT_PROFILE_STYLES.map(s => ({value: s, label: s}))} value={fitProfile.style || ''} onChange={v => handleFitProfileChange('style', v)} placeholder="Standard" />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-textSecondary mb-1">Silhouette</label>
                                                        <CustomSelect options={FIT_PROFILE_SILHOUETTES.map(s => ({value: s, label: s}))} value={fitProfile.silhouette || ''} onChange={v => handleFitProfileChange('silhouette', v)} placeholder="Straight" />
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-3 gap-3">
                                                    <div>
                                                        <label className="block text-xs font-semibold text-textSecondary mb-1">Length</label>
                                                        <CustomSelect options={FIT_PROFILE_LENGTHS.map(s => ({value: s, label: s}))} value={fitProfile.length || ''} onChange={v => handleFitProfileChange('length', v)} placeholder="Standard" />
                                                    </div>
                                                     <div>
                                                        <label className="block text-xs font-semibold text-textSecondary mb-1">Torso Fit</label>
                                                        <CustomSelect options={FIT_PROFILE_TORSO_FITS.map(s => ({value: s, label: s}))} value={fitProfile.torsoFit || ''} onChange={v => handleFitProfileChange('torsoFit', v)} placeholder="Fitted" />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-textSecondary mb-1">Sleeve Fit</label>
                                                        <CustomSelect options={FIT_PROFILE_SLEEVE_FITS.map(s => ({value: s, label: s}))} value={fitProfile.sleeveFit || ''} onChange={v => handleFitProfileChange('sleeveFit', v)} placeholder="Standard" />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        
                                        {fabricPhysics && (
                                            <div>
                                                <h4 className="text-sm font-semibold text-textPrimary">Fabric Physics (AI Inferred)</h4>
                                                <div className="p-3 bg-gray-50/80 rounded-lg border border-borderLight text-xs text-textSecondary space-y-1">
                                                    <p><strong>Weight:</strong> {fabricPhysics.weightClass}</p>
                                                    <p><strong>Stretch:</strong> { (fabricPhysics.stretchFactor * 100).toFixed(0) }%</p>
                                                    <p><strong>Drape:</strong> { (fabricPhysics.drapeFluidity * 100).toFixed(0) }%</p>
                                                    <p><strong>Wrinkles:</strong> { (fabricPhysics.wrinkleFactor * 100).toFixed(0) }%</p>
                                                </div>
                                            </div>
                                        )}

                                        <div>
                                            <label className="block text-sm font-semibold text-textPrimary mb-1">Design Application</label>
                                            <CustomSelect options={[...new Set([...DESIGN_APPLICATIONS, ...userDefinedProperties.filter(p => p.property === 'designApplication').map(p => p.value)])].map(d => ({value: d, label: d}))} value={designApplication} onChange={v => setDesignApplication(v)} />
                                        </div>
                                         <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-semibold text-textPrimary mb-1">Weave Type</label>
                                                <CustomSelect options={[...new Set([...WEAVE_TYPES, ...userDefinedProperties.filter(p => p.property === 'weave_type').map(p => p.value)])].map(t => ({value: t, label: t}))} value={weaveType} onChange={setWeaveType} />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-semibold text-textPrimary mb-1">Manufacturing Finish</label>
                                                <CustomSelect options={[...new Set([...MANUFACTURING_FINISHES, ...userDefinedProperties.filter(p => p.property === 'manufacturing_finish').map(p => p.value)])].map(f => ({value: f, label: f}))} value={manufacturingFinish} onChange={setManufacturingFinish} />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-semibold text-textPrimary mb-2">Construction Details</label>
                                            <div className="flex flex-wrap gap-2">
                                                {CONSTRUCTION_DETAILS.map(detail => (
                                                    <button key={detail} onClick={() => handleConstructionDetailToggle(detail)} className={`px-3 py-1 text-xs font-semibold border rounded-full transition-colors ${constructionDetails.has(detail) ? 'bg-accent text-white border-accent' : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'}`}>
                                                        {detail.replace('_', ' ')}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-semibold text-textPrimary mb-2">Size Chart</h4>
                                            <div className="space-y-2">
                                                {measurements.map((size, sizeIndex) => (
                                                    <div key={size.id} className="p-3 bg-gray-50/80 rounded-lg border border-borderLight">
                                                        <div className="flex items-center justify-between mb-2">
                                                            <input value={size.sizeLabel} onChange={(e) => handleSizeLabelChange(size.id, e.target.value)} placeholder="Size (e.g., S)" className="font-semibold bg-transparent w-20 focus:outline-none text-textPrimary"/>
                                                            <button onClick={() => handleRemoveSize(size.id)} className="text-textSecondary hover:text-destructive"><Trash2Icon className="w-4 h-4"/></button>
                                                        </div>
                                                        <div className="space-y-2">
                                                        {size.measurements.map((m, mIndex) => (
                                                            <div key={mIndex} className="flex items-center gap-2">
                                                                <input value={m.dimension} onChange={e => handleMeasurementChange(size.id, mIndex, 'dimension', e.target.value)} placeholder="Dimension" className="w-1/2 px-2 py-1 bg-white text-textPrimary border border-borderLight rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-accent"/>
                                                                <input type="number" value={m.value} onChange={e => handleMeasurementChange(size.id, mIndex, 'value', e.target.value)} placeholder="Value" className="w-1/2 px-2 py-1 bg-white text-textPrimary border border-borderLight rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-accent"/>
                                                                <button onClick={() => handleRemoveMeasurementField(size.id, mIndex)} className="text-textSecondary hover:text-destructive disabled:opacity-50" disabled={size.measurements.length <= 1}><MinusCircleIcon className="w-5 h-5"/></button>
                                                            </div>
                                                        ))}
                                                        </div>
                                                        <button onClick={() => handleAddMeasurementField(size.id)} className="text-xs font-semibold text-accent mt-2">+ Add Field</button>
                                                    </div>
                                                ))}
                                                <div className="flex gap-2">
                                                    <button onClick={handleAddSize} className="flex-1 text-sm font-semibold p-2 bg-gray-100 rounded-md hover:bg-gray-200 border border-borderLight/60">Add Size</button>
                                                    <button onClick={() => sizeChartInputRef.current?.click()} disabled={isAnalyzingChart} className="flex-1 text-sm font-semibold p-2 bg-gray-100 rounded-md hover:bg-gray-200 border border-borderLight/60 flex items-center justify-center gap-1 disabled:opacity-50">
                                                        {isAnalyzingChart ? <Spinner/> : <SparklesIcon className="w-4 h-4"/>} AI Analyze Chart
                                                    </button>
                                                    <input type="file" ref={sizeChartInputRef} onChange={handleSizeChartFileChange} className="hidden" accept="image/*"/>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                </div>
                {isSaving && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-md z-20 flex items-center justify-center p-4">
                        <div className="flex flex-col items-center text-center">
                            <Spinner />
                            <p className="mt-4 font-serif text-lg">Saving & Processing Images...</p>
                            <p className="text-sm text-textSecondary">{saveProgress.message} ({saveProgress.current}/{saveProgress.total})</p>
                        </div>
                    </div>
                )}
                {analysisResult && (
                    <AnalysisReviewPanel
                        result={analysisResult}
                        onApply={handleApplyAnalysis}
                        onDiscard={() => setAnalysisResult(null)}
                    />
                )}
                {renderLearningOverlay()}
            </div>

            <div className="flex-shrink-0 p-4 border-t border-borderLight flex justify-end bg-background/50">
              <button
                onClick={handleSave}
                disabled={isSaveDisabled}
                className="w-full sm:w-auto flex items-center justify-center text-center bg-accent text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200 ease-in-out hover:bg-accentHover active:scale-95 text-base disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Processing...' : (isEditMode ? 'Save Changes' : 'Save Garment')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AddGarmentModal;