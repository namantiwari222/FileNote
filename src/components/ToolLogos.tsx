import React from 'react';
import type { ToolId } from '../types/tools';

interface ToolLogoProps {
  toolId: ToolId;
  size?: number;
}

/**
 * Dedicated circular logo emblem for each PDF tool, styled in the cosmic twilight palette.
 */
export const ToolCircleLogo: React.FC<ToolLogoProps> = ({ toolId, size = 50 }) => {
  const renderEmblem = () => {
    switch (toolId) {
      case 'merge-pdf':
        return (
          <g>
            <defs>
              <linearGradient id="lg-merge" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#A98BFF" />
                <stop offset="100%" stopColor="#F3A68B" />
              </linearGradient>
            </defs>
            <circle cx="24" cy="24" r="22" fill="url(#lg-merge)" opacity="0.22" />
            <rect x="9" y="10" width="11" height="14" rx="2.5" fill="#EDE7FF" stroke="#7F5AF0" strokeWidth="1.6" />
            <rect x="28" y="10" width="11" height="14" rx="2.5" fill="#FFE6DD" stroke="#E07B9B" strokeWidth="1.6" />
            <path d="M15 26v4a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-4" fill="none" stroke="#F4A88E" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M24 31v8m-3.5-3.5L24 39l3.5-3.5" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'split-pdf':
        return (
          <g>
            <defs>
              <linearGradient id="lg-split" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#9B7CFF" />
                <stop offset="100%" stopColor="#72D6DF" />
              </linearGradient>
            </defs>
            <circle cx="24" cy="24" r="22" fill="url(#lg-split)" opacity="0.22" />
            <rect x="16" y="8" width="16" height="11" rx="2.5" fill="#F2EEFF" stroke="#8B6CE8" strokeWidth="1.6" />
            <path d="M24 19v4M24 23l-8 8M24 23l8 8" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
            <rect x="9" y="31" width="11" height="9" rx="2" fill="#B497FF" />
            <rect x="28" y="31" width="11" height="9" rx="2" fill="#F4A88E" />
          </g>
        );
      case 'remove-pages':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#E386B8" opacity="0.22" />
            <path d="M15 11h12l6 6v19a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 13 36V13.5A2.5 2.5 0 0 1 15.5 11Z" fill="#2A204D" stroke="#D2B8FF" strokeWidth="1.7" />
            <path d="M27 11v6h6" fill="none" stroke="#D2B8FF" strokeWidth="1.7" strokeLinejoin="round" />
            <circle cx="32" cy="31" r="7" fill="#E46B8B" stroke="#181230" strokeWidth="1.8" />
            <path d="M29.5 28.5l5 5m0-5l-5 5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        );
      case 'rotate-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#8B6CE8" opacity="0.24" />
            <rect x="15" y="13" width="15" height="20" rx="2.5" fill="#2B224F" stroke="#B497FF" strokeWidth="1.7" />
            <path d="M35 23a11 11 0 1 1-3.4-7.9" fill="none" stroke="#F4A88E" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M35 11v5.5h-5.5" fill="none" stroke="#F4A88E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'page-numbers':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#9A85FF" opacity="0.22" />
            <rect x="13" y="10" width="22" height="28" rx="3" fill="#261D46" stroke="#C5B0FF" strokeWidth="1.7" />
            <path d="M18 17h12M18 22h8" stroke="#9D8EC7" strokeWidth="1.7" strokeLinecap="round" />
            <rect x="21" y="28" width="10" height="6" rx="2" fill="#F4A88E" />
            <text x="26" y="33" textAnchor="middle" fontSize="5.2" fontWeight="800" fill="#141024">01</text>
          </g>
        );
      case 'watermark':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#E892C4" opacity="0.22" />
            <rect x="13" y="10" width="22" height="28" rx="3" fill="#271E4A" stroke="#D1BAFF" strokeWidth="1.6" />
            <path d="M24 15c0 0-5.5 6.3-5.5 10a5.5 5.5 0 0 0 11 0c0-3.7-5.5-10-5.5-10Z" fill="#B497FF" opacity="0.85" />
            <path d="M15 31l18-12" stroke="#F4A88E" strokeWidth="2" strokeLinecap="round" strokeDasharray="2 3" />
          </g>
        );
      case 'compress-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#7FD8BE" opacity="0.2" />
            <rect x="16" y="16" width="16" height="16" rx="3" fill="#271E4A" stroke="#97E5CC" strokeWidth="1.7" />
            <path d="M24 7v7m-3-3l3 3 3-3M24 41v-7m-3 3l3-3 3 3M7 24h7m-3-3l3 3-3 3M41 24h-7m3-3l-3 3 3 3" fill="none" stroke="#F4A88E" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'images-to-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#F4A88E" opacity="0.22" />
            <rect x="10" y="12" width="18" height="16" rx="3" fill="#2B2250" stroke="#F4A88E" strokeWidth="1.7" />
            <circle cx="15.5" cy="17.5" r="2" fill="#F7C79B" />
            <path d="M11.5 26l4.5-4 3.5 2.8 3-2.4 4 3.6" fill="none" stroke="#B497FF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="23" y="22" width="14" height="16" rx="2.5" fill="#B497FF" stroke="#181230" strokeWidth="1.6" />
            <text x="30" y="32" textAnchor="middle" fontSize="5.4" fontWeight="800" fill="#141024">PDF</text>
          </g>
        );
      case 'pdf-to-jpg':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#A98BFF" opacity="0.22" />
            <rect x="10" y="11" width="14" height="17" rx="2.5" fill="#F4A88E" stroke="#181230" strokeWidth="1.4" />
            <text x="17" y="21.5" textAnchor="middle" fontSize="5.2" fontWeight="800" fill="#141024">PDF</text>
            <rect x="20" y="19" width="18" height="16" rx="3" fill="#271E4B" stroke="#B497FF" strokeWidth="1.7" />
            <circle cx="25.5" cy="24" r="1.9" fill="#F4A88E" />
            <path d="M22 33l4.5-4 3 2.5 2.8-2 4.2 3.5" fill="none" stroke="#97E5CC" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'ocr-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#8CD4FF" opacity="0.22" />
            <rect x="13" y="10" width="22" height="28" rx="3" fill="#241C44" stroke="#B497FF" strokeWidth="1.6" />
            <path d="M18 16h12M18 21h9M18 26h11M18 31h7" stroke="#9C8EC8" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M11 23h26" stroke="#F4A88E" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="32" cy="30" r="6" fill="#16112C" stroke="#8CD4FF" strokeWidth="1.8" />
            <path d="M36.3 34.3l3.2 3.2" stroke="#8CD4FF" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 'repair-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#97E5CC" opacity="0.2" />
            <path d="M14 11h13l6 6v19a2.5 2.5 0 0 1-2.5 2.5h-16A2.5 2.5 0 0 1 12 36V13.5A2.5 2.5 0 0 1 14.5 11Z" fill="#261D48" stroke="#97E5CC" strokeWidth="1.6" />
            <path d="M29.5 21.5a4.5 4.5 0 0 0-5.8 5.8l-5.2 5.2a1.8 1.8 0 0 0 2.5 2.5l5.2-5.2a4.5 4.5 0 0 0 5.8-5.8l-2.3 2.3-2.5-2.5 2.3-2.3Z" fill="#F4A88E" stroke="#151028" strokeWidth="1.2" />
          </g>
        );
      case 'word-to-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#96B8FF" opacity="0.22" />
            <rect x="9" y="12" width="15" height="19" rx="2.5" fill="#5D87FF" />
            <text x="16.5" y="24.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">W</text>
            <rect x="24" y="18" width="15" height="19" rx="2.5" fill="#F4A88E" stroke="#181230" strokeWidth="1.5" />
            <text x="31.5" y="29.5" textAnchor="middle" fontSize="5.6" fontWeight="800" fill="#141024">PDF</text>
          </g>
        );
      case 'pdf-to-word':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#B497FF" opacity="0.22" />
            <rect x="9" y="12" width="15" height="19" rx="2.5" fill="#F4A88E" />
            <text x="16.5" y="23.5" textAnchor="middle" fontSize="5.6" fontWeight="800" fill="#141024">PDF</text>
            <rect x="24" y="18" width="15" height="19" rx="2.5" fill="#6D94FF" stroke="#181230" strokeWidth="1.5" />
            <text x="31.5" y="30.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">W</text>
          </g>
        );
      case 'crop-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#E386B8" opacity="0.22" />
            <path d="M16 9v22a2 2 0 0 0 2 2h21" fill="none" stroke="#B497FF" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M9 16h22a2 2 0 0 1 2 2v21" fill="none" stroke="#F4A88E" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="19" y="19" width="10" height="10" rx="1.5" fill="#FFFFFF" opacity="0.22" />
          </g>
        );
      case 'protect-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#B497FF" opacity="0.22" />
            <path d="M24 9l12 4.5v9c0 8-5.2 13.8-12 16.5C17.2 36.3 12 30.5 12 22.5v-9L24 9Z" fill="#2A204E" stroke="#B497FF" strokeWidth="1.7" />
            <rect x="18.5" y="22" width="11" height="8.5" rx="2" fill="#F4A88E" />
            <path d="M20.5 22v-2.5a3.5 3.5 0 0 1 7 0V22" fill="none" stroke="#F4A88E" strokeWidth="1.8" />
          </g>
        );
      case 'unlock-pdf':
        return (
          <g>
            <circle cx="24" cy="24" r="22" fill="#97E5CC" opacity="0.22" />
            <rect x="15" y="21" width="18" height="14" rx="3" fill="#97E5CC" />
            <path d="M18.5 21v-3.5a5.5 5.5 0 0 1 10.6-2" fill="none" stroke="#F4A88E" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="24" cy="27.5" r="2" fill="#141024" />
            <path d="M24 29v3" stroke="#141024" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
    }
  };

  return (
    <div
      className="relative flex shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#15102b]/85 shadow-inner"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="h-full w-full p-1">
        {renderEmblem()}
      </svg>
    </div>
  );
};
