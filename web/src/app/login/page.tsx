import { Suspense } from "react";
import { LoginScreen } from "./LoginScreen";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<LoginScreen initialError={false} />}>
      <LoginWithQuery searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginWithQuery({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { error } = await searchParams;
  return <LoginScreen initialError={Boolean(error)} />;
}
