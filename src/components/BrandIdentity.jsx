export default function BrandIdentity({ className = '' }) {
  return (
    <div className={`flex min-w-0 items-center ${className}`}>
      <img
        src="/images/msgi-logo.webp"
        alt="MSGIONE — Meenakshi Sundararajan Group of Institutions"
        className="h-11 w-auto shrink-0 object-contain sm:h-12"
      />
    </div>
  );
}
