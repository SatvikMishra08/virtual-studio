/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDownIcon, CheckIcon } from '../icons';
import { cn } from '../../lib/utils';

interface CustomSelectProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  direction?: 'up' | 'down';
}


const DropdownMenu: React.FC<{
    targetRect: DOMRect;
    options: CustomSelectProps['options'];
    value: string;
    onClose: () => void;
    onOptionClick: (value: string) => void;
    direction: 'up' | 'down';
}> = ({ targetRect, options, value, onClose, onOptionClick, direction }) => {
    const dropdownRef = useRef<HTMLDivElement>(null);
    
    // This effect handles clicking outside of the dropdown to close it.
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onClose]);

    const yPosition = direction === 'up' ? targetRect.top - 4 : targetRect.bottom + 4;
    const transformOrigin = direction === 'up' ? 'bottom' : 'top';

    return createPortal(
        <motion.div
            ref={dropdownRef}
            initial={{ opacity: 0, scale: 0.95, y: direction === 'up' ? 5 : -5 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: direction === 'up' ? 5 : -5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            style={{
                position: 'fixed',
                top: yPosition,
                left: targetRect.left,
                width: targetRect.width,
                transformOrigin: transformOrigin,
                transform: direction === 'up' ? 'translateY(-100%)' : 'none',
            }}
            className="z-[9999] bg-white border border-borderLight rounded-md shadow-lg max-h-60 overflow-y-auto"
        >
            <ul className="py-1">
              {options.map(option => (
                <li
                  key={option.value}
                  onClick={() => onOptionClick(option.value)}
                  className="px-3 py-2 text-sm cursor-pointer hover:bg-gray-100 flex items-center justify-between"
                >
                  <span className="truncate">{option.label}</span>
                  {option.value === value && <CheckIcon className="w-4 h-4 text-accent" />}
                </li>
              ))}
            </ul>
        </motion.div>,
        document.body
    );
};


const CustomSelect: React.FC<CustomSelectProps> = ({ options, value, onChange, placeholder = 'Select an option', disabled = false, direction = 'down' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selectedOption = options.find(option => option.value === value);

  const handleToggle = () => {
      if (buttonRef.current) {
          setTargetRect(buttonRef.current.getBoundingClientRect());
      }
      setIsOpen(!isOpen);
  };
  
  const handleOptionClick = (newValue: string) => {
    onChange(newValue);
    setIsOpen(false);
  };
  
  // Close dropdown if component unmounts or value changes from outside
  useEffect(() => {
    return () => setIsOpen(false);
  }, [value]);

  return (
    <div className="relative w-full">
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        className="w-full flex items-center justify-between text-left px-3 py-2 bg-white border border-borderLight rounded-md focus:outline-none focus:ring-2 focus:ring-accent text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
      >
        <span className={cn('truncate', selectedOption ? 'text-textPrimary' : 'text-textSecondary')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDownIcon className={`w-4 h-4 text-textSecondary transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && targetRect && (
          <DropdownMenu
            targetRect={targetRect}
            options={options}
            value={value}
            onClose={() => setIsOpen(false)}
            onOptionClick={handleOptionClick}
            direction={direction}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default CustomSelect;