export function UaeFlag({ className = "" }: { className?: string }) {
  return (
    <span role="img" aria-label="United Arab Emirates flag" className={`inline-flex h-4 w-6 shrink-0 overflow-hidden rounded-[2px] shadow-sm ring-1 ring-black/10 ${className}`}>
      <span className="w-[27%] bg-[#ce1126]" />
      <span className="flex flex-1 flex-col">
        <span className="flex-1 bg-[#00732f]" />
        <span className="flex-1 bg-white" />
        <span className="flex-1 bg-black" />
      </span>
    </span>
  );
}
