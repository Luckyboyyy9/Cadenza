import { AlertTriangle, Dumbbell, ShieldCheck, Sparkles } from "lucide-react";
import { ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import {
  isParqFlagged,
  resolveGoalDistanceM,
  type OnboardingPayload,
  type ParqAnswers,
} from "@/lib/training/onboarding-schema";
import { BentoCard } from "@/components/ui/bento-card";
import { RangeSliderField, SelectableCard } from "./onboarding-fields";

interface StepPreferencesParqProps {
  data: OnboardingPayload;
  onChange: (patch: Partial<OnboardingPayload>) => void;
}

export function StepPreferencesParq({
  data,
  onChange,
}: StepPreferencesParqProps) {
  const copy = ONBOARDING_COPY.prefs;
  const maxRuns = Math.max(2, Math.min(6, data.daysAvailable.length));
  const flagged = isParqFlagged(data.parqAnswers);
  const goalDistanceM = resolveGoalDistanceM(data);
  const needsUltraOrTrailNotice =
    data.surface === "trail" || goalDistanceM >= 42_000;

  const toggleParq = (key: keyof ParqAnswers) => {
    onChange({
      parqAnswers: {
        ...data.parqAnswers,
        [key]: !data.parqAnswers[key],
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <RangeSliderField
          id="runs-per-week"
          label={copy.runsPerWeekLabel}
          value={Math.min(data.runsPerWeek, maxRuns)}
          min={2}
          max={maxRuns}
          step={1}
          unitLabel="kali / minggu"
          valueText={copy.runsPerWeekPreview(
            Math.min(data.runsPerWeek, maxRuns),
          )}
          onChange={(val) => onChange({ runsPerWeek: val })}
        />
        <div
          aria-live="polite"
          className="inline-flex items-center gap-2 rounded-xl border border-primary/40 bg-surface-2 px-3.5 py-2 text-xs font-semibold text-foreground"
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-primary"
          />
          {copy.runsPerWeekPreview(Math.min(data.runsPerWeek, maxRuns))}
        </div>
      </div>

      <section
        aria-labelledby="support-sessions-heading"
        className="space-y-2.5"
      >
        <h2
          id="support-sessions-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
        >
          {copy.supportTitle}
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={data.includeStrength}
            title={copy.strengthTitle}
            description={copy.strengthDesc}
            icon={<Dumbbell className="h-4 w-4" />}
            onSelect={() =>
              onChange({ includeStrength: !data.includeStrength })
            }
          />
          <SelectableCard
            selected={data.includeMobility}
            title={copy.mobilityTitle}
            description={copy.mobilityDesc}
            icon={<Sparkles className="h-4 w-4" />}
            onSelect={() =>
              onChange({ includeMobility: !data.includeMobility })
            }
          />
        </div>
      </section>

      <section aria-labelledby="risk-tolerance-heading" className="space-y-2.5">
        <h2
          id="risk-tolerance-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
        >
          {copy.riskTitle}
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {copy.riskOptions.map((option) => (
            <SelectableCard
              key={option.id}
              selected={data.riskTolerance === option.id}
              title={option.label}
              description={option.desc}
              onSelect={() => onChange({ riskTolerance: option.id })}
            />
          ))}
        </div>
      </section>

      <BentoCard variant="inset" className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-sans text-sm font-bold text-foreground">
              {copy.parqTitle}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{copy.parqSubtitle}</p>
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="sr-only">{copy.parqTitle}</legend>
          {copy.parqQuestions.map((question) => {
            const checked = data.parqAnswers[question.key];
            return (
              <label
                key={question.key}
                className={`flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs leading-relaxed transition-colors ${
                  checked
                    ? "border-border-strong/40 bg-surface text-foreground"
                    : "border-border bg-surface text-foreground hover:bg-surface-3"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleParq(question.key)}
                  className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary"
                />
                <span>{question.label}</span>
              </label>
            );
          })}
        </fieldset>

        {flagged ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-border-strong/30 bg-surface p-3.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning text-ink">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-foreground">
                {copy.parqFlaggedTitle}
              </p>
              <p className="leading-relaxed text-muted">
                {copy.parqFlaggedBody}
              </p>
            </div>
          </div>
        ) : null}

        {needsUltraOrTrailNotice ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-warning-strong/30 bg-surface p-3.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning text-ink">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-foreground">
                Kesiapan Lomba Jarak Jauh & Trail
              </p>
              <p className="leading-relaxed text-muted">
                Untuk target Maraton, Ultra, atau medan Trail, pastikan Anda
                berkonsultasi dengan tenaga kesehatan sebelum berlatih dan
                selalu patuhi daftar perlengkapan wajib, aturan nutrisi, serta
                panduan ketinggian resmi dari penyelenggara lomba.
              </p>
            </div>
          </div>
        ) : null}

        <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-3 text-xs leading-relaxed font-medium text-foreground">
          <input
            type="checkbox"
            checked={data.disclaimerAccepted === true}
            onChange={(e) =>
              onChange({
                disclaimerAccepted: e.target.checked
                  ? true
                  : (false as unknown as true),
              })
            }
            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary"
          />
          <span>{copy.disclaimerLabel}</span>
        </label>
      </BentoCard>
    </div>
  );
}
