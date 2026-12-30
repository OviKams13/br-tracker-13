/** Small line icons, 16 px, drawn with the colour of the text. */
function Icon({ path, className }: { path: string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={path} />
    </svg>
  );
}

type Props = { className?: string };

export const OverviewIcon = (props: Props) => (
  <Icon
    {...props}
    path="M2 2h4.5v4.5H2zM9.5 2H14v4.5H9.5zM2 9.5h4.5V14H2zM9.5 9.5H14V14H9.5z"
  />
);
export const PhasesIcon = (props: Props) => (
  <Icon
    {...props}
    path="M8 1.5 14.5 5 8 8.5 1.5 5zM1.5 8 8 11.5 14.5 8M1.5 11 8 14.5 14.5 11"
  />
);
export const UpIcon = (props: Props) => (
  <Icon {...props} path="M8 13.5v-11M3.5 7 8 2.5 12.5 7" />
);
export const DownIcon = (props: Props) => (
  <Icon {...props} path="M8 2.5v11M3.5 9 8 13.5 12.5 9" />
);
export const CloseIcon = (props: Props) => (
  <Icon {...props} path="m3.5 3.5 9 9m0-9-9 9" />
);
export const ChevronIcon = (props: Props) => (
  <Icon {...props} path="m6 3.5 4.5 4.5L6 12.5" />
);
export const CheckIcon = (props: Props) => (
  <Icon {...props} path="m3.5 8.5 3 3 6-7" />
);
