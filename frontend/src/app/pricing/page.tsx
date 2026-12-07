export default function PricingPage() {
  return (
    <div className="container mx-auto px-4 py-16">
      <h1 className="text-4xl font-bold mb-6">Pricing</h1>
      <div className="grid gap-6 md:grid-cols-3">
        <div className="border rounded-lg p-6">
          <h3 className="text-xl font-semibold mb-2">Starter</h3>
          <p className="text-3xl font-bold mb-4">$0<span className="text-lg font-normal text-muted-foreground">/mo</span></p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>3 appointments/month</li>
            <li>5 document uploads</li>
            <li>Email support</li>
          </ul>
        </div>
        <div className="border rounded-lg p-6 border-primary">
          <h3 className="text-xl font-semibold mb-2">Professional</h3>
          <p className="text-3xl font-bold mb-4">$49<span className="text-lg font-normal text-muted-foreground">/mo</span></p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>Unlimited appointments</li>
            <li>50 document uploads</li>
            <li>Priority support</li>
          </ul>
        </div>
        <div className="border rounded-lg p-6">
          <h3 className="text-xl font-semibold mb-2">Enterprise</h3>
          <p className="text-3xl font-bold mb-4">Custom</p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>Everything in Pro</li>
            <li>Dedicated support</li>
            <li>Custom integrations</li>
          </ul>
        </div>
      </div>
    </div>
  );
}