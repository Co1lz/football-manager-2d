export const FORMATIONS = {
  '4-3-3': {
    name: '4-3-3',
    subtitle: 'Wide Wingers & Single Pivot',
    slots: [
      { slot: 0, label: 'GK', role: 'GK', nx: 0.055, ny: 0.50, forwardBias: 0.0 },
      { slot: 1, label: 'LB', role: 'DEF', nx: 0.24, ny: 0.14, forwardBias: 0.20 },
      { slot: 2, label: 'LCB', role: 'DEF', nx: 0.19, ny: 0.37, forwardBias: 0.10 },
      { slot: 3, label: 'RCB', role: 'DEF', nx: 0.19, ny: 0.63, forwardBias: 0.10 },
      { slot: 4, label: 'RB', role: 'DEF', nx: 0.24, ny: 0.86, forwardBias: 0.20 },
      { slot: 5, label: 'CDM', role: 'MID', nx: 0.39, ny: 0.50, forwardBias: 0.16 },
      { slot: 6, label: 'LCM', role: 'MID', nx: 0.50, ny: 0.28, forwardBias: 0.24 },
      { slot: 7, label: 'RCM', role: 'MID', nx: 0.50, ny: 0.72, forwardBias: 0.24 },
      { slot: 8, label: 'LW', role: 'FWD', nx: 0.72, ny: 0.18, forwardBias: 0.22 },
      { slot: 9, label: 'ST', role: 'FWD', nx: 0.79, ny: 0.50, forwardBias: 0.20 },
      { slot: 10, label: 'RW', role: 'FWD', nx: 0.72, ny: 0.82, forwardBias: 0.22 },
    ],
  },
  '4-4-2': {
    name: '4-4-2',
    subtitle: 'Twin Strikers & Balanced Banks',
    slots: [
      { slot: 0, label: 'GK', role: 'GK', nx: 0.055, ny: 0.50, forwardBias: 0.0 },
      { slot: 1, label: 'LB', role: 'DEF', nx: 0.23, ny: 0.14, forwardBias: 0.18 },
      { slot: 2, label: 'LCB', role: 'DEF', nx: 0.19, ny: 0.37, forwardBias: 0.10 },
      { slot: 3, label: 'RCB', role: 'DEF', nx: 0.19, ny: 0.63, forwardBias: 0.10 },
      { slot: 4, label: 'RB', role: 'DEF', nx: 0.23, ny: 0.86, forwardBias: 0.18 },
      { slot: 5, label: 'LM', role: 'MID', nx: 0.49, ny: 0.14, forwardBias: 0.24 },
      { slot: 6, label: 'LCM', role: 'MID', nx: 0.44, ny: 0.38, forwardBias: 0.20 },
      { slot: 7, label: 'RCM', role: 'MID', nx: 0.44, ny: 0.62, forwardBias: 0.20 },
      { slot: 8, label: 'RM', role: 'MID', nx: 0.49, ny: 0.86, forwardBias: 0.24 },
      { slot: 9, label: 'LST', role: 'FWD', nx: 0.76, ny: 0.36, forwardBias: 0.21 },
      { slot: 10, label: 'RST', role: 'FWD', nx: 0.76, ny: 0.64, forwardBias: 0.21 },
    ],
  },
  '4-2-3-1': {
    name: '4-2-3-1',
    subtitle: 'Double Pivot & Number 10 Playmaker',
    slots: [
      { slot: 0, label: 'GK', role: 'GK', nx: 0.055, ny: 0.50, forwardBias: 0.0 },
      { slot: 1, label: 'LB', role: 'DEF', nx: 0.23, ny: 0.14, forwardBias: 0.19 },
      { slot: 2, label: 'LCB', role: 'DEF', nx: 0.19, ny: 0.37, forwardBias: 0.10 },
      { slot: 3, label: 'RCB', role: 'DEF', nx: 0.19, ny: 0.63, forwardBias: 0.10 },
      { slot: 4, label: 'RB', role: 'DEF', nx: 0.23, ny: 0.86, forwardBias: 0.19 },
      { slot: 5, label: 'LDM', role: 'MID', nx: 0.38, ny: 0.36, forwardBias: 0.16 },
      { slot: 6, label: 'RDM', role: 'MID', nx: 0.38, ny: 0.64, forwardBias: 0.16 },
      { slot: 7, label: 'LAM', role: 'MID', nx: 0.60, ny: 0.20, forwardBias: 0.24 },
      { slot: 8, label: 'CAM', role: 'MID', nx: 0.61, ny: 0.50, forwardBias: 0.25 },
      { slot: 9, label: 'RAM', role: 'MID', nx: 0.60, ny: 0.80, forwardBias: 0.24 },
      { slot: 10, label: 'ST', role: 'FWD', nx: 0.80, ny: 0.50, forwardBias: 0.20 },
    ],
  },
};

export const FORMATION_KEYS = Object.keys(FORMATIONS);

export const MENTALITIES = {
  Defensive: {
    id: 'Defensive',
    label: 'Cautious',
    lineShift: -0.085,
    shootRange: 23,
    forwardPassWeight: 0.85,
    pressCount: 1,
    tackleAggression: 0.88,
  },
  Balanced: {
    id: 'Balanced',
    label: 'Balanced',
    lineShift: 0.0,
    shootRange: 26.5,
    forwardPassWeight: 1.12,
    pressCount: 1,
    tackleAggression: 1.0,
  },
  Attacking: {
    id: 'Attacking',
    label: 'Attacking',
    lineShift: 0.095,
    shootRange: 30,
    forwardPassWeight: 1.42,
    pressCount: 2,
    tackleAggression: 1.16,
  },
};

export const TEMPOS = {
  Patient: {
    id: 'Patient',
    label: 'Low',
    decisionDelay: 0.66,
    passSpeedMult: 0.92,
    sprintDrainMult: 0.76,
    speedBoost: 0.94,
  },
  Standard: {
    id: 'Standard',
    label: 'Normal',
    decisionDelay: 0.46,
    passSpeedMult: 1.0,
    sprintDrainMult: 1.0,
    speedBoost: 1.0,
  },
  Fast: {
    id: 'Fast',
    label: 'High',
    decisionDelay: 0.30,
    passSpeedMult: 1.16,
    sprintDrainMult: 1.35,
    speedBoost: 1.08,
  },
};
