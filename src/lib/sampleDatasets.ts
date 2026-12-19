import type { DataRow } from '../types/data';

// Deterministic PRNG so sample datasets are consistent across loads
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function buildSalesSampleRows(): DataRow[] {
  const rng = createRng(42071);
  const regions = ['North America', 'Europe', 'Asia-Pacific', 'Latin America'] as const;
  const regionWeights = [1.45, 1.15, 1.25, 0.72];
  const categories = ['Enterprise Software', 'Cloud Infrastructure', 'Analytics Add-ons', 'Advisory Services'] as const;
  const catBaseRevenue: Record<string, number> = {
    'Enterprise Software': 18500,
    'Cloud Infrastructure': 12400,
    'Analytics Add-ons': 6800,
    'Advisory Services': 9200,
  };
  const catMargin: Record<string, number> = {
    'Enterprise Software': 0.78,
    'Cloud Infrastructure': 0.56,
    'Analytics Add-ons': 0.82,
    'Advisory Services': 0.48,
  };
  const channels = ['Direct Sales', 'Partner Reseller', 'Self-Serve Web', 'Inside Sales'] as const;
  const reps = [
    'Hannah Brooks',
    'Devon Patel',
    'Kenji Sato',
    'Claire Moreau',
    'Mateo Rivera',
    'Priya Nair',
    'Owen Gallagher',
    'Sofia Lindqvist',
  ] as const;

  const rows: DataRow[] = [];
  let orderNum = 1041;

  for (let month = 1; month <= 12; month++) {
    const seasonal = 1 + 0.14 * Math.sin(((month - 3) / 12) * Math.PI * 2) + (month === 11 || month === 12 ? 0.24 : 0);
    const dealsInMonth = month >= 10 ? 11 : 9;

    for (let d = 0; d < dealsInMonth; d++) {
      const regionIdx = Math.floor(rng() * regions.length);
      const region = regions[regionIdx];
      const category = pick(categories, rng);
      const channel = pick(channels, rng);
      const rep = pick(reps, rng);
      const day = Math.min(28, 2 + Math.floor(rng() * 26));
      const orderDate = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

      const units = Math.max(1, Math.round(1 + rng() * 14));
      const discountPct = Number((Math.floor(rng() * 5) * 5).toFixed(0));
      const gross = catBaseRevenue[category] * regionWeights[regionIdx] * seasonal * (0.62 + rng() * 0.85);
      let revenue = Math.round(gross * (1 - discountPct / 100));
      let profit = Math.round(revenue * (catMargin[category] - discountPct * 0.004 + (rng() - 0.5) * 0.08));
      let customerScore = Number(Math.min(5, Math.max(2.6, 3.8 + rng() * 1.15 - discountPct * 0.015)).toFixed(1));

      // Inject a couple of genuine enterprise outliers
      if (orderNum === 1068 || orderNum === 1124) {
        revenue = Math.round(revenue * 3.4);
        profit = Math.round(revenue * 0.72);
      }

      // Inject a few realistic data-quality flaws for Auto-Clean demonstration
      let displayRegion: string | null = region;
      let displayRevenue: string | number | null = revenue;
      let displayScore: number | null = customerScore;
      let displayChannel: string | null = channel;

      if (orderNum % 19 === 0) displayRegion = `  ${region} `;
      if (orderNum % 23 === 0) displayRevenue = `$${revenue.toLocaleString('en-US')}`;
      if (orderNum % 29 === 0) displayScore = null;
      if (orderNum % 41 === 0) displayChannel = null;
      if (orderNum % 37 === 0) displayRegion = null;

      rows.push({
        Order_ID: `ORD-${orderNum}`,
        Order_Date: orderDate,
        Region: displayRegion,
        Product_Category: category,
        Sales_Channel: displayChannel,
        Account_Exec: rep,
        Units_Sold: units,
        Discount_Pct: discountPct,
        Revenue: displayRevenue,
        Profit: profit,
        Customer_Satisfaction: displayScore,
      });

      orderNum++;
    }
  }

  // Inject 4 duplicate records so duplicate removal logs clearly
  rows.push({ ...rows[4] });
  rows.push({ ...rows[17] });
  rows.push({ ...rows[36] });
  rows.push({ ...rows[62] });

  return rows;
}

