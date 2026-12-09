import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  FACTORY_PRESETS,
  type PresetActionResult,
  type UserPresetRecord,
} from '../types/plugin';

interface PresetBarProps {
  presetName: string;
  isPresetDirty: boolean;
  userPresets: UserPresetRecord[];
  onRefreshUserPresets: () => Promise<void>;
  onSelectFactoryPreset: (index: number) => void;
  onSelectUserPreset: (name: string) => Promise<PresetActionResult>;
  onSaveUserPreset: (name: string) => Promise<PresetActionResult>;
  onDeleteUserPreset: (name: string) => Promise<PresetActionResult>;
}

type PresetItemRef =
  | { kind: 'user'; name: string }
  | { kind: 'factory'; name: string; index: number };

export const PresetBar: React.FC<PresetBarProps> = ({
  presetName,
  isPresetDirty,
  userPresets,
  onRefreshUserPresets,
  onSelectFactoryPreset,
  onSelectUserPreset,
  onSaveUserPreset,
  onDeleteUserPreset,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingOverwriteName, setPendingOverwriteName] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const saveInputRef = useRef<HTMLInputElement | null>(null);

  const activeUserPreset = useMemo(
    () => userPresets.find((p) => p.name.toLowerCase() === presetName.trim().toLowerCase()) ?? null,
    [userPresets, presetName]
  );

  const isUserPresetActive = activeUserPreset !== null;

  const flatPresetList = useMemo<PresetItemRef[]>(() => {
    const items: PresetItemRef[] = [];
    userPresets.forEach((p) => items.push({ kind: 'user', name: p.name }));
    FACTORY_PRESETS.forEach((p, idx) => items.push({ kind: 'factory', name: p.name, index: idx }));
    return items;
  }, [userPresets]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  // Focus input when Save dialog opens & allow Escape to dismiss modals
  useEffect(() => {
    if (saveDialogOpen && !pendingOverwriteName) {
      const id = window.setTimeout(() => {
        saveInputRef.current?.focus();
        saveInputRef.current?.select();
      }, 20);
      return () => window.clearTimeout(id);
    }
  }, [saveDialogOpen, pendingOverwriteName]);

  useEffect(() => {
    if (!saveDialogOpen && !deleteDialogOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        if (pendingOverwriteName) {
          setPendingOverwriteName(null);
        } else {
          setSaveDialogOpen(false);
          setDeleteDialogOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [saveDialogOpen, deleteDialogOpen, pendingOverwriteName, isBusy]);

  const handleToggleMenu = () => {
    const next = !menuOpen;
    setMenuOpen(next);
    if (next) {
      void onRefreshUserPresets();
    }
  };

  const handleStep = (dir: -1 | 1) => {
    if (flatPresetList.length === 0) return;
    const currentIdx = flatPresetList.findIndex(
      (item) => item.name.toLowerCase() === presetName.trim().toLowerCase()
    );
    const nextIdx =
      currentIdx < 0
        ? 0
        : (currentIdx + dir + flatPresetList.length) % flatPresetList.length;
    const target = flatPresetList[nextIdx];
    if (target.kind === 'factory') {
      onSelectFactoryPreset(target.index);
    } else {
      void onSelectUserPreset(target.name);
    }
  };

  const handleOpenSaveDialog = () => {
    setMenuOpen(false);
    setSaveError(null);
    setPendingOverwriteName(null);
    setSaveNameInput(isUserPresetActive ? activeUserPreset.name : '');
    setSaveDialogOpen(true);
    void onRefreshUserPresets();
  };

  const executeSave = async (targetName: string) => {
    setIsBusy(true);
    setSaveError(null);
    try {
      const res = await onSaveUserPreset(targetName);
      if (res.ok) {
        setSaveDialogOpen(false);
        setPendingOverwriteName(null);
      } else {
        setPendingOverwriteName(null);
        setSaveError(res.error ?? 'Could not save preset.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveNameInput.trim();
    if (!trimmed) {
      setSaveError('Please enter a name for your preset.');
      return;
    }

    const collidesFactory = FACTORY_PRESETS.some(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (collidesFactory) {
      setSaveError('Factory preset names are protected. Please choose a different name.');
      return;
    }

    const existingUser = userPresets.find(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingUser) {
      setSaveError(null);
      setPendingOverwriteName(existingUser.name);
      return;
    }

    void executeSave(trimmed);
  };

  const handleOpenDeleteDialog = () => {
    if (!isUserPresetActive) return;
    setMenuOpen(false);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!activeUserPreset) return;
    setIsBusy(true);
    setDeleteError(null);
    try {
      const res = await onDeleteUserPreset(activeUserPreset.name);
      if (res.ok) {
        setDeleteDialogOpen(false);
      } else {
        setDeleteError(res.error ?? 'Could not delete preset.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <div ref={dropdownRef} className="relative flex items-center gap-1 shrink-0">
        {/* Step Previous */}
        <button
          type="button"
          onClick={() => handleStep(-1)}
          aria-label="Previous preset"
          title="Previous preset"
          className="h-6 w-5 flex items-center justify-center rounded border border-[#C6BBA7]/80 bg-[#FAF7F1] hover:bg-[#EAE3D5] text-[#2B4054] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4A7396]"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {/* Preset Selector Dropdown Trigger */}
        <button
          type="button"
          onClick={handleToggleMenu}
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-label={`Select preset: ${presetName}${isPresetDirty ? ' (modified)' : ''}`}
          className="h-6 px-2 flex items-center justify-between gap-1.5 rounded border border-[#C6BBA7]/85 bg-[#FAF7F1] hover:bg-[#EFE9DC] text-[#1A2938] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4A7396] min-w-[132px] max-w-[158px]"
        >
          <span className="truncate font-mono text-[10px] font-medium tracking-[0.01em] text-left">
            {presetName}
            {isPresetDirty ? ' *' : ''}
          </span>
          <ChevronDown
            className={`w-3 h-3 text-[#4C6276] shrink-0 transition-transform duration-150 ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Step Next */}
        <button
          type="button"
          onClick={() => handleStep(1)}
          aria-label="Next preset"
          title="Next preset"
          className="h-6 w-5 flex items-center justify-center rounded border border-[#C6BBA7]/80 bg-[#FAF7F1] hover:bg-[#EAE3D5] text-[#2B4054] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4A7396]"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        {/* Save Preset Button */}
        <button
          type="button"
          onClick={handleOpenSaveDialog}
          aria-label="Save user preset"
          title="Save Preset"
          className="h-6 w-6 flex items-center justify-center rounded border border-[#A5BCD0] bg-[#E3EDF5] hover:bg-[#D2E2EE] text-[#1E364D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4A7396]"
        >
          <Save className="w-3 h-3" />
        </button>

        {/* Delete Preset Button (User Presets Only) */}
        <button
          type="button"
          onClick={handleOpenDeleteDialog}
          disabled={!isUserPresetActive}
          aria-label={
            isUserPresetActive
              ? `Delete user preset ${activeUserPreset.name}`
              : 'Factory presets cannot be deleted'
          }
          title={
            isUserPresetActive
              ? `Delete "${activeUserPreset.name}"`
              : 'Factory presets are protected'
          }
          className={`h-6 w-6 flex items-center justify-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4A7396] ${
            isUserPresetActive
              ? 'border-[#D5B6B6] bg-[#FAF1F1] hover:bg-[#F3DFDF] text-[#9E3333] cursor-pointer'
              : 'border-[#D6CFC2]/70 bg-[#EFEBE3]/60 text-[#97A4B0] cursor-not-allowed'
          }`}
        >
          <Trash2 className="w-3 h-3" />
        </button>

        {/* Grouped Preset Dropdown Menu */}
        {menuOpen && (
          <div
            role="listbox"
            aria-label="Presets"
            className="absolute right-0 bottom-8 z-40 w-[238px] max-h-[248px] overflow-y-auto rounded-[10px] border border-[#B8C8D6] bg-[#FAF7F1] shadow-[0_14px_30px_-8px_rgba(20,34,48,0.34)] py-1.5"
          >
            {/* User Presets Section */}
            <div className="px-2.5 pt-1 pb-1 flex items-center justify-between">
              <span className="text-[9.5px] font-semibold tracking-[0.12em] text-[#4C6276]">
                USER PRESETS
              </span>
              <span className="font-mono text-[9.5px] tabular-nums text-[#738799]">
                {userPresets.length}
              </span>
            </div>

            {userPresets.length === 0 ? (
              <div className="px-2.5 py-1.5 text-[10.5px] text-[#6E8091] italic">
                No saved user presets yet
              </div>
            ) : (
              userPresets.map((preset) => {
                const isSelected =
                  preset.name.toLowerCase() === presetName.trim().toLowerCase();
                return (
                  <button
                    key={preset.name}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setMenuOpen(false);
                      void onSelectUserPreset(preset.name);
                    }}
                    className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#DCE8F1] text-[#162433] font-semibold'
                        : 'text-[#1E3142] hover:bg-[#EFE9DC]'
                    }`}
                  >
                    <span className="truncate font-mono text-[10.5px]">{preset.name}</span>
                    {isSelected && <Check className="w-3 h-3 text-[#3E678A] shrink-0" />}
                  </button>
                );
              })
            )}

            <div className="my-1.5 border-t border-[#DFD7C8]" />

            {/* Factory Presets Section */}
            <div className="px-2.5 pt-0.5 pb-1">
              <span className="text-[9.5px] font-semibold tracking-[0.12em] text-[#4C6276]">
                FACTORY PRESETS
              </span>
            </div>

            {FACTORY_PRESETS.map((preset, idx) => {
              const isSelected =
                !isUserPresetActive &&
                preset.name.toLowerCase() === presetName.trim().toLowerCase();
              return (
                <button
                  key={preset.name}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectFactoryPreset(idx);
                  }}
                  className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-[11px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#DCE8F1] text-[#162433] font-semibold'
                      : 'text-[#1E3142] hover:bg-[#EFE9DC]'
                  }`}
                >
                  <span className="truncate font-mono text-[10.5px]">{preset.name}</span>
                  {isSelected && <Check className="w-3 h-3 text-[#3E678A] shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Save Preset / Overwrite Confirmation Modal */}
      {saveDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#152230]/45 backdrop-blur-[2px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isBusy) {
              setSaveDialogOpen(false);
              setPendingOverwriteName(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-preset-title"
            className="w-full max-w-[360px] rounded-[14px] border border-[#B5C7D6] bg-[#F7F3EB] shadow-[0_24px_48px_-12px_rgba(16,28,42,0.42)] p-5 text-[#1A2938]"
          >
            {!pendingOverwriteName ? (
              <form onSubmit={handleSaveSubmit}>
                <div className="flex items-center justify-between mb-3">
                  <h2 id="save-preset-title" className="text-sm font-semibold tracking-tight">
                    Save User Preset
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSaveDialogOpen(false)}
                    disabled={isBusy}
                    aria-label="Close save dialog"
                    className="p-1 rounded-md text-[#556B80] hover:text-[#1A2938] hover:bg-[#E7E0D3] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <label
                  htmlFor="preset-name-input"
                  className="block text-xs text-[#44596E] mb-1.5"
                >
                  Preset name
                </label>
                <input
                  id="preset-name-input"
                  ref={saveInputRef}
                  type="text"
                  maxLength={64}
                  value={saveNameInput}
                  onChange={(e) => {
                    setSaveNameInput(e.target.value);
                    if (saveError) setSaveError(null);
                  }}
                  placeholder="e.g. Dusk Tape Horizon"
                  className="w-full px-3 py-2 rounded-lg border border-[#C3B8A4] bg-white text-sm text-[#1A2938] placeholder:text-[#8E9CA8] focus:outline-none focus:ring-2 focus:ring-[#4A7396] focus:border-[#4A7396]"
                />

                {saveError && (
                  <p className="mt-2 text-xs text-[#A33030]" role="alert">
                    {saveError}
                  </p>
                )}

                <div className="mt-4 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveDialogOpen(false)}
                    disabled={isBusy}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#44596E] hover:text-[#1A2938] bg-[#EAE3D5] hover:bg-[#E0D8C7] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#3C6487] hover:bg-[#2F5270] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? 'Saving...' : 'Save Preset'}
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <h2 id="save-preset-title" className="text-sm font-semibold tracking-tight mb-2">
                  Overwrite existing preset?
                </h2>
                <p className="text-xs text-[#44596E] leading-relaxed">
                  A user preset named{' '}
                  <span className="font-semibold text-[#1A2938]">
                    &ldquo;{pendingOverwriteName}&rdquo;
                  </span>{' '}
                  already exists. Are you sure you want to overwrite it with your current Decay
                  Delay settings?
                </p>

                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingOverwriteName(null)}
                    disabled={isBusy}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#44596E] hover:text-[#1A2938] bg-[#EAE3D5] hover:bg-[#E0D8C7] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void executeSave(saveNameInput.trim())}
                    disabled={isBusy}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#3C6487] hover:bg-[#2F5270] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? 'Saving...' : 'Overwrite'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Preset Confirmation Pop-Up */}
      {deleteDialogOpen && activeUserPreset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#152230]/45 backdrop-blur-[2px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isBusy) {
              setDeleteDialogOpen(false);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-preset-title"
            className="w-full max-w-[360px] rounded-[14px] border border-[#D4B8B8] bg-[#F7F3EB] shadow-[0_24px_48px_-12px_rgba(16,28,42,0.42)] p-5 text-[#1A2938]"
          >
            <h2 id="delete-preset-title" className="text-sm font-semibold tracking-tight mb-2">
              Delete user preset?
            </h2>
            <p className="text-xs text-[#44596E] leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-[#1A2938]">
                &ldquo;{activeUserPreset.name}&rdquo;
              </span>
              ? This will remove the preset file from disk and cannot be undone.
            </p>

            {deleteError && (
              <p className="mt-2 text-xs text-[#A33030]" role="alert">
                {deleteError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={isBusy}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#44596E] hover:text-[#1A2938] bg-[#EAE3D5] hover:bg-[#E0D8C7] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isBusy}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#A93535] hover:bg-[#8E2A2A] transition-colors cursor-pointer disabled:opacity-60"
              >
                {isBusy ? 'Deleting...' : 'Delete Preset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
