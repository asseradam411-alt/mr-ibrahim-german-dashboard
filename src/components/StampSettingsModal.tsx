import React, { useRef, useState } from 'react';
import { RotateCcw, Stamp, Trash2, Upload, X } from 'lucide-react';
import {
  STAMP_INK_PALETTE,
  createDefaultSecondaryStamp,
  createDefaultTeacherStamp,
  resizeStampImageToDataUrl,
} from '../lib/stamp.ts';
import type { StampInkColor, StampStyle, TeacherStampConfig } from '../lib/types.ts';
import { TeacherStampBadge } from './TeacherStampBadge.tsx';

interface StampSettingsModalProps {
  primaryStamp: TeacherStampConfig;
  secondaryStamp: TeacherStampConfig;
  ownerEmail?: string;
  onSave: (
    nextPrimary: TeacherStampConfig,
    nextSecondary: TeacherStampConfig
  ) => Promise<void>;
  onClose: () => void;
}

const INK_OPTIONS: StampInkColor[] = ['crimson', 'navy', 'gold', 'black'];

export const StampSettingsModal: React.FC<StampSettingsModalProps> = ({
  primaryStamp,
  secondaryStamp,
  ownerEmail,
  onSave,
  onClose,
}) => {
  const [activeSlot, setActiveSlot] = useState<'primary' | 'secondary'>('primary');
  const [draftPrimary, setDraftPrimary] = useState<TeacherStampConfig>(() => ({
    ...primaryStamp,
  }));
  const [draftSecondary, setDraftSecondary] = useState<TeacherStampConfig>(() => ({
    ...secondaryStamp,
  }));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentDraft = activeSlot === 'primary' ? draftPrimary : draftSecondary;

  const updateCurrentDraft = (
    updater: (prev: TeacherStampConfig) => TeacherStampConfig
  ) => {
    if (activeSlot === 'primary') {
      setDraftPrimary(updater);
    } else {
      setDraftSecondary(updater);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setUploading(true);
    try {
      const dataUrl = await resizeStampImageToDataUrl(file);
      updateCurrentDraft((prev) => ({
        ...prev,
        enabled: true,
        customImageDataUrl: dataUrl,
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not process the selected stamp image.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleResetDefaults = () => {
    setError('');
    setDraftPrimary(createDefaultTeacherStamp(ownerEmail));
    setDraftSecondary(createDefaultSecondaryStamp());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!draftPrimary.title.trim()) {
      setActiveSlot('primary');
      setError('Please enter a title for Stamp 1 (أسر أسلام).');
      return;
    }
    if (!draftSecondary.title.trim()) {
      setActiveSlot('secondary');
      setError('Please enter a title for Stamp 2 (yala_code).');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          ...draftPrimary,
          title: draftPrimary.title.trim().slice(0, 60),
          subtitle: draftPrimary.subtitle.trim().slice(0, 80),
          badgeText: draftPrimary.badgeText.trim().slice(0, 32),
        },
        {
          ...draftSecondary,
          title: draftSecondary.title.trim().slice(0, 60),
          subtitle: draftSecondary.subtitle.trim().slice(0, 80),
          badgeText: draftSecondary.badgeText.trim().slice(0, 32),
        }
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save stamp settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stamp-settings-title"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between sticky top-0 bg-zinc-900 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-950 border border-zinc-700 text-[#FFCE00] flex items-center justify-center">
              <Stamp className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="stamp-settings-title" className="text-base font-bold text-zinc-50">
                Official Stamps · الختمان الرسميان (أسر أسلام &amp; yala_code)
              </h2>
              <p className="text-xs text-zinc-400">
                Both stamps are printed automatically on Student ID Cards &amp; QR Sheets.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close stamp settings"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Dual Live Preview: Both stamps together on Dark UI and Printable Paper */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 flex flex-col items-center justify-center min-h-[150px] text-center">
              <p className="text-[11px] font-medium text-zinc-400 mb-3">
                Dark App Preview (Both Stamps)
              </p>
              <div className="flex items-center justify-center gap-4 flex-wrap">
                {draftPrimary.enabled && (
                  <TeacherStampBadge stamp={draftPrimary} size={86} onDarkBackground />
                )}
                {draftSecondary.enabled && (
                  <TeacherStampBadge stamp={draftSecondary} size={84} onDarkBackground />
                )}
                {!draftPrimary.enabled && !draftSecondary.enabled && (
                  <p className="text-xs text-zinc-500">Both stamps disabled</p>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-white border border-zinc-300 p-4 flex flex-col items-center justify-center min-h-[150px] text-center">
              <p className="text-[11px] font-medium text-zinc-500 mb-3">
                Printable ID Card / QR Sheet Preview
              </p>
              <div className="flex items-center justify-center gap-4 flex-wrap">
                {draftPrimary.enabled && (
                  <TeacherStampBadge
                    stamp={draftPrimary}
                    size={86}
                    onDarkBackground={false}
                  />
                )}
                {draftSecondary.enabled && (
                  <TeacherStampBadge
                    stamp={draftSecondary}
                    size={84}
                    onDarkBackground={false}
                  />
                )}
                {!draftPrimary.enabled && !draftSecondary.enabled && (
                  <p className="text-xs text-zinc-400">Both stamps disabled</p>
                )}
              </div>
            </div>
          </div>

          {/* Slot Switcher */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveSlot('primary')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                activeSlot === 'primary'
                  ? 'bg-[#C8102E]/15 border-[#C8102E] text-white'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800/60'
              }`}
            >
              <p className="text-[11px] font-mono text-zinc-400">Stamp 1 · الختم الأول</p>
              <p className="text-sm font-bold mt-0.5 truncate" dir="auto">
                {draftPrimary.title || 'أسر أسلام'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSlot('secondary')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                activeSlot === 'secondary'
                  ? 'bg-blue-600/15 border-blue-500 text-white'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800/60'
              }`}
            >
              <p className="text-[11px] font-mono text-zinc-400">Stamp 2 · الختم الثاني</p>
              <p className="text-sm font-bold font-mono mt-0.5 truncate">
                {draftSecondary.title || 'yala_code'}
              </p>
            </button>
          </div>

          {/* Enable Toggle for Selected Slot */}
          <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                Enable {activeSlot === 'primary' ? 'Stamp 1' : 'Stamp 2'} on Exports
              </p>
              <p className="text-xs text-zinc-400">
                Prints this seal onto exported Student ID Cards and QR Roster Sheets.
              </p>
            </div>
            <input
              type="checkbox"
              checked={currentDraft.enabled}
              onChange={(e) =>
                updateCurrentDraft((prev) => ({ ...prev, enabled: e.target.checked }))
              }
              className="w-4 h-4 accent-[#C8102E] cursor-pointer"
            />
          </label>

          {/* Upload Personal Stamp Image for Selected Slot */}
          <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-zinc-100">
                  Upload Custom Image for {activeSlot === 'primary' ? 'Stamp 1' : 'Stamp 2'}
                </p>
                <p className="text-xs text-zinc-400">
                  Optional transparent PNG, logo (like yala_code), or signature scan.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 border border-zinc-700 hover:border-[#FFCE00]/60 text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
                  <span>{uploading ? 'Processing...' : 'Upload PNG'}</span>
                </button>
                {currentDraft.customImageDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentDraft((prev) => ({
                        ...prev,
                        customImageDataUrl: undefined,
                      }))
                    }
                    aria-label="Remove uploaded stamp image"
                    className="px-2.5 py-2 rounded-lg text-xs font-medium bg-red-950/60 border border-red-800/70 text-red-300 hover:bg-red-900/60 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Built-in Vector Seal Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="stamp-title-input"
                className="block text-xs font-medium text-zinc-300 mb-1"
              >
                Stamp Name / Text *
              </label>
              <input
                id="stamp-title-input"
                type="text"
                maxLength={60}
                dir="auto"
                value={currentDraft.title}
                onChange={(e) =>
                  updateCurrentDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder={activeSlot === 'primary' ? 'أسر أسلام' : 'yala_code'}
                className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
              />
            </div>

            <div>
              <label
                htmlFor="stamp-subtitle-input"
                className="block text-xs font-medium text-zinc-300 mb-1"
              >
                Subtitle / Role
              </label>
              <input
                id="stamp-subtitle-input"
                type="text"
                maxLength={80}
                dir="auto"
                value={currentDraft.subtitle}
                onChange={(e) =>
                  updateCurrentDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                placeholder={
                  activeSlot === 'primary'
                    ? 'DEUTSCHLEHRER · DEUTSCHKURS'
                    : 'CODING & TECH ACADEMY'
                }
                className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
              />
            </div>

            <div>
              <label
                htmlFor="stamp-badge-input"
                className="block text-xs font-medium text-zinc-300 mb-1"
              >
                Seal Word / Tag
              </label>
              <input
                id="stamp-badge-input"
                type="text"
                maxLength={32}
                dir="auto"
                value={currentDraft.badgeText}
                onChange={(e) =>
                  updateCurrentDraft((prev) => ({ ...prev, badgeText: e.target.value }))
                }
                placeholder={activeSlot === 'primary' ? 'GEPRÜFT' : 'VERIFIED'}
                className="w-full px-3 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-300 mb-1.5">
                Stamp Shape
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['circular', 'rectangular'] as StampStyle[]).map((styleOption) => (
                  <button
                    key={styleOption}
                    type="button"
                    onClick={() =>
                      updateCurrentDraft((prev) => ({ ...prev, style: styleOption }))
                    }
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border capitalize cursor-pointer transition-colors ${
                      currentDraft.style === styleOption
                        ? 'bg-[#C8102E]/20 border-[#C8102E] text-white'
                        : 'bg-zinc-950 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {styleOption}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-300 mb-1.5">
                Stamp Ink Color
              </span>
              <div className="grid grid-cols-2 gap-2">
                {INK_OPTIONS.map((colorKey) => {
                  const meta = STAMP_INK_PALETTE[colorKey];
                  const active = currentDraft.inkColor === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() =>
                        updateCurrentDraft((prev) => ({ ...prev, inkColor: colorKey }))
                      }
                      className={`py-2 px-2.5 rounded-lg text-xs font-medium border flex items-center gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-zinc-800 border-[#FFCE00] text-zinc-50'
                          : 'bg-zinc-950 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: meta.stroke }}
                        className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                        aria-hidden="true"
                      />
                      <span className="truncate">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-800">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset (أسر أسلام &amp; yala_code)</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
              >
                {saving ? 'Saving Stamps...' : 'Save Both Stamps'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
