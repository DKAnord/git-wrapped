const ARCHETYPES = [
  {
    id: "midnight-architect",
    name: "Midnight Architect",
    tagline: "Best ideas land when the inbox goes quiet.",
    color: "#dca95d",
  },
  {
    id: "dawn-sprinter",
    name: "Dawn Sprinter",
    tagline: "Ships the hardest problem before the first standup.",
    color: "#ebc27e",
  },
  {
    id: "weekend-shipper",
    name: "Weekend Shipper",
    tagline: "Deep uninterrupted blocks power your breakthroughs.",
    color: "#d48263",
  },
  {
    id: "refactor-surgeon",
    name: "Refactor Surgeon",
    tagline: "Leaves every codebase tighter, clearer, and calmer.",
    color: "#45bc8d",
  },
  {
    id: "polyglot-builder",
    name: "Polyglot Builder",
    tagline: "Picks the right runtime and language for every layer.",
    color: "#64d2a5",
  },
  {
    id: "steady-craftsperson",
    name: "Steady Craftsperson",
    tagline: "Compounds small disciplined commits all year long.",
    color: "#8ab4b8",
  },
];

function clamp01(val) {
  return Math.max(0, Math.min(1, val));
}

function roundScore(val) {
  return Math.round(clamp01(val) * 100);
}

export function classifyArchetype({ heatmap, languages, workTypes, streaks, totals, monthly }) {
  const totalCommits = Math.max(1, totals.commits);

  let lateNight = 0;
  let dawn = 0;
  let weekend = 0;
  for (let d = 0; d < 7; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      const count = heatmap[d]?.[h] || 0;
      if (h >= 21 || h <= 3) lateNight += count;
      if (h >= 5 && h <= 9) dawn += count;
      if (d === 5 || d === 6) weekend += count;
    }
  }

  const lateShare = lateNight / totalCommits;
  const dawnShare = dawn / totalCommits;
  const weekendShare = weekend / totalCommits;

  const mixMap = Object.fromEntries((workTypes || []).map((w) => [w.key, w.pct / 100]));
  const hygieneShare = (mixMap.refactor || 0) + (mixMap.fix || 0) + (mixMap.test || 0);
  const churnRatio = totals.additions > 0 ? totals.deletions / totals.additions : 0;

  const meaningfulLangs = (languages || []).filter((l) => l.name !== "Other" && l.sharePct >= 5);
  const topLangShare = (languages || [])[0]?.sharePct ?? 100;
  const activeMonths = (monthly || []).filter((m) => m.commits > 0).length;
  const steadyRatio = activeMonths / 12;

  const rawScores = {
    "midnight-architect": clamp01(lateShare / 0.38),
    "dawn-sprinter": clamp01(dawnShare / 0.36),
    "weekend-shipper": clamp01(weekendShare / 0.38),
    "refactor-surgeon": clamp01((hygieneShare / 0.62) * 0.72 + clamp01(churnRatio / 0.8) * 0.28),
    "polyglot-builder": clamp01(
      (Math.min(meaningfulLangs.length, 5) / 5) * 0.68 +
      clamp01((70 - topLangShare) / 38) * 0.32
    ),
    "steady-craftsperson": clamp01(
      steadyRatio * 0.55 +
      clamp01((streaks?.longest || 0) / 14) * 0.25 +
      clamp01((1 - weekendShare) / 0.85) * 0.2
    ),
  };

  const ranked = ARCHETYPES.map((def) => ({
    ...def,
    score: roundScore(rawScores[def.id]),
  })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  const winner = ranked[0];
  const pct = (v) => `${Math.round(v * 100)}%`;

  const details = {
    "midnight-architect": {
      rationale: `${pct(lateShare)} of your commits landed between 21:00 and 03:59, turning quiet night hours into your highest-leverage shipping window.`,
      traits: [`${pct(lateShare)} late-night focus`, `${totals.peakHour}:00 peak hour`, `${streaks.longest}d longest streak`],
    },
    "dawn-sprinter": {
      rationale: `${pct(dawnShare)} of your commits shipped between 05:00 and 09:59, clearing key milestones before the rest of the day began.`,
      traits: [`${pct(dawnShare)} morning commits`, `${totals.peakHour}:00 peak hour`, `${activeMonths}/12 active months`],
    },
    "weekend-shipper": {
      rationale: `${pct(weekendShare)} of your commits arrived on Saturdays and Sundays, leaning on deep uninterrupted blocks to move big ideas forward.`,
      traits: [`${pct(weekendShare)} weekend rhythm`, `${totals.repos} active repos`, `${totals.releaseTags} tags shipped`],
    },
    "refactor-surgeon": {
      rationale: `${pct(hygieneShare)} of your commits focused on fixes, refactors, and tests, backed by a ${Math.round(churnRatio * 100)}% deletion-to-addition hygiene ratio.`,
      traits: [`${pct(hygieneShare)} quality focus`, `${Math.round(churnRatio * 100)}% trim ratio`, `${totals.activeDays} active days`],
    },
    "polyglot-builder": {
      rationale: `You shipped across ${meaningfulLangs.length} core languages with no single stack dominating (${Math.round(topLangShare)}% top share).`,
      traits: [`${meaningfulLangs.length} core languages`, `${totals.repos} repos`, `${activeMonths}/12 active months`],
    },
    "steady-craftsperson": {
      rationale: `Active in ${activeMonths} of 12 months with a ${streaks.longest}-day peak streak, you kept momentum compounding through consistent execution.`,
      traits: [`${activeMonths}/12 active months`, `${streaks.longest}d longest streak`, `${totals.avgCommitsPerActiveDay} commits/day avg`],
    },
  };

  return {
    id: winner.id,
    name: winner.name,
    tagline: winner.tagline,
    color: winner.color,
    rationale: details[winner.id].rationale,
    traits: details[winner.id].traits,
    scores: ranked.map(({ id, name, score, color }) => ({ id, name, score, color })),
  };
}
