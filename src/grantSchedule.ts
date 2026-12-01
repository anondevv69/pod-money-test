/**
 * grantSchedule.ts — human-facing schedule summaries for vesting grants.
 *
 * Written for the Proof of Dev §37 live smoke (CI gate, passing leg).
 * Turns raw grant numbers (locked amount, push schedule, counted
 * pushes) into the progress figures the status page renders: percent
 * complete, next milestone distance, and a one-line summary.
 */

export interface GrantProgressInput {
  totalLocked: bigint;
  released: bigint;
  totalPushes: number;
  pushesPerMilestone: number;
  countedPushes: number;
  startPushCount?: number;
}

export interface GrantProgress {
  milestonesTotal: number;
  milestonesCompleted: number;
  pushesUntilNextRelease: number | null;
  progressPct: number;
  complete: boolean;
  summary: string;
}

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** Format a raw 18-decimal token amount without floating point. */
export function formatTokenAmount(raw: bigint, decimals = 18): string {
  const negative = raw < 0n;
  const digits = (negative ? -raw : raw).toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const frac = digits.slice(digits.length - decimals).replace(/0+$/, "");
  const body = frac.length > 0 ? `${whole}.${frac}` : whole;
  return negative ? `-${body}` : body;
}

/** Compute the full progress picture for one grant. */
export function grantProgress(input: GrantProgressInput): GrantProgress {
  const {
    totalPushes,
    pushesPerMilestone,
    countedPushes,
    startPushCount = 0,
  } = input;
  if (totalPushes <= 0 || pushesPerMilestone <= 0) {
    throw new Error("push counts must be positive");
  }
  const milestonesTotal = Math.ceil(totalPushes / pushesPerMilestone);
  const effective = Math.max(0, countedPushes - startPushCount);
  const milestonesCompleted = Math.min(
    milestonesTotal,
    Math.floor(effective / pushesPerMilestone),
  );
  const complete = milestonesCompleted >= milestonesTotal;
  const intoCurrent = effective % pushesPerMilestone;
  const pushesUntilNextRelease = complete
    ? null
    : pushesPerMilestone - intoCurrent;
  const progressPct =
    totalPushes === 0
      ? 100
      : Math.min(100, Math.floor((effective / totalPushes) * 100));

  const releasedText = formatTokenAmount(input.released);
  const lockedText = formatTokenAmount(input.totalLocked);
  const summary = complete
    ? `Complete: ${releasedText} of ${lockedText} released over ${plural(totalPushes, "counted push")}`
    : `${milestonesCompleted} of ${milestonesTotal} milestones paid · ` +
      `${releasedText} of ${lockedText} released · ` +
      `next release in ${plural(pushesUntilNextRelease ?? 0, "counted push")}`;

  return {
    milestonesTotal,
    milestonesCompleted,
    pushesUntilNextRelease,
    progressPct,
    complete,
    summary,
  };
}

/** One-line status for a list row: "3/4 milestones · 75% · active". */
export function grantListLine(
  input: GrantProgressInput & { status: string },
): string {
  const p = grantProgress(input);
  return (
    `${p.milestonesCompleted}/${p.milestonesTotal} milestones · ` +
    `${p.progressPct}% · ${input.status}`
  );
}
