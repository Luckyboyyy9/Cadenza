import { SESSION_TYPE_LABELS } from "@/lib/i18n/training-ui";
import type { DbSessionRow } from "@/lib/training/dashboard";
import { addDaysIso } from "@/lib/training/date";
import { formatPaceSecPerKmId } from "@/lib/training/progress";
import type { HeartRateRange } from "@/types/training";

export const QUICK_COACH_QUESTIONS = [
  {
    key: "why_pace",
    label: "Kenapa pace segini?",
  },
  {
    key: "can_move_tomorrow",
    label: "Boleh digeser ke besok?",
  },
  {
    key: "session_goal",
    label: "Apa tujuan sesi ini?",
  },
  {
    key: "why_zone",
    label: "Kenapa zonanya segini?",
  },
  {
    key: "hot_weather",
    label: "Bagaimana kalau cuaca panas?",
  },
] as const;

export type QuickCoachQuestionKey =
  (typeof QUICK_COACH_QUESTIONS)[number]["key"];

export interface QuickQuestionAnswer {
  questionKey: QuickCoachQuestionKey;
  questionLabel: string;
  answer: string;
  source: "template" | "llm";
}

/**
 * FR-47: Deterministic coach answer generator for preset session questions.
 * Never mutates numbers or schedule state; "can_move_tomorrow" explains the
 * read-only validatePlan() result without executing the move.
 */
export function answerQuickCoachQuestionDeterministic(options: {
  questionKey: QuickCoachQuestionKey;
  session: DbSessionRow;
  hrTarget: HeartRateRange | null;
  moveTomorrowCheck: { allowed: boolean; reason?: string };
  phaseLabel: string;
}): QuickQuestionAnswer {
  const { questionKey, session, hrTarget, moveTomorrowCheck, phaseLabel } =
    options;
  const label =
    QUICK_COACH_QUESTIONS.find((q) => q.key === questionKey)?.label ??
    "Pertanyaan Coach";
  const typeLabel = SESSION_TYPE_LABELS[session.type] ?? session.type;

  const paceWindow =
    session.targetPaceLowS && session.targetPaceHighS
      ? `${formatPaceSecPerKmId(session.targetPaceLowS)} – ${formatPaceSecPerKmId(session.targetPaceHighS)}`
      : session.targetPaceLowS
        ? formatPaceSecPerKmId(session.targetPaceLowS)
        : null;

  switch (questionKey) {
    case "why_pace":
      return {
        questionKey,
        questionLabel: label,
        source: "template",
        answer: paceWindow
          ? `Rentang pace ${paceWindow} diturunkan dari Skor Kebugaran Lari dan target blok saat ini agar sesi ${typeLabel} di ${phaseLabel} memberi rangsangan pas tanpa membuat otot kewalahan.`
          : `Sesi ${typeLabel} ini lebih menekankan kendali Skala Usaha (${session.targetRpe ?? 4}/10) dan kenyamanan gerak daripada mengejar pace tertentu.`,
      };

    case "can_move_tomorrow": {
      const tomorrowIso = addDaysIso(session.date, 1);
      if (session.type === "race") {
        return {
          questionKey,
          questionLabel: label,
          source: "template",
          answer:
            "Sesi hari lomba tidak bisa digeser otomatis karena seluruh fase latihan mengarah ke tanggal lomba tersebut.",
        };
      }
      if (moveTomorrowCheck.allowed) {
        return {
          questionKey,
          questionLabel: label,
          source: "template",
          answer: `Boleh. Hasil pemeriksaan 12 aturan keselamatan menyatakan sesi ini aman digeser ke ${tomorrowIso} karena tidak menabrak sesi intensitas tinggi berurutan maupun batas durasi hari tersedia. Gunakan tombol "Pindah hari" di halaman ini jika ingin menerapkannya.`,
        };
      }
      return {
        questionKey,
        questionLabel: label,
        source: "template",
        answer: `Sebaiknya jangan digeser ke ${tomorrowIso}: ${moveTomorrowCheck.reason ?? "pemindahan ke tanggal tersebut melanggar jarak aman antar sesi latihan."}`,
      };
    }

    case "session_goal":
      return {
        questionKey,
        questionLabel: label,
        source: "template",
        answer: session.purpose
          ? `${typeLabel}: ${session.purpose}`
          : `Tujuan utama ${typeLabel} pada ${phaseLabel} adalah menjaga konsistensi adaptasi tubuh sesuai target mingguan yang aman.`,
      };

    case "why_zone":
      return {
        questionKey,
        questionLabel: label,
        source: "template",
        answer: hrTarget
          ? `Sesi ${typeLabel} menargetkan Zona ${hrTarget.zoneNumber} (${hrTarget.minBpm}–${hrTarget.maxBpm} denyut/menit) supaya intensitas sesuai tujuan fisiologis sesi dan fondasi pemulihan antar sesi tetap aman.`
          : `Jika zona detak jantung belum tersedia, pakai panduan Skala Usaha ${session.targetRpe ?? 4}/10 dan tes bicara sesuai kebutuhan sesi ${typeLabel}.`,
      };

    case "hot_weather":
      return {
        questionKey,
        questionLabel: label,
        source: "template",
        answer:
          "Saat cuaca panas dan lembap, detak jantung naik lebih cepat untuk mendinginkan tubuh. Utamakan menjaga Zona Detak Jantung dan Skala Usaha dibanding memaksa target pace — gunakan Kalkulator Cuaca Tropis di atas atau geser jam lari ke waktu paling sejuk.",
      };
  }
}
