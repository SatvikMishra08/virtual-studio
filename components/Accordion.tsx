/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDownIcon } from './icons';

interface AccordionProps {
    title: React.ReactNode;
    children: React.ReactNode;
    defaultOpen?: boolean;
    actions?: React.ReactNode;
    className?: string;
}

const Accordion: React.FC<AccordionProps> = ({ title, children, defaultOpen = false, actions, className = '' }) => {
    const [isOpen, setIsOpen] = useState(defaultOpen);

    return (
        <div className={`border rounded-lg bg-white overflow-hidden ${className}`}>
            <div className="flex justify-between items-center w-full text-left p-4">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="flex-grow flex items-center gap-3 text-left"
                    aria-expanded={isOpen}
                >
                    <div className="text-md font-semibold text-text-primary flex items-center gap-2">{title}</div>
                    <ChevronDownIcon className={`w-5 h-5 text-text-secondary transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <div className="flex items-center gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
                    {actions}
                </div>
            </div>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.section
                        key="content"
                        initial="collapsed"
                        animate="open"
                        exit="collapsed"
                        variants={{
                            open: { opacity: 1, height: 'auto' },
                            collapsed: { opacity: 0, height: 0 },
                        }}
                        transition={{ duration: 0.3, ease: [0.04, 0.62, 0.23, 0.98] }}
                        className="overflow-hidden"
                    >
                        <div className="px-4 pb-4">
                            {children}
                        </div>
                    </motion.section>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Accordion;