import { Header } from "@/components/header";

/** Every page behind the access code. Each page still checks the cookie. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Header />
      {children}
    </>
  );
}
