"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  ArrowRight,
  Award,
  Eye,
  EyeOff,
  Flag,
  Mountain,
  Pencil,
  PlusCircle,
  RotateCcw,
  Trash2,
  Watch,
} from "lucide-react";
import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import type {
  MilestoneCategory,
  MilestoneTimelineItem,
} from "@/lib/training/milestones";
import { ProgressSubnav } from "@/components/progress/progress-subnav";
import { Button } from "@/components/ui/button";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "@/components/ui/toast";

interface MilestonesViewProps {
  visible: MilestoneTimelineItem[];
  hidden: MilestoneTimelineItem[];
  activitiesForLink: Array<{
    id: string;
    dateIso: string;
    label: string;
  }>;
  todayIso: string;
  raceCount: number;
}

const CATEGORY_LABELS: Record<MilestoneCategory, string> = {
  first_run: "Lari Pertama",
  first_5k: "5K Pertama",
  first_10k: "10K Pertama",
  first_21k: "Half Marathon",
  first_42k: "Marathon",
  first_trail: "Lari Trail",
  longest_run: "Jarak Terjauh",
  pb_5k: "Rekor 5K",
  pb_10k: "Rekor 10K",
  pb_21k: "Rekor 21K",
  consistency: "Konsistensi",
  custom: "Catatan Pribadi",
};

const MANUAL_CATEGORY_OPTIONS = [
  { value: "custom", label: "Pencapaian Pribadi Lainnya" },
  { value: "first_5k", label: "5K Pertama" },
  { value: "first_10k", label: "10K Pertama" },
  { value: "first_21k", label: "Half Marathon Pertama" },
  { value: "first_42k", label: "Marathon Pertama" },
  { value: "first_trail", label: "Trail Pertama" },
  { value: "longest_run", label: "Rekor Jarak Terjauh" },
];

