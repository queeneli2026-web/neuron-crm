import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neuroncrm/ui';

const KPIS = [
  { label: 'Open deals', value: '—', hint: 'Pipeline reporting lands in the next milestone' },
  { label: 'New contacts (7d)', value: '—', hint: 'Wire up the contact feed next' },
  { label: 'Activities logged', value: '—', hint: 'Activity timeline coming soon' },
  { label: 'Forecast this quarter', value: '—', hint: 'Forecasting engine is the AI engineer’s lane' },
];

export function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Welcome to NeuronCRM. The foundation is wired up — auth, multi-tenant data, and
          the authenticated shell. Real KPIs land as the product modules come online.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {KPIS.map((k) => (
          <Card key={k.label}>
            <CardHeader className="pb-2">
              <CardDescription>{k.label}</CardDescription>
              <CardTitle className="text-3xl">{k.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{k.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
