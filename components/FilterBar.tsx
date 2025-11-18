
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchIcon, ChevronDownIcon, XIcon } from './icons';
import { Gender, GarmentCategory } from '../types';

interface FilterDropdownProps {
  label: string;
  options: readonly string[];
  selectedValue: string;
  onSelect: (value: string) => void;
}

const FilterDropdown: React.FC<FilterDropdownProps> = ({ label, options, selectedValue, onSelect }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const isFiltered = selectedValue !== 'All';

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-full transition-colors ${
                    isFiltered
                        ? 'bg-selection-soft border-selection text-selection'
                        : 'bg-white text-textSecondary border-borderLight hover:border-gray-400'
                }`}
            >
                {label}: <span className={isFiltered ? 'text-selection' : 'text-textPrimary'}>{selectedValue}</span>
                <ChevronDownIcon className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: -5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        className="absolute top-full right-0 mt-1 w-40 bg-white border border-borderLight rounded-lg shadow-lg z-20"
                    >
                        <ul className="py-1">
                            {options.map(option => (
                                <li key={option}>
                                    <button
                                        onClick={() => {
                                            onSelect(option);
                                            setIsOpen(false);
                                        }}
                                        className={`w-full text-left px-3 py-1.5 text-sm hover:bg-gray-100 ${
                                            selectedValue === option ? 'font-semibold text-accent' : ''
                                        }`}
                                    >
                                        {option}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

interface FilterBarProps {
    searchText: string;
    onSearchChange: (text: string) => void;
    genderFilter: Gender | 'All';
    onGenderChange: (gender: Gender | 'All') => void;
    categoryFilter: GarmentCategory | 'All';
    onCategoryChange: (category: GarmentCategory | 'All') => void;
    onClearAll: () => void;
    genderOptions: readonly (Gender | 'All')[];
    categoryOptions: readonly (GarmentCategory | 'All')[];
}

const FilterBar: React.FC<FilterBarProps> = ({
    searchText, onSearchChange,
    genderFilter, onGenderChange,
    categoryFilter, onCategoryChange,
    onClearAll,
    genderOptions, categoryOptions
}) => {
    const isAnyFilterActive = useMemo(() => {
        return searchText !== '' || genderFilter !== 'All' || categoryFilter !== 'All';
    }, [searchText, genderFilter, categoryFilter]);

    return (
        <div className="p-3 bg-slate-50 rounded-lg border border-borderLight space-y-3">
            <div className="relative">
                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-textTertiary" />
                <input
                    type="text"
                    value={searchText}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search by name..."
                    className="w-full pl-9 pr-4 py-2 text-sm bg-white text-textPrimary border border-borderLight rounded-full focus:outline-none focus:ring-2 focus:ring-accent"
                />
            </div>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <FilterDropdown label="Gender" options={genderOptions} selectedValue={genderFilter} onSelect={onGenderChange as any} />
                    <FilterDropdown label="Category" options={categoryOptions} selectedValue={categoryFilter} onSelect={onCategoryChange as any} />
                </div>
                <AnimatePresence>
                {isAnyFilterActive && (
                    <motion.button
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        onClick={onClearAll}
                        className="flex items-center gap-1 text-xs font-semibold text-textSecondary hover:text-destructive"
                    >
                        <XIcon className="w-3 h-3"/> Clear All
                    </motion.button>
                )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default FilterBar;