export function MilestonesView({
  visible,
  hidden,
  activitiesForLink,
  todayIso,
  raceCount,
}: MilestonesViewProps) {
  const router = useRouter();
  const [showHidden, setShowHidden] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingItem, setEditingItem] =
    React.useState<MilestoneTimelineItem | null>(null);

  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState<MilestoneCategory>("custom");
  const [achievedDate, setAchievedDate] = React.useState(todayIso);
  const [description, setDescription] = React.useState("");
  const [sourceActivityId, setSourceActivityId] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const watchCount = React.useMemo(
    () => visible.filter((m) => m.sourceType === "watch").length,
    [visible],
  );
  const manualCount = React.useMemo(
    () => visible.filter((m) => m.sourceType === "manual").length,
    [visible],
  );

  const activityOptions = React.useMemo(
    () => [
      { value: "", label: "Tanpa tautan aktivitas" },
      ...activitiesForLink.map((a) => ({
        value: a.id,
        label: a.label,
      })),
    ],
    [activitiesForLink],
  );

  const openAddSheet = () => {
    setEditingItem(null);
    setTitle("");
    setCategory("custom");
    setAchievedDate(todayIso);
    setDescription("");
    setSourceActivityId("");
    setSheetOpen(true);
  };

  const openEditSheet = (item: MilestoneTimelineItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setCategory(item.category);
    setAchievedDate(item.achievedDate);
    setDescription(item.description ?? "");
    setSourceActivityId(item.sourceActivityId ?? "");
    setSheetOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (title.trim().length < 2) {
      toast.error("Judul pencapaian minimal 2 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = editingItem
        ? {
            milestoneKey: editingItem.milestoneKey,
            category,
            title: title.trim(),
            description: description.trim() || null,
            achievedDate,
            sourceActivityId: sourceActivityId || null,
            sourceType: editingItem.sourceType,
            isHidden: editingItem.isHidden,
          }
        : {
            category,
            title: title.trim(),
            description: description.trim() || null,
            achievedDate,
            sourceActivityId: sourceActivityId || null,
            sourceType: "manual",
            isHidden: false,
          };

      const res = await fetch("/api/progress/milestones", {
        method: editingItem ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan pencapaian.");
        return;
      }

      toast.success(
        editingItem
          ? "Pencapaian berhasil diperbarui."
          : "Pencapaian pribadi berhasil ditambahkan.",
      );
      setSheetOpen(false);
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleHide = async (
    item: MilestoneTimelineItem,
    nextHidden: boolean,
  ) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/progress/milestones", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          milestoneKey: item.milestoneKey,
          category: item.category,
          title: item.title,
          description: item.description,
          achievedDate: item.achievedDate,
          sourceActivityId: item.sourceActivityId,
          sourceType: item.sourceType,
          isHidden: nextHidden,
        }),
      });
      if (!res.ok) {
        toast.error("Gagal mengubah status tampilan pencapaian.");
        return;
      }
      toast.success(
        nextHidden
          ? "Pencapaian disembunyikan (aktivitas asli tetap aman)."
          : "Pencapaian ditampilkan kembali.",
      );
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOrReset = async (item: MilestoneTimelineItem) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/progress/milestones", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milestoneKey: item.milestoneKey }),
      });
      if (!res.ok) {
        toast.error("Gagal memproses permintaan.");
        return;
      }
      toast.success(
        item.isManual
          ? "Pencapaian manual dihapus (aktivitas asli tetap aman)."
          : "Koreksi dikembalikan ke deteksi otomatis.",
      );
      setSheetOpen(false);
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <Toaster />
      <ProgressSubnav
        active="milestones"
        raceCount={raceCount}
        milestoneCount={visible.length}
      />

      {/* Hero Summary */}
      <HeroSpotlight variant="accent" className="space-y-3">
        <StickerChip variant="volt" size="sm">
          Catatan Perjalanan Lari
        </StickerChip>

        <h2 className="font-display text-2xl font-extrabold text-foreground sm:text-3xl">
          {visible.length > 0
            ? `${visible.length} pencapaian pribadi tercatat`
            : "Belum ada pencapaian tercatat"}
        </h2>

        <p className="max-w-3xl font-sans text-sm leading-relaxed text-muted">
          Lini masa pribadi dari riwayat terverifikasi jam tangan dan catatan
          manual Anda—tanpa poin, level, atau tekanan streak harian.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <div className="grid grid-cols-3 gap-6">
            <div>
              <p className="font-sans text-xs text-muted">Total Tampil</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-foreground tabular-nums">
                {visible.length}
              </p>
            </div>
            <div>
              <p className="font-sans text-xs text-muted">Dari Jam Tangan</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-accent tabular-nums">
                {watchCount}
              </p>
            </div>
            <div>
              <p className="font-sans text-xs text-muted">Catat Manual</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-foreground tabular-nums">
                {manualCount}
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            size="default"
            onClick={openAddSheet}
            className="gap-2"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Catat Pencapaian Manual
          </Button>
        </div>
      </HeroSpotlight>

      {/* Chronological Timeline */}
      <section
        aria-label="Lini masa pencapaian pribadi"
        className="space-y-4 border-t border-border pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-foreground">
              Lini Masa Kronologis
            </h2>
            <p className="font-sans text-xs text-muted">
              Menyembunyikan atau mengoreksi pencapaian tidak akan menghapus
              aktivitas lari asli Anda.
            </p>
          </div>
          {hidden.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHidden((prev) => !prev)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 font-sans text-xs font-semibold text-muted transition-colors hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              {showHidden ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {showHidden
                ? "Tutup Tersembunyi"
                : `Lihat Disembunyikan (${hidden.length})`}
            </button>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface-2 p-6 font-sans text-sm text-muted">
            Belum ada pencapaian lari yang terdeteksi. Sinkronkan jam tangan
            atau tambahkan pencapaian pribadi secara manual di atas.
          </div>
        ) : (
          <div className="relative space-y-4 pl-6 before:absolute before:top-2 before:bottom-2 before:left-2.5 before:w-px before:bg-border">
            {visible.map((item) => {
              const Icon =
                item.category === "first_trail"
                  ? Mountain
                  : item.isManual
                    ? Flag
                    : Award;
              return (
                <article
                  key={item.milestoneKey}
                  className="relative rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
                >
                  <span
                    className={`absolute top-5 -left-[22px] flex h-4 w-4 items-center justify-center rounded-full border border-border ${
                      item.isManual
                        ? "bg-surface-3 text-foreground"
                        : "bg-accent text-on-primary"
                    }`}
                    aria-hidden="true"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  </span>

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StickerChip
                          variant={item.isManual ? "outline" : "easy"}
                          size="sm"
                        >
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          {CATEGORY_LABELS[item.category]}
                        </StickerChip>
                        <StickerChip
                          variant={
                            item.sourceType === "watch" ? "volt" : "default"
                          }
                          size="sm"
                        >
                          {item.sourceType === "watch" && (
                            <Watch className="h-3 w-3" aria-hidden="true" />
                          )}
                          {item.sourceLabel}
                        </StickerChip>
                        {item.isCorrected && (
                          <StickerChip variant="warning" size="sm">
                            Dikoreksi
                          </StickerChip>
                        )}
                        <span className="font-sans text-xs text-muted">
                          {formatIsoDateShortId(item.achievedDate)}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold text-foreground">
                        {item.title}
                      </h3>

                      {item.metricSummary && (
                        <p className="font-sans text-sm font-semibold text-accent tabular-nums">
                          {item.metricSummary}
                        </p>
                      )}

                      {item.description && (
                        <p className="font-sans text-xs leading-relaxed text-muted">
                          {item.description}
                        </p>
                      )}

                      {item.sourceActivityId && (
                        <div className="pt-1">
                          <Link
                            href={`/progress/compare?a=${item.sourceActivityId}`}
                            className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-accent hover:underline"
                          >
                            Buka di Perbandingan Sesi
                            <ArrowRight
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSheet(item)}
                        disabled={submitting}
                        aria-label={`Koreksi ${item.title}`}
                        title="Koreksi pencapaian"
                        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHide(item, true)}
                        disabled={submitting}
                        aria-label={`Sembunyikan ${item.title}`}
                        title="Sembunyikan pencapaian"
                        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-muted transition-colors hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                      >
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Hidden Milestones Drawer Section */}
      {showHidden && hidden.length > 0 && (
        <section
          aria-label="Pencapaian yang disembunyikan"
          className="space-y-3 border-t border-border pt-6"
        >
          <h3 className="font-display text-sm font-bold text-muted">
            Pencapaian Disembunyikan ({hidden.length})
          </h3>
          <div className="space-y-2">
            {hidden.map((item) => (
              <div
                key={item.milestoneKey}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-3.5"
              >
                <div>
                  <p className="font-sans text-sm font-semibold text-foreground">
                    {item.title}
                  </p>
                  <p className="font-sans text-xs text-muted">
                    {formatIsoDateShortId(item.achievedDate)} ·{" "}
                    {item.sourceLabel}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleToggleHide(item, false)}
                >
                  Tampilkan Kembali
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Milestone Sheet */}
      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={
          editingItem ? "Koreksi Pencapaian Pribadi" : "Catat Pencapaian Manual"
        }
      >
        <div className="mb-4 space-y-1 pr-10">
          <h3 className="font-display text-lg font-extrabold text-foreground">
            {editingItem
              ? "Koreksi Pencapaian Pribadi"
              : "Catat Pencapaian Manual"}
          </h3>
          <p className="font-sans text-xs leading-relaxed text-muted">
            Perubahan hanya memengaruhi lini masa pencapaian ini dan tidak
            pernah menghapus data aktivitas asli Anda.
          </p>
        </div>
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            id="milestone-title"
            label="Judul Pencapaian"
            placeholder="Contoh: Finis Half Marathon Perdana tanpa cedera"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="milestone-category"
                className="block font-sans text-xs font-semibold text-muted"
              >
                Kategori
              </label>
              <CustomDropdown
                id="milestone-category"
                ariaLabel="Kategori pencapaian"
                value={category}
                options={MANUAL_CATEGORY_OPTIONS}
                onChange={(val) => setCategory(val as MilestoneCategory)}
              />
            </div>
            <DatePicker
              id="milestone-date"
              label="Tanggal Pencapaian"
              value={achievedDate}
              maxDate={todayIso}
              onChange={setAchievedDate}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="milestone-source-activity"
              className="block font-sans text-xs font-semibold text-muted"
            >
              Tautkan ke Aktivitas (Opsional)
            </label>
            <CustomDropdown
              id="milestone-source-activity"
              ariaLabel="Tautkan aktivitas sumber"
              searchable
              searchPlaceholder="Cari tanggal atau jarak..."
              value={sourceActivityId}
              options={activityOptions}
              onChange={setSourceActivityId}
            />
          </div>

          <Textarea
            id="milestone-description"
            label="Catatan Singkat (Opsional)"
            placeholder="Ceritakan konteks rute, kondisi cuaca, atau perasaan saat mencapainya"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editingItem &&
            (editingItem.isManual || editingItem.isCorrected) ? (
              <Button
                type="button"
                variant="danger"
                size="default"
                disabled={submitting}
                onClick={() => handleDeleteOrReset(editingItem)}
                className="gap-1.5"
              >
                {editingItem.isManual ? (
                  <>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Hapus Catatan
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Reset Otomatis
                  </>
                )}
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="default"
                onClick={() => setSheetOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="default"
                disabled={submitting}
              >
                {submitting ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
