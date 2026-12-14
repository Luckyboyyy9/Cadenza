import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import { Sheet } from "@/components/ui/sheet";

describe("Sheet Portals (DatePicker & CustomDropdown inside modal drawer)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
  });

  it("navigates to previous months in DatePicker when inside an open Sheet", async () => {
    const onDateChange = vi.fn();

    await act(async () => {
      root.render(
        <Sheet open={true} onOpenChange={vi.fn()} title="Test Modal">
          <DatePicker
            id="modal-race-date"
            label="Tanggal Lomba"
            maxDate="2026-12-14"
            value="2026-12-14"
            onChange={onDateChange}
          />
        </Sheet>,
      );
    });

    const trigger = document.getElementById(
      "modal-race-date",
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger!.click();
    });

    const drawerContent = document.querySelector('[aria-modal="true"]');
    const calendarDialog = document.querySelector(
      '[role="dialog"][aria-label="Pilih tanggal"]',
    );
    expect(drawerContent).not.toBeNull();
    expect(calendarDialog).not.toBeNull();
    // Critical: calendar portal must live inside Drawer.Content so modal FocusScope & pointer-events allow clicks
    expect(drawerContent!.contains(calendarDialog)).toBe(true);
    expect(calendarDialog!.textContent).toContain("Desember 2026");

    const prevMonthBtn = calendarDialog!.querySelector(
      'button[aria-label="Bulan sebelumnya"]',
    ) as HTMLButtonElement | null;
    expect(prevMonthBtn).not.toBeNull();

    await act(async () => {
      prevMonthBtn!.click();
    });

    expect(calendarDialog!.textContent).toContain("November 2026");

    const day20Btn = Array.from(
      calendarDialog!.querySelectorAll("button"),
    ).find((b) => b.textContent?.trim() === "20");
    expect(day20Btn).toBeDefined();

    await act(async () => {
      day20Btn!.click();
    });

    expect(onDateChange).toHaveBeenCalledWith("2026-11-20");
  });

  it("allows typing into CustomDropdown search input when inside an open Sheet", async () => {
    const onOptionChange = vi.fn();

    await act(async () => {
      root.render(
        <Sheet open={true} onOpenChange={vi.fn()} title="Test Dropdown Modal">
          <CustomDropdown
            searchable
            searchPlaceholder="Cari Borobudur, Maybank, Rinjani..."
            value="__custom__"
            options={[
              { value: "__custom__", label: "Event Lainnya / Input Sendiri" },
              {
                value: "maybank",
                label: "Maybank Marathon",
                subtitle: "Gianyar, Bali",
              },
              {
                value: "borobudur",
                label: "Bank Jateng Borobudur Marathon",
                subtitle: "Magelang",
              },
            ]}
            onChange={onOptionChange}
            ariaLabel="Pilih event lari dari katalog"
          />
        </Sheet>,
      );
    });

    const trigger = document.querySelector(
      'button[aria-haspopup="listbox"]',
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger!.click();
    });

    const drawerContent = document.querySelector('[aria-modal="true"]');
    const listbox = document.querySelector('[role="listbox"]');
    expect(drawerContent).not.toBeNull();
    expect(listbox).not.toBeNull();
    // Critical: dropdown portal must live inside Drawer.Content so Radix FocusScope permits typing in the search input
    expect(drawerContent!.contains(listbox)).toBe(true);

    const searchInput = listbox!.querySelector(
      'input[type="text"]',
    ) as HTMLInputElement | null;
    expect(searchInput).not.toBeNull();

    await act(async () => {
      const nativeInputSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      nativeInputSetter?.call(searchInput, "Maybank");
      searchInput!.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const visibleOptions = Array.from(
      listbox!.querySelectorAll('[role="option"]'),
    );
    expect(visibleOptions).toHaveLength(1);
    expect(visibleOptions[0]?.textContent).toContain("Maybank Marathon");
  });
});
