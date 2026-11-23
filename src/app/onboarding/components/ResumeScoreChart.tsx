import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/LoadingSkeleton';
import { SCORE_CATEGORIES, overallScore, type CategoryScores } from '@/lib/resumeImprovement';

const BEFORE = 'var(--chart-before)';
const AFTER = 'var(--chart-after)';

function Swatch({ color }: { color: string }) {
  return <span className="h-2.5 w-2.5 flex-shrink-0 rounded-sm" style={{ background: color }} />;
}

function ScoreTile({ label, color, score }: { label: string; color: string; score?: number }) {
  return (
    <div className="min-w-[108px] rounded-xl border border-border bg-background px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Swatch color={color} />
        {label}
      </p>
      {score === undefined ? (
        <Skeleton className="mt-2 h-8 w-14" />
      ) : (
        <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">
          {score}
          <span className="ml-0.5 text-xs font-medium text-muted-foreground">/100</span>
        </p>
      )}
    </div>
  );
}

/** Current vs improved resume score: two headline numbers and a per-category column chart. */
export default function ResumeScoreChart({
  before,
  after,
  role,
}: {
  before: CategoryScores | null;
  after: CategoryScores | null;
  /** The role the resume is scored against. */
  role?: string;
}) {
  const oldScore = before ? overallScore(before) : undefined;
  const newScore = after ? overallScore(after) : undefined;
  const gain = oldScore !== undefined && newScore !== undefined ? newScore - oldScore : null;

  return (
    <div className="grid items-center gap-5 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div>
        {role && (
          <p className="mb-2 text-xs text-muted-foreground">
            Fit for <span className="font-semibold text-foreground">{role}</span>
          </p>
        )}
        <div className="flex items-center gap-2.5">
          <ScoreTile label="Current" color={BEFORE} score={oldScore} />
          <ArrowRight
            size={18}
            className="flex-shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <ScoreTile label="Improved" color={AFTER} score={newScore} />
        </div>
        <p className="mt-2.5 text-xs text-muted-foreground">
          {gain === null ? (
            'Scoring your resume…'
          ) : (
            <>
              <span className="font-semibold text-success">+{gain} points</span> · aim for 80+
              before you apply
            </>
          )}
        </p>
      </div>

      <figure className="min-w-0">
        <figcaption className="mb-2 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-foreground">Score by category</span>
          <span className="flex items-center gap-3 text-2xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Swatch color={BEFORE} />
              Current
            </span>
            <span className="flex items-center gap-1.5">
              <Swatch color={AFTER} />
              Improved
            </span>
          </span>
        </figcaption>

        <div className="relative h-[120px]">
          {/* Recessive guides at 100 and 50, and the baseline. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-border" />
          <span className="absolute -top-2 left-0 bg-card pr-1 text-2xs tabular-nums text-muted-foreground">
            100
          </span>
          <span className="absolute top-1/2 left-0 -translate-y-1/2 bg-card pr-1 text-2xs tabular-nums text-muted-foreground">
            50
          </span>

          <div className="absolute inset-0 grid grid-cols-5 pl-7">
            {SCORE_CATEGORIES.map((category) => {
              const old = before?.[category.key];
              const next = after?.[category.key];
              return (
                <div
                  key={category.key}
                  tabIndex={0}
                  className="group relative flex h-full items-end justify-center gap-[2px] rounded-md outline-none hover:bg-muted/60 focus-visible:bg-muted/60"
                  aria-label={`${category.label}: current ${old ?? 'pending'}, improved ${next ?? 'pending'}`}
                >
                  <div
                    className="w-3 rounded-t-[4px] transition-[height] duration-700 ease-out sm:w-5"
                    style={{ height: `${old ?? 0}%`, background: BEFORE }}
                  />
                  <div
                    className="w-3 rounded-t-[4px] transition-[height] delay-150 duration-700 ease-out sm:w-5"
                    style={{ height: `${next ?? 0}%`, background: AFTER }}
                  />
                  {old !== undefined && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-card px-2.5 py-1.5 text-2xs shadow-lg group-hover:block group-focus-visible:block">
                      <p className="font-semibold text-foreground">{category.label}</p>
                      <p className="text-muted-foreground">{category.hint}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-foreground">
                        <Swatch color={BEFORE} /> Current {old}
                      </p>
                      {next !== undefined && (
                        <p className="flex items-center gap-1.5 text-foreground">
                          <Swatch color={AFTER} /> Improved {next}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-1.5 grid grid-cols-5 pl-7 text-center">
          {SCORE_CATEGORIES.map((category) => (
            <div key={category.key} className="min-w-0">
              <p className="truncate text-2xs font-medium text-foreground">{category.label}</p>
              <p className="text-2xs tabular-nums text-muted-foreground">
                {before ? before[category.key] : '–'}
                {after ? ` → ${after[category.key]}` : ''}
              </p>
            </div>
          ))}
        </div>
      </figure>
    </div>
  );
}
