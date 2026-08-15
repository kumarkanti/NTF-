import React from 'react';

interface NTFLogoProps {
  className?: string;
  variant?: 'header' | 'print' | 'card';
  showCompanyName?: boolean;
}

export const NTFLogo: React.FC<NTFLogoProps> = ({
  className = '',
  variant = 'header',
  showCompanyName = true
}) => {
  // If variant is header (rendered in light blue header background)
  if (variant === 'header') {
    return (
      <div className={`flex items-center gap-3 ${className}`}>
        {/* Crisp Logo Badge */}
        <div className="bg-white p-2 px-3 rounded-lg border border-sky-200 shadow-xs flex items-center justify-center shrink-0">
          <svg viewBox="0 0 260 70" className="h-9 w-auto" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* NTF Main Text */}
            <text x="5" y="40" fontFamily="Georgia, serif" fontWeight="900" fontSize="42" fill="#0f172a" letterSpacing="-1">
              NTF
            </text>
            {/* Tagline forward together */}
            <text x="120" y="24" fontFamily="Georgia, serif" fontWeight="600" fontSize="15" fill="#2563eb">
              forward
            </text>
            <text x="120" y="40" fontFamily="Georgia, serif" fontWeight="600" fontSize="15" fill="#2563eb">
              together
            </text>
            {/* Divider line */}
            <line x1="5" y1="48" x2="112" y2="48" stroke="#0f172a" strokeWidth="3" />
            {/* GROUP HOLDING */}
            <text x="5" y="62" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="800" fontSize="11" fill="#0f172a" letterSpacing="1.5">
              GROUP HOLDING
            </text>
          </svg>
        </div>

        {showCompanyName && (
          <div className="flex flex-col">
            <span className="text-base font-black tracking-tight text-slate-900 leading-tight">
              NTF India Pvt. Ltd.
            </span>
            <span className="text-[11px] text-blue-700 font-semibold">
              Automated Material Gate Entry Register
            </span>
          </div>
        )}
      </div>
    );
  }

  // Print/Document variant
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <svg viewBox="0 0 260 70" className="h-12 w-auto" fill="none" xmlns="http://www.w3.org/2000/svg">
        <text x="5" y="40" fontFamily="Georgia, serif" fontWeight="900" fontSize="42" fill="#0f172a" letterSpacing="-1">
          NTF
        </text>
        <text x="120" y="24" fontFamily="Georgia, serif" fontWeight="600" fontSize="15" fill="#2563eb">
          forward
        </text>
        <text x="120" y="40" fontFamily="Georgia, serif" fontWeight="600" fontSize="15" fill="#2563eb">
          together
        </text>
        <line x1="5" y1="48" x2="112" y2="48" stroke="#0f172a" strokeWidth="3" />
        <text x="5" y="62" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="800" fontSize="11" fill="#0f172a" letterSpacing="1.5">
          GROUP HOLDING
        </text>
      </svg>
      {showCompanyName && (
        <div className="border-l-2 border-slate-300 pl-3">
          <h2 className="text-lg font-black text-slate-900 tracking-tight leading-tight">
            NTF INDIA PVT. LTD.
          </h2>
          <p className="text-xs text-slate-600 font-bold uppercase tracking-wider">
            Material Gate Entry Pass
          </p>
        </div>
      )}
    </div>
  );
};
