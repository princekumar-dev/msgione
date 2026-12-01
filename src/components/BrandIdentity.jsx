export default function BrandIdentity({ className = '' }) {
  return (
    <div className={`flex min-w-0 items-center ${className}`}>
      <img
        src="/images/logo.svg"
        alt="MSGIONE — Meenakshi Sundararajan Group of Institutions"
        className="h-8 max-w-[136px] sm:max-w-none w-auto shrink-0 object-contain sm:h-11"
      />
    </div>
  );
}
