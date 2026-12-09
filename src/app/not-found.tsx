import { FileQuestion } from "lucide-react";
import { ButtonLink, EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4">
      <EmptyState
        icon={<FileQuestion className="size-5" />}
        title="Page not found"
        description="The page or analysis you are looking for does not exist or you do not have access to it."
        action={<ButtonLink href="/dashboard" variant="secondary">Back to dashboard</ButtonLink>}
      />
    </main>
  );
}
