/** A round badge with the first letter of someone's name. */
export const Initial = ({ name }: { name: string }) => (
  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">
    {name.charAt(0).toUpperCase()}
  </span>
);
