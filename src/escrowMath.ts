/**
 * escrowMath.ts — milestone arithmetic for push-vesting escrow grants.
 *
 * Written for the Proof of Dev §37 live smoke (CI gate leg). Pure
 * bigint helpers: split a locked amount across milestones exactly the
 * way the escrow does (equal tranches, final sweep takes the dust),
 * and project how much a grant has releasable at a given push count.
 */

export interface GrantSchedule {
  totalLocked: bigint;
  totalPushes: number;
  pushesPerMilestone: number;
}

export interface MilestoneSlice {
  milestone: number;
  /** Cumulative pushes that must be counted to earn this slice. */
  pushesRequired: number;
  /** Tokens released by this slice alone. */
  amount: bigint;
  /** Running total released after this slice. */
  cumulative: bigint;
}

/** Number of milestones in a schedule; throws on a non-dividing one. */
export function milestoneCount(schedule: GrantSchedule): number {
  const { totalPushes, pushesPerMilestone } = schedule;
  if (totalPushes <= 0 || pushesPerMilestone <= 0) {
    throw new Error("push counts must be positive");
  }
  if (totalPushes % pushesPerMilestone !== 0) {
    throw new Error(
      `schedule ${totalPushes}/${pushesPerMilestone} does not divide evenly`,
    );
  }
  return totalPushes / pushesPerMilestone;
}

/** Tokens per milestone before the final dust sweep. */
export function tokensPerMilestone(schedule: GrantSchedule): bigint {
  return schedule.totalLocked / BigInt(milestoneCount(schedule));
}

/**
 * Expand a schedule into its milestone slices. Every slice pays the
 * flat tranche except the last, which also sweeps the integer-division
 * remainder so the slices always sum to exactly totalLocked.
 */
export function expandSchedule(schedule: GrantSchedule): MilestoneSlice[] {
  const count = milestoneCount(schedule);
  const per = tokensPerMilestone(schedule);
  const slices: MilestoneSlice[] = [];
  let cumulative = 0n;
  for (let i = 1; i <= count; i++) {
    const isLast = i === count;
    const amount = isLast ? schedule.totalLocked - cumulative : per;
    cumulative += amount;
    slices.push({
      milestone: i,
      pushesRequired: i * schedule.pushesPerMilestone,
      amount,
      cumulative,
    });
  }
  return slices;
}

/** Milestones fully earned at a given counted-push total. */
export function milestonesEarned(
  schedule: GrantSchedule,
  countedPushes: number,
  startPushCount = 0,
): number {
  const effective = Math.max(0, countedPushes - startPushCount);
  const earned = Math.floor(effective / schedule.pushesPerMilestone);
  return Math.min(earned, milestoneCount(schedule));
}

/** Releasable-but-unpaid amount at a counted-push total. */
export function releasableAt(
  schedule: GrantSchedule,
  countedPushes: number,
  alreadyPaidMilestones: number,
  startPushCount = 0,
): bigint {
  const earned = milestonesEarned(schedule, countedPushes, startPushCount);
  if (earned <= alreadyPaidMilestones) return 0n;
  const slices = expandSchedule(schedule);
  let due = 0n;
  for (let i = alreadyPaidMilestones; i < earned; i++) {
    due += slices[i]!.amount;
  }
  return due;
}
