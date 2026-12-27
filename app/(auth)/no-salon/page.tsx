import { SubmitButton } from "@/components/form";
import { logOut } from "@/server/actions/accounts";

export default function NoSalon() {
  return (
    <>
      <h1>You&apos;re not part of a salon</h1>
      <p className="text-soft">Your access may have been removed. Ask the salon owner to invite you again.</p>
      <form action={logOut}><SubmitButton className="btn-quiet">Log out</SubmitButton></form>
    </>
  );
}
