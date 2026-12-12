import {
  Activity,
  Funnel,
  DollarSign,
  LayoutDashboard,
  LayoutGrid,
  Users,
} from 'lucide-react';

export const WORKSPACE_TABS = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Portfolio KPIs, conversion velocity, platform mix and executive takeaways',
    icon: LayoutDashboard,
  },
  {
    id: 'activity',
    label: 'Activity & Timing',
    description: 'Daily, weekly and cumulative demand velocity plus day-by-hour heatmap',
    icon: Activity,
  },
  {
    id: 'segments',
    label: 'Segments & Pricing',
    description: 'Ticket × EMI scatter clusters, segment matrix and ROI distribution',
    icon: LayoutGrid,
  },
  {
    id: 'revenue',
    label: 'Revenue & Fees',
    description: 'Interest yield by tenure/ROI, profitability quadrants and fee burden',
    icon: DollarSign,
  },
  {
    id: 'loyalty',
    label: 'Product & Loyalty',
    description: 'Loan affordability, tenure preference, repeat cohorts and top bookings',
    icon: Users,
  },
  {
    id: 'drop-off',
    label: 'Drop-off Analysis',
    description: 'EMI journey conversion, stage drop-offs and simulated retry outcomes',
    icon: Funnel,
  },
];
