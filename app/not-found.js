import Brand from "@/components/layout/Brand";
import UnavailableState from "@/components/ui/UnavailableState";

export default function NotFound() {
  return (
    <main>
      <div className="not-found-brand">
        <Brand />
      </div>
      <UnavailableState />
    </main>
  );
}
