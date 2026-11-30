'use client';

import { RotateCcw, CheckCircle, Edit2 } from 'lucide-react';
import { FormField } from '@/types/form';

interface FormRendererProps {
  fields: FormField[];
  activeFieldIndex: number;
  onRespeak: (index: number) => void;
  onEdit: (index: number, value: string) => void;
  onSelectField?: (index: number) => void;
  formColor?: string;
  editingIndex?: number | null;
}

export default function FormRenderer({
  fields,
  activeFieldIndex,
  onRespeak,
  onEdit,
  onSelectField,
  formColor = '#FF9933',
  editingIndex = null,
}: FormRendererProps) {
  return (
    <div className="space-y-3 px-4 py-2">
      {fields.map((field, index) => {
        const isActive = index === activeFieldIndex;
        const isFilled = field.status === 'filled';
        const isError = field.status === 'error';
        const isBeingEdited = editingIndex === index;

        return (
          <div
            key={field.id}
            id={`field-${field.id}`}
            onClick={() => {
              if (!isActive && !isBeingEdited && onSelectField) {
                onSelectField(index);
              }
            }}
            className={`
              rounded-2xl border-2 p-4 transition-all duration-300 cursor-pointer
              ${
                isBeingEdited
                  ? 'border-blue-400 bg-blue-50 shadow-md'
                  : isActive
                  ? 'border-yellow-400 bg-yellow-50 field-active'
                  : isFilled
                  ? 'border-green-400 bg-green-50 field-filled'
                  : isError
                  ? 'border-red-300 bg-red-50'
                  : 'border-gray-200 bg-white'
              }
            `}
          >
            {/* Label row */}
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                {/* Number badge */}
                <span
                  className={`
                    w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0
                    ${
                      isBeingEdited
                        ? 'bg-blue-400 text-white'
                        : isActive
                        ? 'bg-yellow-400 text-yellow-900'
                        : isFilled
                        ? 'bg-green-500 text-white'
                        : 'bg-gray-200 text-gray-600'
                    }
                  `}
                >
                  {isFilled && !isBeingEdited ? (
                    <CheckCircle size={14} />
                  ) : (
                    index + 1
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-gray-800 leading-tight truncate">
                    {field.labelHindi}
                  </p>
                  <p className="text-xs text-gray-500">{field.labelEnglish}</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-1 ml-2 flex-shrink-0">
                {isFilled && !isBeingEdited && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRespeak(index);
                      }}
                      className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center active:bg-orange-200 transition-colors"
                      title="Dubara bolein"
                    >
                      <RotateCcw size={13} className="text-orange-600" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(index, field.value);
                      }}
                      className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center active:bg-blue-200 transition-colors"
                      title="Edit karein"
                    >
                      <Edit2 size={13} className="text-blue-600" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Value area */}
            {field.type === 'textarea' ? (
              <div
                className={`
                  w-full min-h-[64px] rounded-xl px-3 py-2 text-sm font-medium leading-relaxed
                  ${isFilled ? 'text-gray-900 bg-white/60' : 'text-gray-400 italic'}
                `}
              >
                {field.value || field.placeholder || 'यहाँ लिखा जाएगा...'}
              </div>
            ) : (
              <div
                className={`
                  w-full h-11 rounded-xl px-3 flex items-center text-sm font-semibold
                  ${
                    isFilled
                      ? 'text-gray-900'
                      : isActive
                      ? 'text-gray-400 italic'
                      : 'text-gray-300'
                  }
                `}
              >
                {field.value || (isActive ? '🎙️ बोलिए...' : field.placeholder || '—')}
              </div>
            )}

            {/* Active indicator */}
            {isActive && !isFilled && !isBeingEdited && (
              <div className="mt-2 flex items-center gap-1.5">
                <div
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: formColor }}
                />
                <span className="text-xs font-medium" style={{ color: formColor }}>
                  अभी यह field भरें
                </span>
              </div>
            )}

            {/* Editing indicator */}
            {isBeingEdited && (
              <div className="mt-2 flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                <span className="text-xs text-blue-600 font-medium">संपादित हो रहा है...</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
