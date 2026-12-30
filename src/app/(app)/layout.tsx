import { Header } from "@/components/header";

/** Every page behind the access code. Each page still checks the cookie. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // A page marked `data-fit` takes exactly the height of a large screen.
    <div className="fit:has-data-fit:h-dvh flex min-h-dvh flex-col">
      <Header />
      {children}
    </div>
  );
}
