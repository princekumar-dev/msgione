export default function GlassPanel({ children, className = '', padding = 'p-6', hover = false }) {
  return (
    <div className={`premium-card min-w-0 max-w-full ${padding} ${hover ? 'hover:translate-y-[-2px]' : ''} ${className}`}>
      {children}
    </div>
  );
}
