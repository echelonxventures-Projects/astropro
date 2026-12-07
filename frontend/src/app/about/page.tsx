export default function AboutPage() {
  return (
    <div className="container mx-auto px-4 py-16">
      <h1 className="text-4xl font-bold mb-6">About Us</h1>
      <div className="prose prose-slate max-w-none">
        <p className="text-lg text-muted-foreground mb-4">
          We connect clients with expert consultants across various domains.
        </p>
        <p className="text-muted-foreground">
          Our platform enables seamless booking, secure payments, and collaborative
          document sharing — all in one place.
        </p>
      </div>
    </div>
  );
}