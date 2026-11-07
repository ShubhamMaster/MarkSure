/**
 * Default ordinance policy (Ordinance-as-Configuration).
 * Values are ILLUSTRATIVE — replace them with your university's ordinance through Policies in the CoE console.
 */
export const DEFAULT_POLICY = {
  gradeScale: [
    { grade: 'O', minPct: 90, gp: 10, label: 'Outstanding' },
    { grade: 'A+', minPct: 80, gp: 9, label: 'Excellent' },
    { grade: 'A', minPct: 70, gp: 8, label: 'Very Good' },
    { grade: 'B+', minPct: 60, gp: 7, label: 'Good' },
    { grade: 'B', minPct: 55, gp: 6, label: 'Above Average' },
    { grade: 'C', minPct: 50, gp: 5, label: 'Average' },
    { grade: 'P', minPct: 40, gp: 4, label: 'Pass' },
    { grade: 'F', minPct: 0, gp: 0, label: 'Fail' },
  ],
  grading: {
    mode: 'ABSOLUTE', // ABSOLUTE | RELATIVE
    relative: {
      minClassSize: 30,
      // grade awarded when percentage >= mean + z * sd of passed students; z = null means "any pass"
      bands: [
        { grade: 'O', z: 1.5 },
        { grade: 'A+', z: 1.0 },
        { grade: 'A', z: 0.5 },
        { grade: 'B+', z: 0 },
        { grade: 'B', z: -0.5 },
        { grade: 'C', z: -1.0 },
        { grade: 'P', z: null },
      ],
    },
  },
  passing: { totalMinPct: 40 },
  grace: {
    enabled: true,
    maxPerCourse: 5,
    maxPerSemester: 10,
    maxCourses: 2,
    components: ['ESE', 'PR'],
    onlyIfAllFailuresCleared: false,
    symbol: '*',
  },
  sgpa: { decimals: 2, includeFailedCredits: true },
  percentage: { multiplier: 10, offset: 0 },
  classAward: [
    { name: 'First Class with Distinction', minCgpa: 7.75 },
    { name: 'First Class', minCgpa: 6.75 },
    { name: 'Higher Second Class', minCgpa: 6.25 },
    { name: 'Second Class', minCgpa: 5.5 },
    { name: 'Pass Class', minCgpa: 4.0 },
  ],
  atkt: { maxFailedCourses: 3 },
  services: {
    fees: { PHOTOCOPY: 300, RETOTAL: 200, REVALUATION: 600, QUESTION_REVAL_PER_QUESTION: 150 },
    windowDays: { photocopy: 15, revaluation: 20 },
    slaWorkingDays: { PHOTOCOPY: 3, RETOTAL: 2, REVALUATION: 10, QUESTION_REVAL: 7 },
    requiresPhotocopyFirst: false,
  },
  revaluation: {
    mode: 'SINGLE', // SINGLE | DOUBLE
    acceptIfChangePctOfMaxGreaterThan: 10,
    thirdExaminerIfRevaluersDifferPct: 15,
    seniorReferralIfIncreasePct: 20,
    allowDecrease: 'IF_ABOVE_THRESHOLD', // NEVER | IF_ABOVE_THRESHOLD
    refund: { fullIfChangePctOfMax: 10, fullIfStatusChange: true },
  },
  anomaly: {
    examinerZThreshold: 3,
    minScriptsPerExaminer: 5,
    gapInternalMinPct: 85,
    gapExternalMaxPct: 25,
    passRateDeviationPoints: 25,
  },
};
