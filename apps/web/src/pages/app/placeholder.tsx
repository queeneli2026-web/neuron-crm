import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neuroncrm/ui';

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <Card>
        <CardHeader>
          <CardTitle>Coming soon</CardTitle>
          <CardDescription>
            This module will be built on top of the multi-tenant foundation. The auth,
            routing, and shell are already wired up.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            The API already exposes a tenant-scoped Prisma client — once a module's
            endpoints land, this page swaps in real data with no plumbing changes.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