export function buildHrSampleRows(): DataRow[] {
  const rng = createRng(88412);
  const departments = ['Engineering', 'Sales', 'Product', 'Marketing', 'Operations', 'Customer Success', 'Finance'] as const;
  const deptSalary: Record<string, number> = {
    Engineering: 138000,
    Sales: 108000,
    Product: 129000,
    Marketing: 96000,
    Operations: 84000,
    'Customer Success': 82000,
    Finance: 112000,
  };
  const locations = ['Austin', 'London', 'Toronto', 'Singapore', 'Remote'] as const;
  const rolesByDept: Record<string, string[]> = {
    Engineering: ['Software Engineer', 'Staff Engineer', 'QA Analyst', 'SRE'],
    Sales: ['Account Executive', 'SDR', 'Sales Manager', 'Solutions Consultant'],
    Product: ['Product Manager', 'Product Designer', 'UX Researcher'],
    Marketing: ['Growth Marketer', 'Content Lead', 'Brand Strategist'],
    Operations: ['Ops Coordinator', 'Logistics Lead', 'Workplace Manager'],
    'Customer Success': ['CSM', 'Onboarding Specialist', 'Support Lead'],
    Finance: ['Financial Analyst', 'Controller', 'FP&A Manager'],
  };
  const levels = ['IC2', 'IC3', 'IC4', 'Manager', 'Director'] as const;
  const levelMultiplier: Record<string, number> = {
    IC2: 0.82,
    IC3: 1.0,
    IC4: 1.24,
    Manager: 1.38,
    Director: 1.72,
  };

  const rows: DataRow[] = [];

  for (let i = 1; i <= 116; i++) {
    const dept = pick(departments, rng);
    const role = pick(rolesByDept[dept], rng);
    const location = pick(locations, rng);
    const level = pick(levels, rng);
    const tenureYears = Number((0.4 + rng() * 8.6).toFixed(1));
    const hireYear = Math.max(2018, Math.min(2026, Math.round(2026 - tenureYears)));
    const hireMonth = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
    const hireDate = `${hireYear}-${hireMonth}-15`;

    const baseSalary = Math.round(
      (deptSalary[dept] * levelMultiplier[level] * (0.9 + rng() * 0.22) + tenureYears * 1900) / 500
    ) * 500;
    const performanceRating = Number(Math.min(5, Math.max(2.1, 3.2 + rng() * 1.65)).toFixed(1));
    const engagementScore = Math.round(Math.min(100, Math.max(38, 62 + performanceRating * 5.2 + (rng() - 0.5) * 28)));
    const trainingHours = Math.round(12 + rng() * 54);
    const overtimeHours = Math.round(2 + rng() * 24 + (dept === 'Sales' || dept === 'Engineering' ? 6 : 0));
    const attrited = engagementScore < 58 || (overtimeHours > 26 && rng() > 0.35) || rng() < 0.08;

    let displaySalary: string | number | null = i === 12 ? baseSalary * 1.9 : baseSalary;
    let displayLocation: string | null = location;
    let displayEngagement: number | null = engagementScore;
    let displayTraining: number | null = trainingHours;

    // Realistic imperfections for Auto-Clean demonstration
    if (i % 17 === 0) displayLocation = ` ${location}  `;
    if (i % 21 === 0) displaySalary = `$${Math.round(Number(displaySalary)).toLocaleString('en-US')}`;
    if (i % 26 === 0) displayEngagement = null;
    if (i % 31 === 0) displayTraining = null;
    if (i % 44 === 0) displayLocation = null;

    rows.push({
      Employee_ID: `EMP-${String(1000 + i)}`,
      Department: dept,
      Role: role,
      Level: level,
      Location: displayLocation,
      Hire_Date: hireDate,
      Tenure_Years: tenureYears,
      Salary_USD: displaySalary,
      Performance_Rating: performanceRating,
      Engagement_Score: displayEngagement,
      Overtime_Hours_Mo: overtimeHours,
      Training_Hours_Yr: displayTraining,
      Attrition_Status: attrited ? 'Departed' : 'Active',
    });
  }

  // Inject 3 duplicate rows
  rows.push({ ...rows[8] });
  rows.push({ ...rows[34] });
  rows.push({ ...rows[77] });

  return rows;
}
