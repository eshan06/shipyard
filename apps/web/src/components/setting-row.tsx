import * as React from "react";

/** Props for {@link SettingRow}. */
export interface SettingRowProps {
  /** What the setting is. */
  title: string;
  /** What it does. */
  description: React.ReactNode;
  /** The control's id, when the title labels one. */
  htmlFor?: string;
  /** The control. */
  children: React.ReactNode;
}

/** A setting: what it is on the left, its control on the right. */
export function SettingRow({
  title,
  description,
  htmlFor,
  children,
}: SettingRowProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-3 border-b border-line py-4">
      <div className="min-w-0 flex-1 basis-64">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="font-semibold">
            {title}
          </label>
        ) : (
          <h3 className="font-semibold">{title}</h3>
        )}
        <p
          id={htmlFor ? `${htmlFor}-note` : undefined}
          className="max-w-prose text-mid"
        >
          {description}
        </p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
