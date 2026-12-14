"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useSheetPortalContainer } from "@/components/ui/sheet";

export interface DropdownOption {
  value: string;
  label: string;
  subtitle?: string;
  icon?: React.ReactNode;
}

export interface CustomDropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: "sm" | "md";
  align?: "left" | "right";
  icon?: React.ReactNode;
  prefixLabel?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
}

/**
 * Reusable accessible portaled dropdown inspired by KORA's CustomDropdown.
 * Escapes card overflow-hidden clipping cleanly while keeping 44px touch targets
 * and full keyboard navigation (Arrow/Home/End/Enter/Esc).
 */
export function CustomDropdown({
  options,
  value,
  onChange,
  placeholder = "Pilih salah satu",
  className = "",
  searchable,
  searchPlaceholder = "Cari pilihan...",
  size = "md",
  align = "left",
  icon,
  prefixLabel,
  ariaLabel,
  id,
  disabled = false,
}: CustomDropdownProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [highlightedIndex, setHighlightedIndex] = React.useState(-1);
  const [menuPos, setMenuPos] = React.useState<{
    top: number;
    left: number;
    width: number;
    isAbsolute: boolean;
  } | null>(null);

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const sheetPortalHost = useSheetPortalContainer();

  const selectedOption = options.find((opt) => opt.value === value);
  const isSearchActive =
    searchable !== undefined ? searchable : options.length >= 8;

  const filteredOptions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q)),
    );
  }, [options, searchQuery]);

  const updateMenuPosition = React.useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 208), window.innerWidth - 24);
    const rawLeft = align === "right" ? rect.right - width : rect.left;
    const viewportLeft = Math.max(
      12,
      Math.min(rawLeft, window.innerWidth - width - 12),
    );
    const estHeight = Math.min(280, Math.max(130, options.length * 46 + 20));
    const openUp =
      rect.bottom + estHeight + 12 > window.innerHeight &&
      rect.top > estHeight + 12;
    const viewportTop = openUp
      ? Math.max(12, rect.top - estHeight - 6)
      : Math.min(rect.bottom + 6, window.innerHeight - estHeight - 12);

    if (sheetPortalHost) {
      const hostRect = sheetPortalHost.getBoundingClientRect();
      setMenuPos({
        top: viewportTop - hostRect.top,
        left: viewportLeft - hostRect.left,
        width,
        isAbsolute: true,
      });
    } else {
      setMenuPos({
        top: viewportTop,
        left: viewportLeft,
        width,
        isAbsolute: false,
      });
    }
  }, [align, options.length, sheetPortalHost]);

  React.useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleReposition = () => updateMenuPosition();

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updateMenuPosition]);

  function openMenu() {
    if (disabled) return;
    setSearchQuery("");
    const idx = options.findIndex((o) => o.value === value);
    setHighlightedIndex(idx >= 0 ? idx : options.length > 0 ? 0 : -1);
    updateMenuPosition();
    setIsOpen(true);
    if (isSearchActive) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }

  function handleSelect(val: string, restoreFocus = false) {
    onChange(val);
    setIsOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) =>
          prev <= 0 ? filteredOptions.length - 1 : prev - 1,
        );
      }
    } else if (e.key === "Home") {
      e.preventDefault();
      if (filteredOptions.length > 0) setHighlightedIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex(filteredOptions.length - 1);
      }
    } else if (
      e.key === "Enter" &&
      highlightedIndex >= 0 &&
      highlightedIndex < filteredOptions.length
    ) {
      e.preventDefault();
      handleSelect(filteredOptions[highlightedIndex].value, true);
    }
  }

  const sizeClass =
    size === "sm"
      ? "min-h-[44px] px-3 py-2 text-xs rounded-xl"
      : "min-h-[48px] px-3.5 py-2.5 text-sm rounded-xl";

  const portalTarget =
    sheetPortalHost ?? (typeof document !== "undefined" ? document.body : null);

  const portalMenu =
    isOpen && menuPos && portalTarget
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel || placeholder}
            data-vaul-no-drag=""
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: menuPos.isAbsolute ? "absolute" : "fixed",
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              zIndex: 1200,
            }}
            className="pointer-events-auto rounded-2xl border border-border-strong/30 bg-surface p-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-xl"
          >
            {isSearchActive ? (
              <div className="relative mb-1.5 border-b border-border pb-1.5">
                <Search
                  className="pointer-events-none absolute top-3 left-2.5 h-3.5 w-3.5 text-muted"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onKeyDown={(e) => {
                    if (e.key === "Home" || e.key === "End") {
                      e.stopPropagation();
                    }
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="min-h-[40px] w-full rounded-xl border border-border bg-surface-2 py-2 pr-8 pl-8 text-xs text-foreground placeholder:text-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => setSearchQuery("")}
                    className="absolute top-1 right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="max-h-56 space-y-0.5 overflow-y-auto">
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-muted">
                  Tidak ada pilihan ditemukan
                </p>
              ) : (
                filteredOptions.map((option, idx) => {
                  const isSelected = option.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelect(option.value)}
                      className={`flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs ${
                        isSelected
                          ? "bg-primary/15 font-semibold text-primary"
                          : isHighlighted
                            ? "bg-surface-2 text-foreground"
                            : "text-foreground hover:bg-surface-2"
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        {option.icon ? (
                          <span className="shrink-0" aria-hidden="true">
                            {option.icon}
                          </span>
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{option.label}</span>
                          {option.subtitle ? (
                            <span className="block truncate text-[11px] text-muted">
                              {option.subtitle}
                            </span>
                          ) : null}
                        </span>
                      </span>

                      {isSelected ? (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          portalTarget,
        )
      : null;

  return (
    <div onKeyDown={handleKeyDown} className={`relative w-full ${className}`}>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 border border-border-strong/25 bg-surface-2 font-sans font-medium text-foreground shadow-xs hover:border-border-strong/50 hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${sizeClass}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {icon ? (
            <span className="shrink-0 text-muted" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          {prefixLabel ? (
            <span className="shrink-0 text-muted">{prefixLabel}</span>
          ) : null}
          {selectedOption ? (
            <>
              {selectedOption.icon ? (
                <span className="shrink-0" aria-hidden="true">
                  {selectedOption.icon}
                </span>
              ) : null}
              <span className="truncate font-semibold text-foreground">
                {selectedOption.label}
              </span>
            </>
          ) : (
            <span className="truncate text-muted">{placeholder}</span>
          )}
        </span>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
            isOpen ? "rotate-180 text-primary" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {portalMenu}
    </div>
  );
}
